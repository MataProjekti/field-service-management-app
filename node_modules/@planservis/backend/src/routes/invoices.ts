import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db/index.js';
import {
  asyncHandler, audit, forbidden, notFound, notify, pagination, parseId, validate,
} from '../http.js';
import { staffOnly } from '../auth.js';
import { renderInvoicePdf } from '../lib/pdf.js';

export const invoicesRouter = Router();

async function loadInvoice(companyId: number, id: number): Promise<Record<string, any>> {
  const invoice = await queryOne<Record<string, any>>(
    `SELECT i.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone,
      c.address AS client_address, c.city AS client_city, c.tax_id AS client_tax_id,
      w.order_number, w.title AS order_title, w.id AS work_order_ref
     FROM invoices i
     JOIN clients c ON c.id = i.client_id
     LEFT JOIN work_orders w ON w.id = i.work_order_id
     WHERE i.id = $1 AND i.company_id = $2`,
    [id, companyId],
  );
  if (!invoice) throw notFound('Faktura nije pronađena.');
  const items = await query('SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id', [id]);
  return { ...(invoice as Record<string, any>), items };
}

invoicesRouter.get(
  '/',
  staffOnly,
  asyncHandler(async (req, res) => {
    const { limit, offset } = pagination(req, 100);
    const params: unknown[] = [req.user!.companyId];
    let where = 'i.company_id = $1';
    const status = String(req.query.status ?? '').trim();
    if (status && status !== 'all') {
      const statuses = status.split(',').filter(Boolean);
      params.push(statuses);
      where += ` AND i.status = ANY($${params.length}::text[])`;
    }
    const q = String(req.query.q ?? '').trim();
    if (q) {
      params.push(`%${q}%`);
      where += ` AND (i.number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR w.order_number ILIKE $${params.length})`;
    }
    if (req.query.from) {
      params.push(new Date(String(req.query.from)).toISOString());
      where += ` AND i.issued_at >= $${params.length}`;
    }
    if (req.query.to) {
      params.push(new Date(String(req.query.to)).toISOString());
      where += ` AND i.issued_at <= $${params.length}`;
    }
    const count = await queryOne<{ total: number }>(
      `SELECT count(*)::int AS total FROM invoices i JOIN clients c ON c.id = i.client_id
       LEFT JOIN work_orders w ON w.id = i.work_order_id WHERE ${where}`,
      params,
    );
    params.push(limit, offset);
    const items = await query(
      `SELECT i.*, c.name AS client_name, w.order_number,
        (i.status IN ('SENT','OVERDUE') AND i.due_at < now()) AS is_overdue,
        (i.due_at - CURRENT_DATE) AS days_to_due
       FROM invoices i
       JOIN clients c ON c.id = i.client_id
       LEFT JOIN work_orders w ON w.id = i.work_order_id
       WHERE ${where}
       ORDER BY i.issued_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    res.json({ items, total: count?.total ?? items.length });
  }),
);

invoicesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID fakture');
    const invoice = await loadInvoice(req.user!.companyId, id);
    if (req.user!.role === 'CLIENT' && invoice.client_id !== req.user!.clientId) {
      throw forbidden('Ova faktura ne pripada vašem nalogu.');
    }
    if (req.user!.role === 'TECHNICIAN') throw forbidden();
    res.json(invoice);
  }),
);

invoicesRouter.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID fakture');
    const invoice = await loadInvoice(req.user!.companyId, id);
    if (req.user!.role === 'CLIENT' && invoice.client_id !== req.user!.clientId) {
      throw forbidden('Ova faktura ne pripada vašem nalogu.');
    }
    if (req.user!.role === 'TECHNICIAN') throw forbidden();
    const company = await queryOne<Record<string, any>>('SELECT * FROM companies WHERE id = $1', [
      req.user!.companyId,
    ]);
    const client = {
      name: invoice.client_name,
      email: invoice.client_email,
      phone: invoice.client_phone,
      address: invoice.client_address,
      city: invoice.client_city,
      tax_id: invoice.client_tax_id,
    };
    const workOrder = invoice.order_number
      ? { order_number: invoice.order_number, title: invoice.order_title }
      : null;
    const pdf = await renderInvoicePdf(invoice, invoice.items, company ?? {}, client, workOrder);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="faktura-${invoice.number}.pdf"`);
    res.send(pdf);
  }),
);

invoicesRouter.patch(
  '/:id/status',
  staffOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'ID fakture');
    const data = validate(
      z.object({ status: z.enum(['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED']) }),
      req.body,
    );
    const invoice = await queryOne<Record<string, any>>(
      'SELECT * FROM invoices WHERE id = $1 AND company_id = $2',
      [id, req.user!.companyId],
    );
    if (!invoice) throw notFound('Faktura nije pronađena.');
    const paidAt = data.status === 'PAID' ? new Date().toISOString() : null;
    await query('UPDATE invoices SET status = $1, paid_at = $2 WHERE id = $3', [
      data.status, paidAt, id,
    ]);
    if (req.user!.role !== 'CLIENT') {
      const clientUsers = await query<{ id: number }>(
        `SELECT id FROM users WHERE client_id = $1 AND role = 'CLIENT' AND active = true`,
        [invoice.client_id],
      );
      for (const user of clientUsers) {
        await notify(
          req.user!.companyId, user.id, 'INVOICE', 'Status fakture',
          `Faktura ${invoice.number} je sada u statusu ${data.status}.`, '/portal/fakture',
        );
      }
    }
    await audit(req, 'UPDATE_STATUS', 'invoice', id, { from: invoice.status, to: data.status });
    res.json(await loadInvoice(req.user!.companyId, id));
  }),
);
