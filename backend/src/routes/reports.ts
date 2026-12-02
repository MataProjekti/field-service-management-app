import { Router } from 'express';
import { query, queryOne } from '../db/index.js';
import { staffOnly } from '../auth.js';
import { asyncHandler, badRequest } from '../http.js';

export const reportsRouter = Router();
reportsRouter.use(staffOnly);

function range(req: { query: Record<string, unknown> }) {
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const from = req.query.from
    ? new Date(String(req.query.from))
    : new Date(to.getFullYear(), to.getMonth() - 5, 1);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw badRequest('Neispravan period izveštaja.');
  }
  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);
  return { from: from.toISOString(), to: to.toISOString() };
}

reportsRouter.get('/overview', asyncHandler(async (req, res) => {
  const companyId = req.user!.companyId;
  const { from, to } = range(req);
  const [financial, orders, sla, monthly, byCategory, byTechnician, topClients, outstanding] =
    await Promise.all([
      queryOne<Record<string, number>>(
        `SELECT
          COALESCE(sum(i.subtotal),0) AS net_revenue,
          COALESCE(sum(i.tax_total),0) AS tax_total,
          COALESCE(sum(i.total),0) AS gross_revenue,
          COALESCE(sum(CASE WHEN i.status = 'PAID' THEN i.total ELSE 0 END),0) AS collected,
          COALESCE(sum(item_cost.cost),0) AS cost
         FROM invoices i
         LEFT JOIN (
           SELECT invoice_id, sum(quantity * cost_price) AS cost FROM invoice_items GROUP BY invoice_id
         ) item_cost ON item_cost.invoice_id = i.id
         WHERE i.company_id = $1 AND i.status <> 'CANCELLED' AND i.issued_at BETWEEN $2 AND $3`,
        [companyId, from, to],
      ),
      queryOne<Record<string, number>>(
        `SELECT
          count(*)::int AS created,
          count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed,
          COALESCE(sum(labor_hours),0) AS labor_hours,
          count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled
         FROM work_orders WHERE company_id = $1 AND created_at BETWEEN $2 AND $3`,
        [companyId, from, to],
      ),
      queryOne<Record<string, number>>(
        `SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE completed_at <= sla_due_at OR sla_due_at IS NULL)::int AS on_time,
          COALESCE(avg(EXTRACT(EPOCH FROM (completed_at - started_at)) / 3600),0) AS avg_hours
         FROM work_orders WHERE company_id = $1 AND status = 'COMPLETED' AND completed_at BETWEEN $2 AND $3`,
        [companyId, from, to],
      ),
      query(
        `SELECT to_char(date_trunc('month', issued_at), 'YYYY-MM') AS month,
          sum(subtotal) AS net, sum(total) AS gross, sum(tax_total) AS tax
         FROM invoices WHERE company_id = $1 AND status <> 'CANCELLED' AND issued_at BETWEEN $2 AND $3
         GROUP BY 1 ORDER BY 1`,
        [companyId, from, to],
      ),
      query(
        `SELECT w.category,
          count(w.id)::int AS orders,
          COALESCE(sum(w.labor_hours),0) AS hours,
          COALESCE(sum(i.subtotal),0) AS revenue
         FROM work_orders w LEFT JOIN invoices i ON i.work_order_id = w.id AND i.status <> 'CANCELLED'
         WHERE w.company_id = $1 AND w.created_at BETWEEN $2 AND $3
         GROUP BY w.category ORDER BY revenue DESC`,
        [companyId, from, to],
      ),
      query(
        `SELECT t.id, t.full_name, t.color,
          count(w.id) FILTER (WHERE w.status = 'COMPLETED')::int AS completed,
          count(w.id) FILTER (WHERE w.status NOT IN ('COMPLETED','CANCELLED'))::int AS open,
          COALESCE(sum(w.labor_hours) FILTER (WHERE w.status = 'COMPLETED'),0) AS hours,
          COALESCE(sum(w.labor_hours * w.labor_rate) FILTER (WHERE w.status = 'COMPLETED'),0) AS labor_value,
          count(w.id) FILTER (WHERE w.status = 'COMPLETED' AND (w.completed_at <= w.sla_due_at OR w.sla_due_at IS NULL))::int AS on_time
         FROM technicians t
         LEFT JOIN work_orders w ON w.technician_id = t.id AND w.created_at BETWEEN $2 AND $3
         WHERE t.company_id = $1 AND t.active = true
         GROUP BY t.id, t.full_name, t.color ORDER BY completed DESC`,
        [companyId, from, to],
      ),
      query(
        `SELECT c.id, c.name, COALESCE(sum(i.subtotal),0) AS revenue, count(i.id)::int AS invoices,
          COALESCE(sum(i.total),0) AS gross
         FROM clients c LEFT JOIN invoices i ON i.client_id = c.id AND i.status <> 'CANCELLED' AND i.issued_at BETWEEN $2 AND $3
         WHERE c.company_id = $1 GROUP BY c.id, c.name ORDER BY revenue DESC LIMIT 8`,
        [companyId, from, to],
      ),
      queryOne<Record<string, number>>(
        `SELECT COALESCE(sum(total),0) AS total, count(*)::int AS count
         FROM invoices WHERE company_id = $1 AND status IN ('SENT','OVERDUE')`,
        [companyId],
      ),
    ]);

  const net = Number(financial?.net_revenue ?? 0);
  const cost = Number(financial?.cost ?? 0);
  const profit = net - cost;
  const months: { key: string; label: string; net: number; gross: number; tax: number }[] = [];
  const labels = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
  const start = new Date(from);
  const end = new Date(to);
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor <= end && months.length < 18) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    const row = monthly.find((r: any) => r.month === key);
    months.push({
      key,
      label: `${labels[cursor.getMonth()]} ${String(cursor.getFullYear()).slice(2)}`,
      net: Number(row?.net ?? 0),
      gross: Number(row?.gross ?? 0),
      tax: Number(row?.tax ?? 0),
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  res.json({
    period: { from, to },
    finance: {
      netRevenue: net,
      tax: Number(financial?.tax_total ?? 0),
      grossRevenue: Number(financial?.gross_revenue ?? 0),
      collected: Number(financial?.collected ?? 0),
      cost,
      profit,
      margin: net > 0 ? Math.round((profit / net) * 1000) / 10 : 0,
      outstanding: Number(outstanding?.total ?? 0),
      outstandingCount: outstanding?.count ?? 0,
      avgTicket: orders?.completed ? net / Number(orders.completed) : 0,
    },
    operations: {
      created: orders?.created ?? 0,
      completed: orders?.completed ?? 0,
      cancelled: orders?.cancelled ?? 0,
      laborHours: Number(orders?.labor_hours ?? 0),
      slaCompliance: Number(sla?.total ?? 0)
        ? Math.round((Number(sla?.on_time ?? 0) / Number(sla?.total ?? 1)) * 100)
        : 100,
      avgCompletionHours: Math.round(Number(sla?.avg_hours ?? 0) * 10) / 10,
    },
    monthly: months,
    byCategory,
    byTechnician,
    topClients,
  });
}));

function csvEscape(value: unknown): string {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

reportsRouter.get('/export.csv', asyncHandler(async (req, res) => {
  const companyId = req.user!.companyId;
  const { from, to } = range(req);
  const type = String(req.query.type ?? 'orders');
  let headers: string[] = [];
  let rows: unknown[][] = [];
  let filename = 'izvestaj.csv';
  if (type === 'invoices') {
    const items = await query<Record<string, any>>(
      `SELECT i.number, i.issued_at, i.due_at, i.status, c.name AS client, i.subtotal, i.tax_total, i.total, w.order_number
       FROM invoices i JOIN clients c ON c.id = i.client_id
       LEFT JOIN work_orders w ON w.id = i.work_order_id
       WHERE i.company_id = $1 AND i.issued_at BETWEEN $2 AND $3 ORDER BY i.issued_at`,
      [companyId, from, to],
    );
    headers = ['Broj', 'Datum', 'Dospeva', 'Status', 'Klijent', 'Nalog', 'Osnovica', 'PDV', 'Ukupno'];
    rows = items.map((i) => [i.number, i.issued_at, i.due_at, i.status, i.client, i.order_number,
      i.subtotal, i.tax_total, i.total]);
    filename = 'fakture.csv';
  } else if (type === 'technicians') {
    const items = await query<Record<string, any>>(
      `SELECT t.full_name, t.email, count(w.id) FILTER (WHERE w.status = 'COMPLETED')::int AS completed,
        COALESCE(sum(w.labor_hours) FILTER (WHERE w.status = 'COMPLETED'),0) AS hours,
        COALESCE(sum(w.labor_hours * w.labor_rate) FILTER (WHERE w.status = 'COMPLETED'),0) AS value
       FROM technicians t LEFT JOIN work_orders w ON w.technician_id = t.id AND w.completed_at BETWEEN $2 AND $3
       WHERE t.company_id = $1 AND t.active = true GROUP BY t.id, t.full_name, t.email ORDER BY completed DESC`,
      [companyId, from, to],
    );
    headers = ['Tehničar', 'Email', 'Završeno naloga', 'Radni sati', 'Vrednost rada'];
    rows = items.map((i) => [i.full_name, i.email, i.completed, i.hours, i.value]);
    filename = 'tehnicari.csv';
  } else {
    const items = await query<Record<string, any>>(
      `SELECT w.order_number, w.created_at, w.completed_at, w.status, w.priority, w.category, w.title,
        c.name AS client, t.full_name AS technician, w.labor_hours, w.labor_rate
       FROM work_orders w JOIN clients c ON c.id = w.client_id
       LEFT JOIN technicians t ON t.id = w.technician_id
       WHERE w.company_id = $1 AND w.created_at BETWEEN $2 AND $3 ORDER BY w.created_at`,
      [companyId, from, to],
    );
    headers = ['Nalog', 'Kreirano', 'Završeno', 'Status', 'Prioritet', 'Kategorija', 'Naslov',
      'Klijent', 'Tehničar', 'Sati', 'Satnica'];
    rows = items.map((i) => [i.order_number, i.created_at, i.completed_at, i.status, i.priority,
      i.category, i.title, i.client, i.technician, i.labor_hours, i.labor_rate]);
    filename = 'radni-nalozi.csv';
  }
  const csv = '\uFEFF' + [headers.map(csvEscape).join(';'), ...rows.map((row) => row.map(csvEscape).join(';'))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}));
