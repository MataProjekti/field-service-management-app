import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/index.js';
import { requireRole } from '../auth.js';
import {
  asyncHandler, audit, badRequest, forbidden, notFound, notify, parseId, validate,
} from '../http.js';

export const portalRouter = Router();
portalRouter.use(requireRole('CLIENT'));

const PRIORITY_HOURS: Record<string, number> = { URGENT: 4, HIGH: 8, NORMAL: 24, LOW: 72 };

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

portalRouter.get('/overview', asyncHandler(async (req, res) => {
  const clientId = req.user!.clientId;
  if (!clientId) throw forbidden('Vaš nalog nije povezan sa klijentom.');
  const [client, stats, upcoming, recent, equipment, contracts, invoices, notifications, company] =
    await Promise.all([
      queryOne<Record<string, any>>('SELECT * FROM clients WHERE id = $1', [clientId]),
      queryOne<Record<string, number>>(
        `SELECT
          count(*) FILTER (WHERE status NOT IN ('COMPLETED','CANCELLED'))::int AS open_orders,
          count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_orders,
          count(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS in_progress
         FROM work_orders WHERE client_id = $1`,
        [clientId],
      ),
      query(
        `SELECT w.id, w.order_number, w.title, w.status, w.priority, w.scheduled_start, w.scheduled_end,
          t.full_name AS technician_name, l.name AS location_name
         FROM work_orders w
         LEFT JOIN technicians t ON t.id = w.technician_id
         LEFT JOIN locations l ON l.id = w.location_id
         WHERE w.client_id = $1 AND w.status NOT IN ('COMPLETED','CANCELLED')
         ORDER BY w.scheduled_start NULLS LAST LIMIT 5`,
        [clientId],
      ),
      query(
        `SELECT w.id, w.order_number, w.title, w.category, w.completed_at, w.status,
          t.full_name AS technician_name, e.name AS equipment_name,
          (SELECT count(*)::int FROM work_order_photos p WHERE p.work_order_id = w.id) AS photo_count
         FROM work_orders w
         LEFT JOIN technicians t ON t.id = w.technician_id
         LEFT JOIN equipment e ON e.id = w.equipment_id
         WHERE w.client_id = $1 AND w.status = 'COMPLETED'
         ORDER BY w.completed_at DESC LIMIT 6`,
        [clientId],
      ),
      query(
        `SELECT e.*, l.name AS location_name, (e.warranty_until - CURRENT_DATE) AS warranty_days_left,
          (SELECT max(w.completed_at) FROM work_orders w WHERE w.equipment_id = e.id AND w.status = 'COMPLETED') AS last_service_at
         FROM equipment e LEFT JOIN locations l ON l.id = e.location_id
         WHERE e.client_id = $1 ORDER BY e.criticality DESC, e.name`,
        [clientId],
      ),
      query(
        `SELECT mc.*, e.name AS equipment_name FROM maintenance_contracts mc
         LEFT JOIN equipment e ON e.id = mc.equipment_id
         WHERE mc.client_id = $1 AND mc.active = true ORDER BY mc.next_due_at`,
        [clientId],
      ),
      query(
        `SELECT i.*, w.order_number,
          (i.status IN ('SENT','OVERDUE') AND i.due_at < now()) AS is_overdue
         FROM invoices i LEFT JOIN work_orders w ON w.id = i.work_order_id
         WHERE i.client_id = $1 AND i.status <> 'DRAFT' ORDER BY i.issued_at DESC LIMIT 10`,
        [clientId],
      ),
      query(
        `SELECT * FROM notifications WHERE company_id = $1 AND user_id = $2
         ORDER BY created_at DESC LIMIT 10`,
        [req.user!.companyId, req.user!.id],
      ),
      queryOne<Record<string, any>>(
        'SELECT name, email, phone, address, city, logo_url, primary_color FROM companies WHERE id = $1',
        [req.user!.companyId],
      ),
    ]);
  const outstanding = invoices
    .filter((invoice: any) => ['SENT', 'OVERDUE'].includes(invoice.status))
    .reduce((sum: number, invoice: any) => sum + Number(invoice.total), 0);
  res.json({
    client,
    company,
    stats: {
      openOrders: stats?.open_orders ?? 0,
      completedOrders: stats?.completed_orders ?? 0,
      inProgress: stats?.in_progress ?? 0,
      equipment: equipment.length,
      outstanding,
      warrantySoon: equipment.filter(
        (e: any) => e.warranty_days_left != null && Number(e.warranty_days_left) >= 0 && Number(e.warranty_days_left) <= 60,
      ).length,
    },
    upcoming,
    recent,
    equipment,
    contracts,
    invoices,
    notifications,
  });
}));

portalRouter.get('/orders', asyncHandler(async (req, res) => {
  const clientId = req.user!.clientId;
  if (!clientId) throw forbidden();
  const items = await query(
    `SELECT w.id, w.order_number, w.title, w.description, w.category, w.priority, w.status,
      w.scheduled_start, w.scheduled_end, w.completed_at, w.created_at, w.report_notes,
      w.resolution_summary, w.signature_name, w.follow_up_needed,
      c.name AS client_name, l.name AS location_name, l.address AS location_address,
      e.name AS equipment_name, t.full_name AS technician_name,
      (SELECT count(*)::int FROM work_order_photos p WHERE p.work_order_id = w.id) AS photo_count,
      i.number AS invoice_number, i.status AS invoice_status, i.total AS invoice_total
     FROM work_orders w
     JOIN clients c ON c.id = w.client_id
     LEFT JOIN locations l ON l.id = w.location_id
     LEFT JOIN equipment e ON e.id = w.equipment_id
     LEFT JOIN technicians t ON t.id = w.technician_id
     LEFT JOIN invoices i ON i.work_order_id = w.id
     WHERE w.client_id = $1
     ORDER BY COALESCE(w.scheduled_start, w.created_at) DESC`,
    [clientId],
  );
  res.json({ items, total: items.length });
}));

portalRouter.get('/orders/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'ID intervencije');
  const order = await queryOne<Record<string, any>>(
    `SELECT w.id, w.order_number, w.title, w.description, w.category, w.priority, w.status,
      w.scheduled_start, w.scheduled_end, w.completed_at, w.started_at, w.created_at,
      w.report_notes, w.resolution_summary, w.signature_name, w.follow_up_needed, w.labor_hours,
      c.name AS client_name, l.name AS location_name, l.address AS location_address, l.city AS location_city,
      l.contact_name, e.name AS equipment_name, e.brand AS equipment_brand, e.model AS equipment_model,
      e.serial_number AS equipment_serial, e.warranty_until AS equipment_warranty,
      t.full_name AS technician_name, t.phone AS technician_phone,
      i.id AS invoice_id, i.number AS invoice_number, i.status AS invoice_status,
      i.total AS invoice_total, i.issued_at AS invoice_issued_at
     FROM work_orders w
     JOIN clients c ON c.id = w.client_id
     LEFT JOIN locations l ON l.id = w.location_id
     LEFT JOIN equipment e ON e.id = w.equipment_id
     LEFT JOIN technicians t ON t.id = w.technician_id
     LEFT JOIN invoices i ON i.work_order_id = w.id
     WHERE w.id = $1 AND w.client_id = $2`,
    [id, req.user!.clientId],
  );
  if (!order) throw notFound('Intervencija nije pronađena.');
  const [photos, parts] = await Promise.all([
    query('SELECT id, kind, file_path, caption, created_at FROM work_order_photos WHERE work_order_id = $1', [id]),
    query('SELECT name, quantity FROM work_order_parts WHERE work_order_id = $1', [id]),
  ]);
  res.json({ ...order, photos, parts, signature_data: undefined });
}));

portalRouter.post('/requests', asyncHandler(async (req, res) => {
  const clientId = req.user!.clientId;
  if (!clientId) throw forbidden('Vaš nalog nije povezan sa klijentom.');
  const data = validate(
    z.object({
      locationId: z.number().int().positive(),
      equipmentId: z.number().int().positive().nullable().optional(),
      title: z.string().min(5, 'Kratko opišite problem (najmanje 5 karaktera).'),
      description: z.string().min(10, 'Opišite problem detaljnije (najmanje 10 karaktera).'),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
      preferredDate: z.string().nullable().optional(),
    }),
    req.body,
  );
  const location = await queryOne('SELECT id FROM locations WHERE id = $1 AND client_id = $2', [
    data.locationId, clientId,
  ]);
  if (!location) throw badRequest('Izabrana lokacija nije vaša.');
  let category = 'OTHER';
  if (data.equipmentId) {
    const equipment = await queryOne<{ category: string }>(
      'SELECT category FROM equipment WHERE id = $1 AND client_id = $2',
      [data.equipmentId, clientId],
    );
    if (!equipment) throw badRequest('Izabrana oprema nije vaša.');
    category = equipment.category;
  }
  const preferred = data.preferredDate ? new Date(data.preferredDate) : null;
  if (preferred && Number.isNaN(preferred.getTime())) throw badRequest('Neispravan željeni datum.');
  const orderNumber = await nextOrderNumber(req.user!.companyId);
  const row = await queryOne<{ id: number }>(
    `INSERT INTO work_orders (company_id, client_id, location_id, equipment_id, order_number, title,
      description, category, priority, status, source, scheduled_start, sla_due_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'NEW','CLIENT_PORTAL',$10,$11,$12) RETURNING id`,
    [
      req.user!.companyId, clientId, data.locationId, data.equipmentId ?? null, orderNumber,
      data.title, data.description, category, data.priority,
      preferred ? preferred.toISOString() : null,
      new Date(Date.now() + (PRIORITY_HOURS[data.priority ?? 'NORMAL'] ?? 24) * 3_600_000).toISOString(),
      req.user!.id,
    ],
  );
  const admins = await query<{ id: number }>(
    `SELECT id FROM users WHERE company_id = $1 AND role IN ('ADMIN','DISPATCHER') AND active = true`,
    [req.user!.companyId],
  );
  for (const admin of admins) {
    await notify(
      req.user!.companyId, admin.id, 'REQUEST', 'Novi zahtev iz klijentskog portala',
      `${data.title} — zahtev je poslao ${req.user!.fullName}.`,
      `/app/nalozi/${row!.id}`,
    );
  }
  await audit(req, 'CREATE_REQUEST', 'work_order', row!.id, {
    orderNumber, title: data.title, priority: data.priority,
  });
  res.status(201).json({
    id: row!.id,
    orderNumber,
    message: 'Zahtev je poslat. Servisni tim će vas kontaktirati radi potvrde termina.',
  });
}));

portalRouter.get('/equipment', asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT e.*, l.name AS location_name, (e.warranty_until - CURRENT_DATE) AS warranty_days_left,
      (SELECT max(w.completed_at) FROM work_orders w WHERE w.equipment_id = e.id AND w.status = 'COMPLETED') AS last_service_at,
      (SELECT count(*)::int FROM work_orders w WHERE w.equipment_id = e.id AND w.status = 'COMPLETED') AS service_count
     FROM equipment e LEFT JOIN locations l ON l.id = e.location_id
     WHERE e.client_id = $1 ORDER BY e.criticality DESC, e.name`,
    [req.user!.clientId],
  );
  res.json({ items, total: items.length });
}));

portalRouter.get('/locations', asyncHandler(async (req, res) => {
  const items = await query('SELECT * FROM locations WHERE client_id = $1 ORDER BY name', [
    req.user!.clientId,
  ]);
  res.json({ items, total: items.length });
}));

portalRouter.get('/invoices', asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT i.*, w.order_number,
      (i.status IN ('SENT','OVERDUE') AND i.due_at < now()) AS is_overdue
     FROM invoices i LEFT JOIN work_orders w ON w.id = i.work_order_id
     WHERE i.client_id = $1 AND i.status <> 'DRAFT' ORDER BY i.issued_at DESC`,
    [req.user!.clientId],
  );
  res.json({ items, total: items.length });
}));

portalRouter.get('/notifications', asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT * FROM notifications WHERE company_id = $1 AND user_id = $2
     ORDER BY created_at DESC LIMIT 30`,
    [req.user!.companyId, req.user!.id],
  );
  res.json({ items, unread: items.filter((i: any) => !i.read).length });
}));

portalRouter.post('/notifications/read-all', asyncHandler(async (req, res) => {
  await query(
    'UPDATE notifications SET read = true WHERE company_id = $1 AND user_id = $2',
    [req.user!.companyId, req.user!.id],
  );
  res.json({ ok: true });
}));

portalRouter.patch('/profile', asyncHandler(async (req, res) => {
  const data = validate(
    z.object({
      fullName: z.string().min(2).optional(),
      phone: z.string().optional(),
    }),
    req.body,
  );
  const fields: string[] = [];
  const values: unknown[] = [];
  if (data.fullName !== undefined) { values.push(data.fullName); fields.push(`full_name = $${values.length}`); }
  if (data.phone !== undefined) { values.push(data.phone); fields.push(`phone = $${values.length}`); }
  if (!fields.length) throw badRequest('Nema podataka za izmenu.');
  values.push(req.user!.id);
  await query(`UPDATE users SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
  await audit(req, 'UPDATE_PROFILE', 'user', req.user!.id, data);
  res.json({ ok: true });
}));
