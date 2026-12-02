import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/index.js';
import { adminOnly, staffOnly } from '../auth.js';
import { asyncHandler, audit, badRequest, notFound, parseId, validate } from '../http.js';
import { planById } from '../plans.js';

export const techniciansRouter = Router();
techniciansRouter.use(staffOnly);

const techSchema = z.object({
  fullName: z.string().min(2, 'Unesite ime tehničara.'),
  email: z.string().email('Email nije ispravan.').or(z.literal('')).optional().default(''),
  phone: z.string().optional().default(''),
  skills: z.array(z.enum(['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'])).default([]),
  homeCity: z.string().optional().default(''),
  branchId: z.number().int().positive().nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  available: z.boolean().default(true),
  hourlyRate: z.number().min(0).default(0),
  color: z.string().default('#0f766e'),
  active: z.boolean().default(true),
});

techniciansRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await query(
      `SELECT t.*, b.name AS branch_name,
        (SELECT count(*)::int FROM work_orders w WHERE w.technician_id = t.id AND w.status NOT IN ('COMPLETED','CANCELLED')) AS open_orders,
        (SELECT count(*)::int FROM work_orders w WHERE w.technician_id = t.id AND w.scheduled_start::date = CURRENT_DATE AND w.status NOT IN ('COMPLETED','CANCELLED')) AS today_orders,
        (SELECT count(*)::int FROM work_orders w WHERE w.technician_id = t.id AND w.status = 'COMPLETED' AND w.completed_at >= now() - INTERVAL '30 days') AS completed_30d,
        (SELECT COALESCE(sum(w.labor_hours),0) FROM work_orders w WHERE w.technician_id = t.id AND w.status = 'COMPLETED' AND w.completed_at >= now() - INTERVAL '30 days') AS hours_30d
       FROM technicians t
       LEFT JOIN branches b ON b.id = t.branch_id
       WHERE t.company_id = $1
       ORDER BY t.active DESC, t.full_name`,
      [req.user!.companyId],
    );
    res.json({ items, total: items.length });
  }),
);

techniciansRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = validate(techSchema, req.body);
    const company = await queryOne<{ plan: string; subscription_status: string }>(
      'SELECT plan, subscription_status FROM companies WHERE id = $1',
      [req.user!.companyId],
    );
    const plan = planById(company?.plan ?? 'PROFESSIONAL');
    const count = await queryOne<{ count: number }>(
      `SELECT count(*)::int AS count FROM technicians WHERE company_id = $1 AND active = true`,
      [req.user!.companyId],
    );
    if ((count?.count ?? 0) >= plan.technicianLimit) {
      throw badRequest(
        `Vaš ${plan.name} paket dozvoljava do ${plan.technicianLimit} aktivnih tehničara. Nadogradite paket za više tehničara.`,
      );
    }
    if (data.branchId) {
      const branch = await queryOne('SELECT id FROM branches WHERE id = $1 AND company_id = $2', [
        data.branchId, req.user!.companyId,
      ]);
      if (!branch) throw badRequest('Izabrana poslovnica ne postoji.');
    }
    const row = await queryOne<{ id: number }>(
      `INSERT INTO technicians (company_id, branch_id, full_name, email, phone, skills, home_city, lat, lng,
        available, hourly_rate, color, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
      [
        req.user!.companyId, data.branchId ?? null, data.fullName, (data.email ?? '').toLowerCase(), data.phone,
        data.skills, data.homeCity, data.lat ?? null, data.lng ?? null, data.available, data.hourlyRate,
        data.color, data.active,
      ],
    );
    await audit(req, 'CREATE', 'technician', row!.id, { name: data.fullName, skills: data.skills });
    res.status(201).json(await queryOne('SELECT * FROM technicians WHERE id = $1', [row!.id]));
  }),
);

techniciansRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID tehničara');
    const tech = await queryOne(
      `SELECT t.*, b.name AS branch_name, u.email AS login_email
       FROM technicians t
       LEFT JOIN branches b ON b.id = t.branch_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE t.id = $1 AND t.company_id = $2`,
      [id, req.user!.companyId],
    );
    if (!tech) throw notFound('Tehničar nije pronađen.');
    const orders = await query(
      `SELECT w.*, c.name AS client_name, l.name AS location_name
       FROM work_orders w
       JOIN clients c ON c.id = w.client_id
       LEFT JOIN locations l ON l.id = w.location_id
       WHERE w.technician_id = $1
       ORDER BY COALESCE(w.scheduled_start, w.created_at) DESC LIMIT 40`,
      [id],
    );
    res.json({ ...tech, orders });
  }),
);

techniciansRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID tehničara');
    const existing = await queryOne('SELECT id FROM technicians WHERE id = $1 AND company_id = $2', [
      id, req.user!.companyId,
    ]);
    if (!existing) throw notFound('Tehničar nije pronađen.');
    const data = validate(techSchema.partial(), req.body);
    const map: Record<string, string> = {
      fullName: 'full_name', email: 'email', phone: 'phone', skills: 'skills', homeCity: 'home_city',
      branchId: 'branch_id', lat: 'lat', lng: 'lng', available: 'available', hourlyRate: 'hourly_rate',
      color: 'color', active: 'active',
    };
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        values.push(key === 'email' ? String(value).toLowerCase() : value);
        fields.push(`${map[key]} = $${values.length}`);
      }
    }
    if (!fields.length) throw badRequest('Nema podataka za izmenu.');
    values.push(id);
    await query(`UPDATE technicians SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
    await audit(req, 'UPDATE', 'technician', id, data);
    res.json(await queryOne('SELECT * FROM technicians WHERE id = $1', [id]));
  }),
);

techniciansRouter.post(
  '/:id/account',
  adminOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID tehničara');
    const tech = await queryOne<{
      id: number; full_name: string; email: string; user_id: number | null;
    }>('SELECT id, full_name, email, user_id FROM technicians WHERE id = $1 AND company_id = $2', [
      id, req.user!.companyId,
    ]);
    if (!tech) throw notFound('Tehničar nije pronađen.');
    if (tech.user_id) throw badRequest('Tehničar već ima korisnički nalog.');
    const data = validate(
      z.object({
        email: z.string().email('Email nije ispravan.'),
        password: z.string().min(6, 'Lozinka mora imati najmanje 6 karaktera.'),
      }),
      req.body,
    );
    const existing = await queryOne('SELECT id FROM users WHERE lower(email) = $1', [data.email.toLowerCase()]);
    if (existing) throw badRequest('Korisnik sa tim emailom već postoji.');
    const hash = await bcrypt.hash(data.password, 10);
    const user = await queryOne<{ id: number }>(
      `INSERT INTO users (company_id, email, password_hash, full_name, phone, role, avatar_color)
       VALUES ($1,$2,$3,$4,$5,'TECHNICIAN','#0891b2') RETURNING id`,
      [req.user!.companyId, data.email.toLowerCase(), hash, tech.full_name, null],
    );
    await query('UPDATE technicians SET user_id = $1 WHERE id = $2', [user!.id, id]);
    await audit(req, 'CREATE_ACCOUNT', 'technician', id, { email: data.email });
    res.status(201).json({ ok: true, userId: user!.id });
  }),
);
