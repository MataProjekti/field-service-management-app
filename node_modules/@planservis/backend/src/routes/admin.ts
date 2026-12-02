import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/index.js';
import { adminOnly, staffOnly } from '../auth.js';
import {
  asyncHandler, audit, badRequest, notFound, notify, pagination, parseId, validate,
} from '../http.js';
import { planById, PLANS } from '../plans.js';

export const adminRouter = Router();

/* ── Branches ─────────────────────────────────────────────── */

adminRouter.get('/branches', staffOnly, asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT b.*,
      (SELECT count(*)::int FROM technicians t WHERE t.branch_id = b.id AND t.active = true) AS technician_count,
      (SELECT count(*)::int FROM work_orders w WHERE w.branch_id = b.id AND w.status NOT IN ('COMPLETED','CANCELLED')) AS open_orders
     FROM branches b WHERE b.company_id = $1 ORDER BY b.created_at`,
    [req.user!.companyId],
  );
  res.json({ items, total: items.length });
}));

const branchSchema = z.object({
  name: z.string().min(2, 'Unesite naziv poslovnice.'),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().email().or(z.literal('')).optional().default(''),
  managerName: z.string().optional().default(''),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  active: z.boolean().default(true),
});

adminRouter.post('/branches', adminOnly, asyncHandler(async (req, res) => {
  const data = validate(branchSchema, req.body);
  const company = await queryOne<{ plan: string }>('SELECT plan FROM companies WHERE id = $1', [
    req.user!.companyId,
  ]);
  const plan = planById(company?.plan ?? 'PROFESSIONAL');
  const count = await queryOne<{ count: number }>(
    'SELECT count(*)::int AS count FROM branches WHERE company_id = $1',
    [req.user!.companyId],
  );
  if ((count?.count ?? 0) >= plan.branchLimit) {
    throw badRequest(`Vaš ${plan.name} paket dozvoljava do ${plan.branchLimit} poslovnica. Nadogradite paket.`);
  }
  const row = await queryOne<{ id: number }>(
    `INSERT INTO branches (company_id, name, address, city, phone, email, manager_name, lat, lng, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [req.user!.companyId, data.name, data.address, data.city, data.phone, data.email, data.managerName,
      data.lat ?? null, data.lng ?? null, data.active],
  );
  await audit(req, 'CREATE', 'branch', row!.id, { name: data.name });
  res.status(201).json(await queryOne('SELECT * FROM branches WHERE id = $1', [row!.id]));
}));

adminRouter.patch('/branches/:id', adminOnly, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'ID poslovnice');
  const existing = await queryOne('SELECT id FROM branches WHERE id = $1 AND company_id = $2', [
    id, req.user!.companyId,
  ]);
  if (!existing) throw notFound('Poslovnica nije pronađena.');
  const data = validate(branchSchema.partial(), req.body);
  const map: Record<string, string> = {
    name: 'name', address: 'address', city: 'city', phone: 'phone', email: 'email',
    managerName: 'manager_name', lat: 'lat', lng: 'lng', active: 'active',
  };
  const fields: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      values.push(value);
      fields.push(`${map[key]} = $${values.length}`);
    }
  }
  if (!fields.length) throw badRequest('Nema podataka za izmenu.');
  values.push(id);
  await query(`UPDATE branches SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
  await audit(req, 'UPDATE', 'branch', id, data);
  res.json(await queryOne('SELECT * FROM branches WHERE id = $1', [id]));
}));

/* ── Parts / warehouse ───────────────────────────────────── */

adminRouter.get('/parts', staffOnly, asyncHandler(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const params: unknown[] = [req.user!.companyId];
  let where = 'company_id = $1';
  if (q) {
    params.push(`%${q}%`);
    where += ` AND (name ILIKE $${params.length} OR sku ILIKE $${params.length})`;
  }
  const items = await query(
    `SELECT *, (stock <= min_stock) AS low_stock FROM parts WHERE ${where} ORDER BY name`,
    params,
  );
  res.json({ items, total: items.length });
}));

const partSchema = z.object({
  name: z.string().min(2, 'Unesite naziv dela.'),
  sku: z.string().optional().default(''),
  category: z.string().optional().default('OTHER'),
  stock: z.number().min(0).default(0),
  minStock: z.number().min(0).default(0),
  unitPrice: z.number().min(0).default(0),
  costPrice: z.number().min(0).default(0),
});

adminRouter.post('/parts', staffOnly, asyncHandler(async (req, res) => {
  const data = validate(partSchema, req.body);
  const row = await queryOne<{ id: number }>(
    `INSERT INTO parts (company_id, name, sku, category, stock, min_stock, unit_price, cost_price)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [req.user!.companyId, data.name, data.sku, data.category, data.stock, data.minStock,
      data.unitPrice, data.costPrice],
  );
  await audit(req, 'CREATE', 'part', row!.id, { name: data.name, stock: data.stock });
  res.status(201).json(await queryOne('SELECT * FROM parts WHERE id = $1', [row!.id]));
}));

adminRouter.patch('/parts/:id', staffOnly, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'ID dela');
  const existing = await queryOne('SELECT id FROM parts WHERE id = $1 AND company_id = $2', [
    id, req.user!.companyId,
  ]);
  if (!existing) throw notFound('Deo nije pronađen.');
  const data = validate(partSchema.partial(), req.body);
  const map: Record<string, string> = {
    name: 'name', sku: 'sku', category: 'category', stock: 'stock', minStock: 'min_stock',
    unitPrice: 'unit_price', costPrice: 'cost_price',
  };
  const fields: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      values.push(value);
      fields.push(`${map[key]} = $${values.length}`);
    }
  }
  if (!fields.length) throw badRequest('Nema podataka za izmenu.');
  values.push(id);
  await query(`UPDATE parts SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
  await audit(req, 'UPDATE', 'part', id, data);
  res.json(await queryOne('SELECT * FROM parts WHERE id = $1', [id]));
}));

/* ── Team ────────────────────────────────────────────────── */

adminRouter.get('/team', staffOnly, asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.role, u.active, u.avatar_color, u.last_login_at,
      u.created_at, u.client_id, c.name AS client_name, t.id AS technician_id
     FROM users u
     LEFT JOIN clients c ON c.id = u.client_id
     LEFT JOIN technicians t ON t.user_id = u.id
     WHERE u.company_id = $1 ORDER BY u.role, u.full_name`,
    [req.user!.companyId],
  );
  res.json({ items, total: items.length });
}));

const teamSchema = z.object({
  email: z.string().email('Email nije ispravan.'),
  fullName: z.string().min(2, 'Unesite ime i prezime.'),
  password: z.string().min(6, 'Lozinka mora imati najmanje 6 karaktera.'),
  phone: z.string().optional().default(''),
  role: z.enum(['ADMIN', 'DISPATCHER', 'TECHNICIAN', 'CLIENT']),
  clientId: z.number().int().positive().nullable().optional(),
});

adminRouter.post('/team', adminOnly, asyncHandler(async (req, res) => {
  const data = validate(teamSchema, req.body);
  const existing = await queryOne('SELECT id FROM users WHERE lower(email) = $1', [data.email.toLowerCase()]);
  if (existing) throw badRequest('Korisnik sa tim emailom već postoji.');
  if (data.role === 'CLIENT') {
    if (!data.clientId) throw badRequest('Za klijentski nalog izaberite klijenta.');
    const client = await queryOne('SELECT id FROM clients WHERE id = $1 AND company_id = $2', [
      data.clientId, req.user!.companyId,
    ]);
    if (!client) throw badRequest('Klijent nije pronađen.');
  }
  if (data.role === 'TECHNICIAN') {
    const tech = await queryOne<{ id: number }>(
      `SELECT id FROM technicians WHERE lower(email) = $1 AND company_id = $2 AND user_id IS NULL`,
      [data.email.toLowerCase(), req.user!.companyId],
    );
    if (!tech) {
      throw badRequest('Prvo dodajte tehničara u evidenciju, a zatim mu kreirajte pristup kroz karticu tehničara.');
    }
  }
  const hash = await bcrypt.hash(data.password, 10);
  const row = await queryOne<{ id: number }>(
    `INSERT INTO users (company_id, client_id, email, password_hash, full_name, phone, role, avatar_color)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [req.user!.companyId, data.role === 'CLIENT' ? data.clientId : null, data.email.toLowerCase(),
      hash, data.fullName, data.phone, data.role, data.role === 'CLIENT' ? '#c2410c' : '#0f766e'],
  );
  if (data.role === 'TECHNICIAN') {
    await query('UPDATE technicians SET user_id = $1 WHERE lower(email) = $2 AND company_id = $3', [
      row!.id, data.email.toLowerCase(), req.user!.companyId,
    ]);
  }
  await audit(req, 'CREATE', 'user', row!.id, { email: data.email, role: data.role });
  res.status(201).json({ id: row!.id });
}));

adminRouter.patch('/team/:id', adminOnly, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'ID korisnika');
  const existing = await queryOne('SELECT * FROM users WHERE id = $1 AND company_id = $2', [
    id, req.user!.companyId,
  ]);
  if (!existing) throw notFound('Korisnik nije pronađen.');
  const data = validate(
    z.object({
      fullName: z.string().min(2).optional(),
      phone: z.string().optional(),
      active: z.boolean().optional(),
      password: z.string().min(6).optional(),
      role: z.enum(['ADMIN', 'DISPATCHER', 'TECHNICIAN', 'CLIENT']).optional(),
    }),
    req.body,
  );
  const fields: string[] = [];
  const values: unknown[] = [];
  if (data.fullName !== undefined) { values.push(data.fullName); fields.push(`full_name = $${values.length}`); }
  if (data.phone !== undefined) { values.push(data.phone); fields.push(`phone = $${values.length}`); }
  if (data.active !== undefined) { values.push(data.active); fields.push(`active = $${values.length}`); }
  if (data.role !== undefined) { values.push(data.role); fields.push(`role = $${values.length}`); }
  if (data.password) {
    values.push(await bcrypt.hash(data.password, 10));
    fields.push(`password_hash = $${values.length}`);
  }
  if (!fields.length) throw badRequest('Nema podataka za izmenu.');
  values.push(id);
  await query(`UPDATE users SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
  await audit(req, 'UPDATE', 'user', id, { ...data, password: data.password ? '***' : undefined });
  res.json({ ok: true });
}));

/* ── Settings & subscription ─────────────────────────────── */

adminRouter.get('/settings', staffOnly, asyncHandler(async (req, res) => {
  const company = await queryOne('SELECT * FROM companies WHERE id = $1', [req.user!.companyId]);
  res.json({ company, plans: PLANS });
}));

adminRouter.patch('/settings', adminOnly, asyncHandler(async (req, res) => {
  const data = validate(
    z.object({
      name: z.string().min(2).optional(),
      legalName: z.string().optional(),
      email: z.string().email().or(z.literal('')).optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      city: z.string().optional(),
      taxId: z.string().optional(),
      billingEmail: z.string().email().or(z.literal('')).optional(),
      taxRate: z.number().min(0).max(100).optional(),
      invoicePrefix: z.string().max(10).optional(),
      primaryColor: z.string().optional(),
      bankName: z.string().optional(),
      bankAccount: z.string().optional(),
      website: z.string().optional(),
    }),
    req.body,
  );
  const map: Record<string, string> = {
    name: 'name', legalName: 'legal_name', email: 'email', phone: 'phone', address: 'address',
    city: 'city', taxId: 'tax_id', billingEmail: 'billing_email', taxRate: 'tax_rate',
    invoicePrefix: 'invoice_prefix', primaryColor: 'primary_color', bankName: 'bank_name',
    bankAccount: 'bank_account', website: 'website',
  };
  const fields: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      values.push(value);
      fields.push(`${map[key]} = $${values.length}`);
    }
  }
  if (!fields.length) throw badRequest('Nema podataka za izmenu.');
  values.push(req.user!.companyId);
  await query(`UPDATE companies SET ${fields.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values);
  await audit(req, 'UPDATE', 'company', req.user!.companyId, data);
  res.json(await queryOne('SELECT * FROM companies WHERE id = $1', [req.user!.companyId]));
}));

adminRouter.post('/subscription/request', adminOnly, asyncHandler(async (req, res) => {
  const data = validate(
    z.object({
      plan: z.enum(['STARTER', 'PROFESSIONAL', 'BUSINESS']),
      note: z.string().max(2000).optional().default(''),
    }),
    req.body,
  );
  const company = await queryOne<Record<string, any>>('SELECT * FROM companies WHERE id = $1', [
    req.user!.companyId,
  ]);
  await query(
    `INSERT INTO demo_requests (name, email, company, phone, team_size, plan, message, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'PLAN_REQUEST')`,
    [
      req.user!.fullName, req.user!.email, company?.name ?? '', company?.phone ?? '', 'existing',
      data.plan, data.note,
    ],
  );
  await notify(
    req.user!.companyId, req.user!.id, 'SUCCESS', 'Zahtev za promenu paketa',
    `Vaš zahtev za paket ${data.plan} je poslat. Kontaktiraćemo vas radi potvrde.`,
    '/app/pretplata',
  );
  await audit(req, 'REQUEST_PLAN', 'company', req.user!.companyId, { plan: data.plan });
  res.status(201).json({
    message: 'Zahtev je poslat. Naš tim će vas kontaktirati radi aktivacije paketa.',
  });
}));

adminRouter.get('/demo-requests', adminOnly, asyncHandler(async (_req, res) => {
  const items = await query('SELECT * FROM demo_requests ORDER BY created_at DESC LIMIT 100');
  res.json({ items, total: items.length });
}));

/* ── Audit log ───────────────────────────────────────────── */

adminRouter.get('/audit', adminOnly, asyncHandler(async (req, res) => {
  const { limit, offset, page } = pagination(req, 50);
  const params: unknown[] = [req.user!.companyId];
  let where = 'company_id = $1';
  const action = String(req.query.action ?? '').trim();
  if (action) {
    params.push(action);
    where += ` AND action = $${params.length}`;
  }
  const q = String(req.query.q ?? '').trim();
  if (q) {
    params.push(`%${q}%`);
    where += ` AND (actor_name ILIKE $${params.length} OR entity ILIKE $${params.length} OR action ILIKE $${params.length})`;
  }
  const count = await queryOne<{ total: number }>(
    `SELECT count(*)::int AS total FROM audit_logs WHERE ${where}`,
    params,
  );
  params.push(limit, offset);
  const items = await query(
    `SELECT * FROM audit_logs WHERE ${where} ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ items, total: count?.total ?? items.length, page, limit });
}));

/* ── Notifications ───────────────────────────────────────── */

adminRouter.get('/notifications', asyncHandler(async (req, res) => {
  const items = await query(
    `SELECT * FROM notifications
     WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL)
     ORDER BY created_at DESC LIMIT 30`,
    [req.user!.companyId, req.user!.id],
  );
  const unread = items.filter((item: any) => !item.read).length;
  res.json({ items, unread });
}));

adminRouter.post('/notifications/:id/read', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'ID obaveštenja');
  await query(
    'UPDATE notifications SET read = true WHERE id = $1 AND company_id = $2 AND (user_id = $3 OR user_id IS NULL)',
    [id, req.user!.companyId, req.user!.id],
  );
  res.json({ ok: true });
}));

adminRouter.post('/notifications/read-all', asyncHandler(async (req, res) => {
  await query(
    'UPDATE notifications SET read = true WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL) AND read = false',
    [req.user!.companyId, req.user!.id],
  );
  res.json({ ok: true });
}));

/* ── Global search ───────────────────────────────────────── */

adminRouter.get('/search', staffOnly, asyncHandler(async (req, res) => {
  const term = String(req.query.q ?? '').trim();
  if (term.length < 2) return res.json({ clients: [], orders: [], equipment: [] });
  const like = `%${term}%`;
  const [clients, orders, equipment] = await Promise.all([
    query(
      `SELECT id, name, city, email, phone FROM clients
       WHERE company_id = $1 AND (name ILIKE $2 OR email ILIKE $2 OR phone ILIKE $2) LIMIT 5`,
      [req.user!.companyId, like],
    ),
    query(
      `SELECT w.id, w.order_number, w.title, w.status, w.priority, c.name AS client_name
       FROM work_orders w JOIN clients c ON c.id = w.client_id
       WHERE w.company_id = $1 AND (w.order_number ILIKE $2 OR w.title ILIKE $2 OR c.name ILIKE $2)
       ORDER BY w.created_at DESC LIMIT 5`,
      [req.user!.companyId, like],
    ),
    query(
      `SELECT e.id, e.name, e.category, e.serial_number, c.name AS client_name
       FROM equipment e JOIN clients c ON c.id = e.client_id
       WHERE e.company_id = $1 AND (e.name ILIKE $2 OR e.serial_number ILIKE $2 OR e.brand ILIKE $2) LIMIT 5`,
      [req.user!.companyId, like],
    ),
  ]);
  res.json({ clients, orders, equipment });
}));
