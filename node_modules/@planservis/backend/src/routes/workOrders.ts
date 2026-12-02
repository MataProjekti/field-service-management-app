import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query, queryOne } from '../db/index.js';
import { staffOnly } from '../auth.js';
import {
  asyncHandler, audit, badRequest, forbidden, notFound, notify, pagination, parseId, validate,
} from '../http.js';
import type { AuthUser } from '../types.js';
import { renderServiceReportPdf } from '../lib/pdf.js';

export const workOrdersRouter = Router();

const PRIORITY_HOURS: Record<string, number> = { URGENT: 4, HIGH: 8, NORMAL: 24, LOW: 72 };

function toIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw badRequest('Neispravan datum ili vreme.');
  return d.toISOString();
}

function slaFor(priority: string): string {
  return new Date(Date.now() + (PRIORITY_HOURS[priority] ?? 24) * 3_600_000).toISOString();
}

async function nextOrderNumber(companyId: number): Promise<string> {
  const rows = await query<{ order_number: string }>(
    'SELECT order_number FROM work_orders WHERE company_id = $1',
    [companyId],
  );
  let max = 140;
  for (const row of rows) {
    const match = row.order_number.match(/(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `PS-${new Date().getFullYear()}-${String(max + 1).padStart(4, '0')}`;
}

async function nextInvoiceNumber(companyId: number, prefix: string): Promise<string> {
  const rows = await query<{ number: string }>('SELECT number FROM invoices WHERE company_id = $1', [companyId]);
  let max = 0;
  for (const row of rows) {
    const match = row.number.match(/(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${new Date().getFullYear()}-${String(max + 1).padStart(4, '0')}`;
}

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

interface SuggestionContext {
  category: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  branchId: number | null;
}

async function assignmentSuggestions(companyId: number, ctx: SuggestionContext) {
  const techs = await query<{
    id: number; full_name: string; skills: string[]; home_city: string | null; lat: number | null;
    lng: number | null; branch_id: number | null; branch_name: string | null; hourly_rate: number;
    color: string; available: boolean; open_orders: number;
  }>(
    `SELECT t.*, b.name AS branch_name,
      (SELECT count(*)::int FROM work_orders w
        WHERE w.technician_id = t.id AND w.status NOT IN ('COMPLETED','CANCELLED')) AS open_orders
     FROM technicians t
     LEFT JOIN branches b ON b.id = t.branch_id
     WHERE t.company_id = $1 AND t.active = true AND t.available = true
     ORDER BY t.full_name`,
    [companyId],
  );
  return techs
    .map((tech) => {
      const reasons: string[] = [];
      let score = 0;
      const skillMatch = tech.skills.includes(ctx.category);
      if (skillMatch) {
        score += 45;
        reasons.push(`Veština za ${ctx.category}`);
      } else {
        reasons.push('Nema traženu veštinu');
      }
      const distance =
        ctx.lat != null && ctx.lng != null && tech.lat != null && tech.lng != null
          ? haversine(ctx.lat, ctx.lng, tech.lat, tech.lng)
          : null;
      if (ctx.city && tech.home_city && ctx.city.toLowerCase() === tech.home_city.toLowerCase()) {
        score += 20;
        reasons.push(`Isti grad: ${ctx.city}`);
      } else if (distance != null) {
        const proximity = Math.max(0, 15 - distance / 20);
        score += proximity;
        reasons.push(`Udaljenost ${distance.toFixed(0)} km`);
      }
      if (ctx.branchId && tech.branch_id === ctx.branchId) {
        score += 10;
        reasons.push(`Ista poslovnica: ${tech.branch_name}`);
      }
      const workloadScore = 20 * (1 - Math.min(tech.open_orders, 8) / 8);
      score += workloadScore;
      reasons.push(
        tech.open_orders === 0 ? 'Bez otvorenih naloga' : `${tech.open_orders} otvorenih naloga`,
      );
      return {
        technicianId: tech.id,
        fullName: tech.full_name,
        skills: tech.skills,
        homeCity: tech.home_city,
        branchName: tech.branch_name,
        hourlyRate: tech.hourly_rate,
        color: tech.color,
        openOrders: tech.open_orders,
        distanceKm: distance == null ? null : Math.round(distance * 10) / 10,
        score: Math.round(Math.min(score, 100)),
        skillMatch,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export async function getOrder(companyId: number, id: number, user: AuthUser): Promise<Record<string, any>> {
  const order = await queryOne<Record<string, any>>(
    `SELECT w.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone, c.tax_id AS client_tax_id,
      l.name AS location_name, l.address AS location_address, l.city AS location_city,
      l.contact_name, l.contact_phone, l.access_notes, l.lat AS lat, l.lng AS lng,
      e.name AS equipment_name, e.brand AS equipment_brand, e.model AS equipment_model,
      e.serial_number AS equipment_serial, e.category AS equipment_category,
      e.warranty_until AS equipment_warranty, e.install_date AS equipment_install_date,
      t.full_name AS technician_name, t.phone AS technician_phone, t.color AS technician_color,
      t.skills AS technician_skills,
      b.name AS branch_name,
      inv.id AS invoice_id, inv.number AS invoice_number, inv.status AS invoice_status, inv.total AS invoice_total
     FROM work_orders w
     JOIN clients c ON c.id = w.client_id
     LEFT JOIN locations l ON l.id = w.location_id
     LEFT JOIN equipment e ON e.id = w.equipment_id
     LEFT JOIN technicians t ON t.id = w.technician_id
     LEFT JOIN branches b ON b.id = w.branch_id
     LEFT JOIN invoices inv ON inv.work_order_id = w.id
     WHERE w.id = $1 AND w.company_id = $2`,
    [id, companyId],
  );
  if (!order) throw notFound('Radni nalog nije pronađen.');
  if (user.role === 'TECHNICIAN' && order.technician_id !== user.technicianId) {
    throw forbidden('Ovaj radni nalog nije dodeljen vama.');
  }
  const [parts, photos, events, contracts, invoiceItems] = await Promise.all([
    query('SELECT * FROM work_order_parts WHERE work_order_id = $1 ORDER BY created_at', [id]),
    query('SELECT id, kind, file_path, caption, created_at FROM work_order_photos WHERE work_order_id = $1 ORDER BY created_at', [id]),
    query(
      `SELECT id, action, actor_name, details, created_at FROM audit_logs
       WHERE company_id = $1 AND entity = 'work_order' AND entity_id = $2
       ORDER BY created_at DESC LIMIT 30`,
      [companyId, String(id)],
    ),
    query(
      `SELECT * FROM maintenance_contracts WHERE client_id = $1 AND (equipment_id = $2 OR equipment_id IS NULL)
       AND active = true`,
      [order.client_id, order.equipment_id],
    ),
    order.invoice_id
      ? query('SELECT * FROM invoice_items WHERE invoice_id = $1', [order.invoice_id])
      : Promise.resolve([]),
  ]);
  const partsTotal = parts.reduce(
    (sum: number, p: any) => sum + Number(p.quantity) * Number(p.unit_price),
    0,
  );
  const partsCost = parts.reduce((sum: number, p: any) => sum + Number(p.quantity) * Number(p.cost_price), 0);
  return {
    ...(order as Record<string, any>),
    parts,
    photos,
    events,
    contracts,
    invoiceItems,
    partsTotal,
    partsCost,
    laborTotal: Number(order.labor_hours) * Number(order.labor_rate),
    total: Number(order.labor_hours) * Number(order.labor_rate) + partsTotal,
  };
}

async function assertClientEntities(
  companyId: number,
  clientId: number,
  locationId: number | null | undefined,
  equipmentId: number | null | undefined,
) {
  const client = await queryOne('SELECT id FROM clients WHERE id = $1 AND company_id = $2', [clientId, companyId]);
  if (!client) throw badRequest('Klijent nije pronađen.');
  if (locationId) {
    const location = await queryOne('SELECT id FROM locations WHERE id = $1 AND client_id = $2', [
      locationId, clientId,
    ]);
    if (!location) throw badRequest('Lokacija ne pripada izabranom klijentu.');
  }
  if (equipmentId) {
    const equipment = await queryOne('SELECT id, category FROM equipment WHERE id = $1 AND client_id = $2', [
      equipmentId, clientId,
    ]);
    if (!equipment) throw badRequest('Oprema ne pripada izabranom klijentu.');
    return equipment;
  }
  return null;
}

workOrdersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const { limit, offset } = pagination(req, 100);
    const params: unknown[] = [req.user!.companyId];
    let where = 'w.company_id = $1';
    if (req.user!.role === 'TECHNICIAN') {
      params.push(req.user!.technicianId);
      where += ` AND w.technician_id = $${params.length}`;
    } else if (req.query.technicianId) {
      params.push(Number(req.query.technicianId));
      where += ` AND w.technician_id = $${params.length}`;
    }
    if (req.query.clientId) {
      params.push(Number(req.query.clientId));
      where += ` AND w.client_id = $${params.length}`;
    }
    const status = String(req.query.status ?? '').trim();
    if (status === 'open') {
      where += ` AND w.status NOT IN ('COMPLETED','CANCELLED')`;
    } else if (status && status !== 'all') {
      const statuses = status.split(',').filter(Boolean);
      params.push(statuses);
      where += ` AND w.status = ANY($${params.length}::text[])`;
    }
    if (req.query.priority) {
      params.push(String(req.query.priority));
      where += ` AND w.priority = $${params.length}`;
    }
    if (req.query.category) {
      params.push(String(req.query.category));
      where += ` AND w.category = $${params.length}`;
    }
    const q = String(req.query.q ?? '').trim();
    if (q) {
      params.push(`%${q}%`);
      where += ` AND (w.title ILIKE $${params.length} OR w.order_number ILIKE $${params.length} OR c.name ILIKE $${params.length})`;
    }
    if (req.query.from) {
      params.push(new Date(String(req.query.from)).toISOString());
      where += ` AND w.scheduled_start >= $${params.length}`;
    }
    if (req.query.to) {
      params.push(new Date(String(req.query.to)).toISOString());
      where += ` AND w.scheduled_start <= $${params.length}`;
    }
    const count = await queryOne<{ total: number }>(
      `SELECT count(*)::int AS total FROM work_orders w JOIN clients c ON c.id = w.client_id WHERE ${where}`,
      params,
    );
    params.push(limit, offset);
    const items = await query(
      `SELECT w.*, c.name AS client_name, l.name AS location_name, l.city AS location_city,
        e.name AS equipment_name, t.full_name AS technician_name, t.color AS technician_color,
        b.name AS branch_name, inv.number AS invoice_number, inv.status AS invoice_status,
        (SELECT COALESCE(sum(p.quantity * p.unit_price),0) FROM work_order_parts p WHERE p.work_order_id = w.id) AS parts_total,
        (SELECT count(*)::int FROM work_order_photos ph WHERE ph.work_order_id = w.id) AS photo_count,
        (w.sla_due_at < now() AND w.status NOT IN ('COMPLETED','CANCELLED')) AS sla_overdue
       FROM work_orders w
       JOIN clients c ON c.id = w.client_id
       LEFT JOIN locations l ON l.id = w.location_id
       LEFT JOIN equipment e ON e.id = w.equipment_id
       LEFT JOIN technicians t ON t.id = w.technician_id
       LEFT JOIN branches b ON b.id = w.branch_id
       LEFT JOIN invoices inv ON inv.work_order_id = w.id
       WHERE ${where}
       ORDER BY
         CASE WHEN w.status IN ('COMPLETED','CANCELLED') THEN 1 ELSE 0 END,
         COALESCE(w.scheduled_start, w.created_at) ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    res.json({ items, total: count?.total ?? items.length });
  }),
);

workOrdersRouter.get(
  '/calendar',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const from = req.query.from ? new Date(String(req.query.from)).toISOString() : new Date().toISOString();
    const to = req.query.to
      ? new Date(String(req.query.to)).toISOString()
      : new Date(Date.now() + 45 * 86400000).toISOString();
    const params: unknown[] = [req.user!.companyId, from, to];
    let scope = '';
    if (req.user!.role === 'TECHNICIAN') {
      params.push(req.user!.technicianId);
      scope = ` AND w.technician_id = $${params.length}`;
    }
    const orders = await query(
      `SELECT w.id, w.order_number, w.title, w.status, w.priority, w.category, w.scheduled_start,
        w.scheduled_end, w.technician_id, c.name AS client_name, l.name AS location_name, l.city AS location_city,
        t.full_name AS technician_name, t.color AS technician_color
       FROM work_orders w
       JOIN clients c ON c.id = w.client_id
       LEFT JOIN locations l ON l.id = w.location_id
       LEFT JOIN technicians t ON t.id = w.technician_id
       WHERE w.company_id = $1 AND w.scheduled_start >= $2 AND w.scheduled_start <= $3
       ${scope}
       ORDER BY w.scheduled_start`,
      params,
    );
    res.json({ orders });
  }),
);

workOrdersRouter.get(
  '/routes',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
    const params: unknown[] = [req.user!.companyId, date];
    let scope = '';
    if (req.query.technicianId) {
      params.push(Number(req.query.technicianId));
      scope = ` AND w.technician_id = $${params.length}`;
    } else if (req.user!.role === 'TECHNICIAN') {
      params.push(req.user!.technicianId);
      scope = ` AND w.technician_id = $${params.length}`;
    }
    const orders = await query<Record<string, any>>(
      `SELECT w.id, w.order_number, w.title, w.status, w.priority, w.scheduled_start, w.scheduled_end,
        w.technician_id, t.full_name AS technician_name, t.color AS technician_color, t.lat AS tech_lat,
        t.lng AS tech_lng, c.name AS client_name, l.name AS location_name, l.address AS location_address,
        l.city AS location_city, l.lat, l.lng
       FROM work_orders w
       JOIN clients c ON c.id = w.client_id
       LEFT JOIN locations l ON l.id = w.location_id
       LEFT JOIN technicians t ON t.id = w.technician_id
       WHERE w.company_id = $1 AND w.scheduled_start::date = $2 ${scope}
       ORDER BY w.scheduled_start`,
      params,
    );
    const grouped = new Map<number, Record<string, any>>();
    for (const order of orders) {
      if (!order.technician_id) continue;
      if (!grouped.has(order.technician_id)) {
        grouped.set(order.technician_id, {
          technicianId: order.technician_id,
          technicianName: order.technician_name,
          color: order.technician_color,
          techLat: order.tech_lat,
          techLng: order.tech_lng,
          stops: [],
        });
      }
      grouped.get(order.technician_id)!.stops.push({
        orderId: order.id,
        orderNumber: order.order_number,
        title: order.title,
        priority: order.priority,
        status: order.status,
        time: order.scheduled_start,
        end: order.scheduled_end,
        clientName: order.client_name,
        locationName: order.location_name,
        address: order.location_address,
        city: order.location_city,
        lat: order.lat,
        lng: order.lng,
      });
    }
    const routes = [...grouped.values()].map((route) => {
      let distance = 0;
      for (let i = 1; i < route.stops.length; i++) {
        const a = route.stops[i - 1];
        const b = route.stops[i];
        if (a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
          distance += haversine(a.lat, a.lng, b.lat, b.lng);
        }
      }
      return { ...route, totalKm: Math.round(distance * 10) / 10 };
    });
    res.json({ date, routes });
  }),
);

workOrdersRouter.get(
  '/:id/assignment-suggestions',
  staffOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      `SELECT w.*, l.city AS location_city, l.lat, l.lng
       FROM work_orders w LEFT JOIN locations l ON l.id = w.location_id
       WHERE w.id = $1 AND w.company_id = $2`,
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    const suggestions = await assignmentSuggestions(req.user!.companyId, {
      category: order.category,
      city: order.location_city,
      lat: order.lat,
      lng: order.lng,
      branchId: order.branch_id,
    });
    res.json({ suggestions });
  }),
);

workOrdersRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'TECHNICIAN') throw forbidden('Tehničari ne mogu kreirati naloge.');
    const data = validate(
      z.object({
        clientId: z.number().int().positive(),
        locationId: z.number().int().positive().nullable().optional(),
        equipmentId: z.number().int().positive().nullable().optional(),
        title: z.string().min(3, 'Unesite naziv radnog naloga.'),
        description: z.string().max(5000).optional().default(''),
        category: z.enum(['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER']).optional(),
        priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
        scheduledStart: z.string().nullable().optional(),
        scheduledEnd: z.string().nullable().optional(),
        technicianId: z.number().int().positive().nullable().optional(),
        autoAssign: z.boolean().optional().default(false),
        branchId: z.number().int().positive().nullable().optional(),
        warrantyClaim: z.boolean().optional().default(false),
      }),
      req.body,
    );
    const equipment = await assertClientEntities(req.user!.companyId, data.clientId, data.locationId, data.equipmentId);
    const category = data.category ?? equipment?.category ?? 'OTHER';
    const scheduledStart = toIso(data.scheduledStart);
    const scheduledEnd = toIso(data.scheduledEnd);
    let technicianId = data.technicianId ?? null;
    let branchId = data.branchId ?? null;
    let autoReason: string | null = null;
    if (data.autoAssign && !technicianId) {
      const location = data.locationId
        ? await queryOne<{ city: string; lat: number | null; lng: number | null }>(
          'SELECT city, lat, lng FROM locations WHERE id = $1',
          [data.locationId],
        )
        : null;
      const suggestions = await assignmentSuggestions(req.user!.companyId, {
        category,
        city: location?.city ?? null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        branchId,
      });
      const best = suggestions.find((s) => s.skillMatch);
      if (best) {
        technicianId = best.technicianId;
        autoReason = best.reasons.join(' · ');
      }
    }
    if (technicianId) {
      const tech = await queryOne<{ branch_id: number | null }>(
        'SELECT branch_id FROM technicians WHERE id = $1 AND company_id = $2',
        [technicianId, req.user!.companyId],
      );
      if (!tech) throw badRequest('Tehničar nije pronađen.');
      branchId = branchId ?? tech.branch_id;
    }
    const status = technicianId ? (scheduledStart ? 'SCHEDULED' : 'ASSIGNED') : 'NEW';
    const orderNumber = await nextOrderNumber(req.user!.companyId);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO work_orders (company_id, client_id, location_id, equipment_id, branch_id, technician_id,
        order_number, title, description, category, priority, status, source, scheduled_start, scheduled_end,
        sla_due_at, created_by, assigned_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
      [
        req.user!.companyId, data.clientId, data.locationId ?? null, data.equipmentId ?? null, branchId,
        technicianId, orderNumber, data.title, data.description, category, data.priority, status,
        req.user!.role === 'CLIENT' ? 'CLIENT_PORTAL' : 'ADMIN', scheduledStart, scheduledEnd,
        slaFor(data.priority ?? 'NORMAL'), req.user!.id, technicianId ? new Date().toISOString() : null,
      ],
    );
    const id = row!.id;
    if (technicianId) {
      const tech = await queryOne<{ user_id: number | null; full_name: string }>(
        'SELECT user_id, full_name FROM technicians WHERE id = $1',
        [technicianId],
      );
      if (tech?.user_id) {
        await notify(
          req.user!.companyId, tech.user_id, 'ASSIGNMENT', 'Novi radni nalog',
          `Dodeljen vam je nalog ${orderNumber}: ${data.title}.`, `/app/terenski`,
        );
      }
    }
    if (data.warrantyClaim) {
      await query('UPDATE work_orders SET warranty_claim = true WHERE id = $1', [id]);
    }
    await audit(req, 'CREATE', 'work_order', id, {
      orderNumber, title: data.title, autoAssign: Boolean(autoReason), assignmentReason: autoReason,
    });
    res.status(201).json(await getOrder(req.user!.companyId, id, req.user!));
  }),
);

workOrdersRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    res.json(await getOrder(req.user!.companyId, parseId(req.params.id, 'ID naloga'), req.user!));
  }),
);

workOrdersRouter.get(
  '/:id/report.pdf',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await getOrder(req.user!.companyId, id, req.user!);
    const company = await queryOne<Record<string, any>>('SELECT * FROM companies WHERE id = $1', [
      req.user!.companyId,
    ]);
    const pdf = await renderServiceReportPdf(order, company ?? {});
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="servisni-izvestaj-${order.order_number}.pdf"`);
    res.send(pdf);
  }),
);

workOrdersRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      'SELECT * FROM work_orders WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Radni nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) {
      throw forbidden('Ovaj nalog nije dodeljen vama.');
    }
    const data = validate(
      z.object({
        title: z.string().min(3).optional(),
        description: z.string().max(5000).optional(),
        priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
        category: z.enum(['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER']).optional(),
        locationId: z.number().int().positive().nullable().optional(),
        equipmentId: z.number().int().positive().nullable().optional(),
        branchId: z.number().int().positive().nullable().optional(),
        scheduledStart: z.string().nullable().optional(),
        scheduledEnd: z.string().nullable().optional(),
        reportNotes: z.string().max(10000).optional(),
        resolutionSummary: z.string().max(5000).optional(),
        laborHours: z.number().min(0).max(1000).optional(),
        laborRate: z.number().min(0).optional(),
        followUpNeeded: z.boolean().optional(),
        warrantyClaim: z.boolean().optional(),
        status: z.enum(['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED']).optional(),
      }),
      req.body,
    );
    if (req.user!.role === 'TECHNICIAN') {
      const allowedKeys = ['status', 'reportNotes', 'resolutionSummary', 'laborHours', 'followUpNeeded'];
      const forbiddenKey = Object.keys(data).find((key) => !allowedKeys.includes(key));
      if (forbiddenKey) throw forbidden('Tehničari mogu menjati samo izveštaj i status naloga.');
      if (data.status && !['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'].includes(data.status)) {
        throw forbidden('Za završetak naloga koristite opciju „Završi intervenciju“.');
      }
    }
    const allowedTransitions: Record<string, string[]> = {
      NEW: ['ASSIGNED', 'SCHEDULED', 'CANCELLED'],
      ASSIGNED: ['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
      SCHEDULED: ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
      IN_PROGRESS: ['ON_HOLD', 'CANCELLED'],
      ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
      COMPLETED: [],
      CANCELLED: [],
    };
    if (data.status === 'COMPLETED') {
      throw badRequest('Za završetak intervencije koristite akciju „Završi intervenciju“ i unesite izveštaj.');
    }
    if (data.status && data.status !== order.status) {
      if (!allowedTransitions[order.status]?.includes(data.status)) {
        throw badRequest(`Status ne može da se promeni iz „${order.status}“ u „${data.status}“.`);
      }
      if (data.status === 'IN_PROGRESS' && !order.technician_id) {
        throw badRequest('Prvo dodelite tehničara pre početka intervencije.');
      }
    }
    if (data.equipmentId || data.locationId) {
      await assertClientEntities(
        req.user!.companyId, order.client_id, data.locationId ?? order.location_id, data.equipmentId ?? order.equipment_id,
      );
    }
    const map: Record<string, string> = {
      title: 'title', description: 'description', priority: 'priority', category: 'category',
      locationId: 'location_id', equipmentId: 'equipment_id', branchId: 'branch_id',
      scheduledStart: 'scheduled_start', scheduledEnd: 'scheduled_end', reportNotes: 'report_notes',
      resolutionSummary: 'resolution_summary', laborHours: 'labor_hours', laborRate: 'labor_rate',
      followUpNeeded: 'follow_up_needed', warrantyClaim: 'warranty_claim', status: 'status',
    };
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      let mapped = value;
      if (key === 'scheduledStart' || key === 'scheduledEnd') mapped = toIso(value as string | null);
      values.push(mapped);
      fields.push(`${map[key]} = $${values.length}`);
    }
    if (data.status === 'IN_PROGRESS' && !order.started_at) {
      fields.push('started_at = now()');
    }
    if (!fields.length) throw badRequest('Nema podataka za izmenu.');
    values.push(id);
    await query(`UPDATE work_orders SET ${fields.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values);
    if (data.status && ['CANCELLED', 'IN_PROGRESS', 'ON_HOLD'].includes(data.status)) {
      const clientUsers = await query<{ id: number }>(
        `SELECT id FROM users WHERE client_id = $1 AND role = 'CLIENT' AND active = true`,
        [order.client_id],
      );
      for (const user of clientUsers) {
        await notify(
          req.user!.companyId, user.id, 'STATUS', 'Promena statusa intervencije',
          `Nalog ${order.order_number} je sada u statusu ${data.status}.`,
          `/portal/intervencije/${id}`,
        );
      }
    }
    await audit(req, 'UPDATE', 'work_order', id, data);
    res.json(await getOrder(req.user!.companyId, id, req.user!));
  }),
);

workOrdersRouter.post(
  '/:id/assign',
  staffOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID naloga');
    const data = validate(
      z.object({
        technicianId: z.number().int().positive().optional(),
        auto: z.boolean().optional().default(false),
      }),
      req.body,
    );
    const order = await queryOne<Record<string, any>>(
      `SELECT w.*, l.city AS location_city, l.lat, l.lng
       FROM work_orders w LEFT JOIN locations l ON l.id = w.location_id
       WHERE w.id = $1 AND w.company_id = $2`,
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (!['NEW', 'ASSIGNED', 'SCHEDULED'].includes(order.status)) {
      throw badRequest('Tehničar se može dodeliti samo na novi ili zakazani nalog.');
    }
    let technicianId = data.technicianId;
    let reason: string | null = null;
    if (data.auto) {
      const suggestions = await assignmentSuggestions(req.user!.companyId, {
        category: order.category, city: order.location_city, lat: order.lat, lng: order.lng,
        branchId: order.branch_id,
      });
      const best = suggestions.find((s) => s.skillMatch) ?? suggestions[0];
      if (!best) throw badRequest('Trenutno nema dostupnih tehničara.');
      technicianId = best.technicianId;
      reason = best.reasons.join(' · ');
    }
    if (!technicianId) throw badRequest('Izaberite tehničara.');
    const tech = await queryOne<Record<string, any>>(
      'SELECT * FROM technicians WHERE id = $1 AND company_id = $2 AND active = true',
      [technicianId, req.user!.companyId],
    );
    if (!tech) throw badRequest('Tehničar nije aktivan ili ne postoji.');
    const status = order.scheduled_start ? 'SCHEDULED' : 'ASSIGNED';
    await query(
      `UPDATE work_orders SET technician_id = $1, branch_id = COALESCE($2, branch_id), status = $3,
        assigned_at = now(), updated_at = now() WHERE id = $4`,
      [technicianId, tech.branch_id, status, id],
    );
    if (tech.user_id) {
      await notify(
        req.user!.companyId, tech.user_id, 'ASSIGNMENT', 'Novi radni nalog',
        `Dodeljen vam je nalog ${order.order_number}: ${order.title}.`, '/app/terenski',
      );
    }
    await audit(req, 'ASSIGN', 'work_order', id, {
      technicianId, technicianName: tech.full_name, auto: data.auto, reason,
    });
    res.json(await getOrder(req.user!.companyId, id, req.user!));
  }),
);

const partSchema = z.object({
  partId: z.number().int().positive().optional(),
  name: z.string().min(1).optional(),
  sku: z.string().optional().default(''),
  quantity: z.number().positive().max(1000).default(1),
  unitPrice: z.number().min(0).optional(),
  costPrice: z.number().min(0).optional(),
});

workOrdersRouter.post(
  '/:id/parts',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      'SELECT * FROM work_orders WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) {
      throw forbidden('Ovaj nalog nije dodeljen vama.');
    }
    const data = validate(partSchema, req.body);
    const quantity = data.quantity ?? 1;
    let name = data.name ?? '';
    let sku = data.sku;
    let unitPrice = data.unitPrice ?? 0;
    let costPrice = data.costPrice ?? 0;
    if (data.partId) {
      const part = await queryOne<Record<string, any>>(
        'SELECT * FROM parts WHERE id = $1 AND company_id = $2',
        [data.partId, req.user!.companyId],
      );
      if (!part) throw badRequest('Deo nije pronađen u magacinu.');
      if (Number(part.stock) < quantity) {
        throw badRequest(`Nema dovoljno na stanju. Dostupno: ${part.stock} ${part.name}.`);
      }
      name = part.name;
      sku = part.sku ?? '';
      unitPrice = data.unitPrice ?? part.unit_price;
      costPrice = data.costPrice ?? part.cost_price;
      await query('UPDATE parts SET stock = stock - $1 WHERE id = $2', [quantity, data.partId]);
    }
    if (!name) throw badRequest('Izaberite deo iz magacina ili unesite naziv dela.');
    const row = await queryOne<{ id: number }>(
      `INSERT INTO work_order_parts (work_order_id, part_id, name, sku, quantity, unit_price, cost_price)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [id, data.partId ?? null, name, sku, quantity, unitPrice, costPrice],
    );
    await audit(req, 'ADD_PART', 'work_order', id, { name, quantity, unitPrice });
    res.status(201).json({ id: row!.id, ...(await getOrder(req.user!.companyId, id, req.user!)) });
  }),
);

workOrdersRouter.delete(
  '/:id/parts/:partRowId',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const partRowId = parseId(req.params.partRowId, 'ID dela');
    const order = await queryOne<Record<string, any>>(
      'SELECT * FROM work_orders WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) throw forbidden();
    const row = await queryOne<Record<string, any>>(
      'SELECT * FROM work_order_parts WHERE id = $1 AND work_order_id = $2',
      [partRowId, id],
    );
    if (!row) throw notFound('Stavka nije pronađena.');
    await query('DELETE FROM work_order_parts WHERE id = $1', [partRowId]);
    if (row.part_id) {
      await query('UPDATE parts SET stock = stock + $1 WHERE id = $2', [row.quantity, row.part_id]);
    }
    await audit(req, 'REMOVE_PART', 'work_order', id, { name: row.name, quantity: row.quantity });
    res.json({ ok: true });
  }),
);

function saveImageDataUrl(dataUrl: string, prefix: string): string {
  const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw badRequest('Fotografija mora biti PNG, JPG ili WEBP.');
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 8 * 1024 * 1024) throw badRequest('Fotografija je prevelika (maksimalno 8 MB).');
  fs.mkdirSync(config.uploadDir, { recursive: true });
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const filename = `${prefix}-${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(config.uploadDir, filename), buffer);
  return `/uploads/${filename}`;
}

workOrdersRouter.post(
  '/:id/photos',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      'SELECT * FROM work_orders WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) throw forbidden();
    const data = validate(
      z.object({
        kind: z.enum(['BEFORE', 'AFTER']).default('AFTER'),
        dataUrl: z.string().min(20),
        caption: z.string().max(300).optional().default(''),
      }),
      req.body,
    );
    const filePath = saveImageDataUrl(data.dataUrl, `wo-${id}`);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO work_order_photos (work_order_id, kind, file_path, caption)
       VALUES ($1,$2,$3,$4) RETURNING id`,
      [id, data.kind, filePath, data.caption],
    );
    await audit(req, 'UPLOAD_PHOTO', 'work_order', id, { kind: data.kind, filePath });
    res.status(201).json({ id: row!.id, filePath, kind: data.kind, caption: data.caption });
  }),
);

workOrdersRouter.delete(
  '/:id/photos/:photoId',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const photoId = parseId(req.params.photoId, 'ID fotografije');
    const photo = await queryOne<Record<string, any>>(
      `SELECT p.* FROM work_order_photos p JOIN work_orders w ON w.id = p.work_order_id
       WHERE p.id = $1 AND w.company_id = $2 AND w.id = $3`,
      [photoId, req.user!.companyId, id],
    );
    if (!photo) throw notFound('Fotografija nije pronađena.');
    await query('DELETE FROM work_order_photos WHERE id = $1', [photoId]);
    const filename = path.basename(String(photo.file_path));
    const file = path.join(config.uploadDir, filename);
    try { fs.unlinkSync(file); } catch { /* ignore */ }
    await audit(req, 'DELETE_PHOTO', 'work_order', id, { photoId });
    res.json({ ok: true });
  }),
);

workOrdersRouter.post(
  '/:id/signature',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      'SELECT * FROM work_orders WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) throw forbidden();
    const data = validate(
      z.object({
        signatureName: z.string().min(2, 'Unesite ime potpisnika.'),
        signatureData: z.string().optional().nullable(),
      }),
      req.body,
    );
    if (data.signatureData) {
      if (!data.signatureData.startsWith('data:image/') || data.signatureData.length > 2_000_000) {
        throw badRequest('Neispravan digitalni potpis.');
      }
    }
    await query(
      'UPDATE work_orders SET signature_name = $1, signature_data = $2, updated_at = now() WHERE id = $3',
      [data.signatureName, data.signatureData ?? null, id],
    );
    await audit(req, 'SIGN', 'work_order', id, { signatureName: data.signatureName });
    res.json(await getOrder(req.user!.companyId, id, req.user!));
  }),
);

workOrdersRouter.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    if (req.user!.role === 'CLIENT') throw forbidden();
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      `SELECT w.*, t.hourly_rate AS tech_rate FROM work_orders w
       LEFT JOIN technicians t ON t.id = w.technician_id
       WHERE w.id = $1 AND w.company_id = $2`,
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (req.user!.role === 'TECHNICIAN' && order.technician_id !== req.user!.technicianId) throw forbidden();
    if (['COMPLETED', 'CANCELLED'].includes(order.status)) throw badRequest('Nalog je već zatvoren.');
    const data = validate(
      z.object({
        laborHours: z.number().min(0).max(1000),
        reportNotes: z.string().min(10, 'Unesite izveštaj sa intervencije (najmanje 10 karaktera).'),
        resolutionSummary: z.string().max(5000).optional().default(''),
        signatureName: z.string().min(2, 'Unesite ime osobe koja je potpisala nalog.'),
        signatureData: z.string().optional().nullable(),
        followUpNeeded: z.boolean().optional().default(false),
      }),
      req.body,
    );
    if (data.signatureData && (!data.signatureData.startsWith('data:image/') || data.signatureData.length > 2_000_000)) {
      throw badRequest('Neispravan digitalni potpis.');
    }
    const laborRate = Number(order.labor_rate) > 0 ? Number(order.labor_rate) : Number(order.tech_rate ?? 0);
    await query(
      `UPDATE work_orders SET status = 'COMPLETED', completed_at = now(),
        started_at = COALESCE(started_at, now()), labor_hours = $1, labor_rate = $2, report_notes = $3,
        resolution_summary = $4, signature_name = $5, signature_data = $6, follow_up_needed = $7,
        updated_at = now()
       WHERE id = $8`,
      [
        data.laborHours, laborRate, data.reportNotes, data.resolutionSummary, data.signatureName,
        data.signatureData ?? null, data.followUpNeeded, id,
      ],
    );
    if (order.equipment_id) {
      await query('UPDATE equipment SET status = $1 WHERE id = $2', [
        data.followUpNeeded ? 'NEEDS_SERVICE' : 'OPERATIONAL', order.equipment_id,
      ]);
      const contract = await queryOne<{ id: number; interval_days: number }>(
        `SELECT id, interval_days FROM maintenance_contracts
         WHERE equipment_id = $1 AND active = true ORDER BY next_due_at LIMIT 1`,
        [order.equipment_id],
      );
      if (contract) {
        await query(
          `UPDATE maintenance_contracts SET next_due_at = CURRENT_DATE + ($1 || ' days')::interval
           WHERE id = $2`,
          [contract.interval_days, contract.id],
        );
      }
    }
    const clientUsers = await query<{ id: number }>(
      `SELECT id FROM users WHERE client_id = $1 AND role = 'CLIENT' AND active = true`,
      [order.client_id],
    );
    for (const user of clientUsers) {
      await notify(
        req.user!.companyId, user.id, 'SUCCESS', 'Intervencija je završena',
        `Nalog ${order.order_number} je završen. Izveštaj i fotografije su dostupni u portalu.`,
        `/portal/intervencije/${id}`,
      );
    }
    await audit(req, 'COMPLETE', 'work_order', id, {
      laborHours: data.laborHours, followUpNeeded: data.followUpNeeded,
    });
    res.json(await getOrder(req.user!.companyId, id, req.user!));
  }),
);

workOrdersRouter.post(
  '/:id/invoice',
  staffOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID naloga');
    const order = await queryOne<Record<string, any>>(
      `SELECT w.*, t.hourly_rate AS tech_rate FROM work_orders w
       LEFT JOIN technicians t ON t.id = w.technician_id
       WHERE w.id = $1 AND w.company_id = $2`,
      [id, req.user!.companyId],
    );
    if (!order) throw notFound('Nalog nije pronađen.');
    if (order.status !== 'COMPLETED') throw badRequest('Faktura se može izdati samo za završen nalog.');
    const existing = await queryOne<{ id: number; number: string }>(
      'SELECT id, number FROM invoices WHERE work_order_id = $1',
      [id],
    );
    if (existing) throw badRequest(`Faktura ${existing.number} već postoji za ovaj nalog.`);
    const company = await queryOne<Record<string, any>>('SELECT * FROM companies WHERE id = $1', [
      req.user!.companyId,
    ]);
    const parts = await query<Record<string, any>>(
      'SELECT * FROM work_order_parts WHERE work_order_id = $1',
      [id],
    );
    const items: { description: string; quantity: number; unitPrice: number; costPrice: number }[] = [];
    if (Number(order.labor_hours) > 0) {
      items.push({
        description: `Rad tehničara — ${order.title} (${Number(order.labor_hours)} h)`,
        quantity: Number(order.labor_hours),
        unitPrice: Number(order.labor_rate),
        costPrice: Number(order.labor_rate) * 0.45,
      });
    }
    for (const part of parts) {
      items.push({
        description: part.name,
        quantity: Number(part.quantity),
        unitPrice: Number(part.unit_price),
        costPrice: Number(part.cost_price),
      });
    }
    if (!items.length) throw badRequest('Nalog nema stavki za fakturisanje.');
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const taxRate = Number(company?.tax_rate ?? 20);
    const taxTotal = Math.round(subtotal * (taxRate / 100) * 100) / 100;
    const total = Math.round((subtotal + taxTotal) * 100) / 100;
    const number = await nextInvoiceNumber(req.user!.companyId, company?.invoice_prefix ?? 'PS');
    const invoice = await queryOne<{ id: number }>(
      `INSERT INTO invoices (company_id, client_id, work_order_id, number, status, issued_at, due_at,
        subtotal, tax_rate, tax_total, total, notes)
       VALUES ($1,$2,$3,$4,'SENT',now(), now() + INTERVAL '15 days', $5,$6,$7,$8,$9) RETURNING id`,
      [
        req.user!.companyId, order.client_id, id, number, subtotal, taxRate, taxTotal, total,
        'Hvala na poverenju. Za reklamacije kontaktirajte office@planservis247.rs.',
      ],
    );
    for (const item of items) {
      await query(
        `INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, cost_price)
         VALUES ($1,$2,$3,$4,$5)`,
        [invoice!.id, item.description, item.quantity, item.unitPrice, item.costPrice],
      );
    }
    const clientUsers = await query<{ id: number }>(
      `SELECT id FROM users WHERE client_id = $1 AND role = 'CLIENT' AND active = true`,
      [order.client_id],
    );
    for (const user of clientUsers) {
      await notify(
        req.user!.companyId, user.id, 'INVOICE', 'Nova faktura',
        `Izdata je faktura ${number} za nalog ${order.order_number}.`, '/portal/fakture',
      );
    }
    await audit(req, 'CREATE_INVOICE', 'invoice', invoice!.id, {
      workOrderId: id, number, total,
    });
    res.status(201).json(
      await queryOne(
        `SELECT i.*, c.name AS client_name, w.order_number FROM invoices i
         JOIN clients c ON c.id = i.client_id
         LEFT JOIN work_orders w ON w.id = i.work_order_id WHERE i.id = $1`,
        [invoice!.id],
      ),
    );
  }),
);
