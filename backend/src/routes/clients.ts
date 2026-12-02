import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/index.js';
import { asyncHandler, audit, badRequest, notFound, pagination, parseId, validate } from '../http.js';
import { staffOnly } from '../auth.js';

export const clientsRouter = Router();
clientsRouter.use(staffOnly);

const clientSchema = z.object({
  name: z.string().min(2, 'Unesite naziv klijenta.'),
  type: z.enum(['COMPANY', 'INDIVIDUAL']).default('COMPANY'),
  taxId: z.string().optional().default(''),
  email: z.string().email('Email nije ispravan.').or(z.literal('')).optional().default(''),
  phone: z.string().optional().default(''),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  notes: z.string().max(3000).optional().default(''),
  status: z.enum(['ACTIVE', 'PROSPECT', 'INACTIVE']).default('ACTIVE'),
});

clientsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { limit, offset } = pagination(req, 100);
    const q = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const params: unknown[] = [req.user!.companyId];
    let where = 'c.company_id = $1';
    if (q) {
      params.push(`%${q}%`);
      where += ` AND (c.name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR c.city ILIKE $${params.length})`;
    }
    if (status) {
      params.push(status);
      where += ` AND c.status = $${params.length}`;
    }
    params.push(limit, offset);
    const items = await query(
      `SELECT c.*,
        (SELECT count(*)::int FROM locations l WHERE l.client_id = c.id) AS location_count,
        (SELECT count(*)::int FROM equipment e WHERE e.client_id = c.id) AS equipment_count,
        (SELECT count(*)::int FROM work_orders w WHERE w.client_id = c.id AND w.status NOT IN ('COMPLETED','CANCELLED')) AS open_orders,
        (SELECT max(w.created_at) FROM work_orders w WHERE w.client_id = c.id) AS last_order_at,
        (SELECT COALESCE(sum(i.total),0) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('SENT','OVERDUE')) AS outstanding
       FROM clients c
       WHERE ${where}
       ORDER BY c.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const count = await queryOne<{ total: number }>(
      `SELECT count(*)::int AS total FROM clients c WHERE ${where.replace(/ LIMIT.*$/, '')}`,
      params.slice(0, params.length - 2),
    );
    res.json({ items, total: count?.total ?? items.length });
  }),
);

clientsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = validate(clientSchema, req.body);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO clients (company_id, name, type, tax_id, email, phone, address, city, notes, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        req.user!.companyId, data.name, data.type, data.taxId, (data.email ?? '').toLowerCase(), data.phone,
        data.address, data.city, data.notes, data.status,
      ],
    );
    await audit(req, 'CREATE', 'client', row!.id, { name: data.name });
    res.status(201).json(await getClient(req.user!.companyId, row!.id));
  }),
);

async function getClient(companyId: number, id: number) {
  const client = await queryOne(
    `SELECT c.*,
      (SELECT COALESCE(sum(i.total),0) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('SENT','OVERDUE')) AS outstanding
     FROM clients c WHERE c.id = $1 AND c.company_id = $2`,
    [id, companyId],
  );
  if (!client) throw notFound('Klijent nije pronađen.');
  const [locations, equipment, orders, invoices, contracts] = await Promise.all([
    query('SELECT * FROM locations WHERE client_id = $1 ORDER BY created_at', [id]),
    query('SELECT * FROM equipment WHERE client_id = $1 ORDER BY created_at DESC', [id]),
    query(
      `SELECT w.*, t.full_name AS technician_name, e.name AS equipment_name,
        (SELECT count(*)::int FROM work_order_photos p WHERE p.work_order_id = w.id) AS photo_count
       FROM work_orders w
       LEFT JOIN technicians t ON t.id = w.technician_id
       LEFT JOIN equipment e ON e.id = w.equipment_id
       WHERE w.client_id = $1 ORDER BY w.created_at DESC LIMIT 30`,
      [id],
    ),
    query(
      `SELECT i.*, w.order_number FROM invoices i LEFT JOIN work_orders w ON w.id = i.work_order_id
       WHERE i.client_id = $1 ORDER BY i.issued_at DESC`,
      [id],
    ),
    query(
      `SELECT mc.*, e.name AS equipment_name FROM maintenance_contracts mc
       LEFT JOIN equipment e ON e.id = mc.equipment_id
       WHERE mc.client_id = $1 ORDER BY mc.next_due_at`,
      [id],
    ),
  ]);
  return { ...client, locations, equipment, orders, invoices, contracts };
}

clientsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(await getClient(req.user!.companyId, parseId(req.params.id, 'ID klijenta')));
  }),
);

clientsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID klijenta');
    const existing = await queryOne('SELECT id FROM clients WHERE id = $1 AND company_id = $2', [
      id, req.user!.companyId,
    ]);
    if (!existing) throw notFound('Klijent nije pronađen.');
    const data = validate(clientSchema.partial(), req.body);
    const fields: string[] = [];
    const values: unknown[] = [];
    const map: Record<string, string> = {
      name: 'name', type: 'type', taxId: 'tax_id', email: 'email', phone: 'phone',
      address: 'address', city: 'city', notes: 'notes', status: 'status',
    };
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        values.push(key === 'email' ? String(value).toLowerCase() : value);
        fields.push(`${map[key]} = $${values.length}`);
      }
    }
    if (!fields.length) throw badRequest('Nema podataka za izmenu.');
    values.push(id);
    await query(`UPDATE clients SET ${fields.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values);
    await audit(req, 'UPDATE', 'client', id, data);
    res.json(await getClient(req.user!.companyId, id));
  }),
);

const locationSchema = z.object({
  name: z.string().min(2, 'Unesite naziv lokacije.'),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  postalCode: z.string().optional().default(''),
  contactName: z.string().optional().default(''),
  contactPhone: z.string().optional().default(''),
  accessNotes: z.string().optional().default(''),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

clientsRouter.post(
  '/:id/locations',
  asyncHandler(async (req, res) => {
    const clientId = parseId(req.params.id, 'ID klijenta');
    const client = await queryOne('SELECT id FROM clients WHERE id = $1 AND company_id = $2', [
      clientId, req.user!.companyId,
    ]);
    if (!client) throw notFound('Klijent nije pronađen.');
    const data = validate(locationSchema, req.body);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name,
        contact_phone, access_notes, lat, lng)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        req.user!.companyId, clientId, data.name, data.address, data.city, data.postalCode,
        data.contactName, data.contactPhone, data.accessNotes, data.lat ?? null, data.lng ?? null,
      ],
    );
    await audit(req, 'CREATE', 'location', row!.id, { clientId, name: data.name });
    res.status(201).json(await queryOne('SELECT * FROM locations WHERE id = $1', [row!.id]));
  }),
);

export const locationsRouter = Router();
locationsRouter.use(staffOnly);

locationsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID lokacije');
    const existing = await queryOne('SELECT id FROM locations WHERE id = $1 AND company_id = $2', [
      id, req.user!.companyId,
    ]);
    if (!existing) throw notFound('Lokacija nije pronađena.');
    const data = validate(locationSchema.partial(), req.body);
    const map: Record<string, string> = {
      name: 'name', address: 'address', city: 'city', postalCode: 'postal_code',
      contactName: 'contact_name', contactPhone: 'contact_phone', accessNotes: 'access_notes',
      lat: 'lat', lng: 'lng',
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
    await query(`UPDATE locations SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
    await audit(req, 'UPDATE', 'location', id, data);
    res.json(await queryOne('SELECT * FROM locations WHERE id = $1', [id]));
  }),
);

const equipmentSchema = z.object({
  locationId: z.number().int().positive().nullable().optional(),
  name: z.string().min(2, 'Unesite naziv opreme.'),
  category: z.enum(['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER']).default('OTHER'),
  brand: z.string().optional().default(''),
  model: z.string().optional().default(''),
  serialNumber: z.string().optional().default(''),
  installDate: z.string().nullable().optional(),
  warrantyUntil: z.string().nullable().optional(),
  criticality: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).default('NORMAL'),
  status: z.enum(['OPERATIONAL', 'NEEDS_SERVICE', 'OUT_OF_SERVICE']).default('OPERATIONAL'),
  notes: z.string().max(3000).optional().default(''),
});

clientsRouter.post(
  '/:id/equipment',
  asyncHandler(async (req, res) => {
    const clientId = parseId(req.params.id, 'ID klijenta');
    const client = await queryOne('SELECT id FROM clients WHERE id = $1 AND company_id = $2', [
      clientId, req.user!.companyId,
    ]);
    if (!client) throw notFound('Klijent nije pronađen.');
    const data = validate(equipmentSchema, req.body);
    if (data.locationId) {
      const location = await queryOne('SELECT id FROM locations WHERE id = $1 AND client_id = $2', [
        data.locationId, clientId,
      ]);
      if (!location) throw badRequest('Lokacija ne pripada izabranom klijentu.');
    }
    const qr = `PS-EQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const row = await queryOne<{ id: number }>(
      `INSERT INTO equipment (company_id, client_id, location_id, name, category, brand, model, serial_number,
        install_date, warranty_until, criticality, notes, qr_token, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [
        req.user!.companyId, clientId, data.locationId ?? null, data.name, data.category, data.brand,
        data.model, data.serialNumber, data.installDate ?? null, data.warrantyUntil ?? null,
        data.criticality, data.notes, qr, data.status,
      ],
    );
    await audit(req, 'CREATE', 'equipment', row!.id, { clientId, name: data.name, serial: data.serialNumber });
    res.status(201).json(await queryOne('SELECT * FROM equipment WHERE id = $1', [row!.id]));
  }),
);

export const equipmentRouter = Router();
equipmentRouter.use(staffOnly);

equipmentRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const warranty = String(req.query.warranty ?? '').trim();
    const params: unknown[] = [req.user!.companyId];
    let where = 'e.company_id = $1';
    if (q) {
      params.push(`%${q}%`);
      where += ` AND (e.name ILIKE $${params.length} OR e.serial_number ILIKE $${params.length} OR e.brand ILIKE $${params.length} OR c.name ILIKE $${params.length})`;
    }
    if (category) {
      params.push(category);
      where += ` AND e.category = $${params.length}`;
    }
    if (warranty === 'soon') {
      where += ` AND e.warranty_until BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '60 days'`;
    } else if (warranty === 'expired') {
      where += ' AND e.warranty_until < CURRENT_DATE';
    } else if (warranty === 'active') {
      where += ' AND e.warranty_until >= CURRENT_DATE';
    }
    const items = await query(
      `SELECT e.*, c.name AS client_name, l.name AS location_name,
        (e.warranty_until - CURRENT_DATE) AS warranty_days_left,
        (SELECT max(w.completed_at) FROM work_orders w WHERE w.equipment_id = e.id AND w.status = 'COMPLETED') AS last_service_at
       FROM equipment e
       JOIN clients c ON c.id = e.client_id
       LEFT JOIN locations l ON l.id = e.location_id
       WHERE ${where}
       ORDER BY e.created_at DESC`,
      params,
    );
    res.json({ items, total: items.length });
  }),
);

equipmentRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID opreme');
    const existing = await queryOne('SELECT id FROM equipment WHERE id = $1 AND company_id = $2', [
      id, req.user!.companyId,
    ]);
    if (!existing) throw notFound('Oprema nije pronađena.');
    const data = validate(equipmentSchema.partial(), req.body);
    const map: Record<string, string> = {
      locationId: 'location_id', name: 'name', category: 'category', brand: 'brand', model: 'model',
      serialNumber: 'serial_number', installDate: 'install_date', warrantyUntil: 'warranty_until',
      criticality: 'criticality', status: 'status', notes: 'notes',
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
    await query(`UPDATE equipment SET ${fields.join(', ')} WHERE id = $${values.length}`, values);
    await audit(req, 'UPDATE', 'equipment', id, data);
    res.json(await queryOne('SELECT * FROM equipment WHERE id = $1', [id]));
  }),
);
