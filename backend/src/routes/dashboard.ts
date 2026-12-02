import { Router } from 'express';
import { query, queryOne } from '../db/index.js';
import { staffOnly } from '../auth.js';
import { asyncHandler } from '../http.js';

export const dashboardRouter = Router();
dashboardRouter.use(staffOnly);

dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const companyId = req.user!.companyId;
    const [
      orderStats,
      invoiceStats,
      clientCount,
      techCount,
      sla,
      revenueRows,
      statusRows,
      todayOrders,
      upcomingOrders,
      technicians,
      alerts,
      activity,
      recentOrders,
      topClients,
    ] = await Promise.all([
      queryOne<Record<string, number>>(
        `SELECT
          count(*) FILTER (WHERE status NOT IN ('COMPLETED','CANCELLED'))::int AS open_orders,
          count(*) FILTER (WHERE priority = 'URGENT' AND status NOT IN ('COMPLETED','CANCELLED'))::int AS urgent_orders,
          count(*) FILTER (WHERE scheduled_start::date = CURRENT_DATE AND status NOT IN ('COMPLETED','CANCELLED'))::int AS today_orders,
          count(*) FILTER (WHERE technician_id IS NULL AND status NOT IN ('COMPLETED','CANCELLED'))::int AS unassigned_orders,
          count(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS in_progress,
          count(*) FILTER (WHERE status = 'COMPLETED' AND completed_at >= date_trunc('month', now()))::int AS completed_month,
          count(*) FILTER (WHERE status = 'COMPLETED' AND completed_at >= now() - INTERVAL '30 days')::int AS completed_30d,
          COALESCE(sum(labor_hours) FILTER (WHERE status = 'COMPLETED' AND completed_at >= now() - INTERVAL '30 days'),0) AS hours_30d,
          count(*) FILTER (WHERE sla_due_at < now() AND status NOT IN ('COMPLETED','CANCELLED'))::int AS sla_breached
         FROM work_orders WHERE company_id = $1`,
        [companyId],
      ),
      queryOne<Record<string, number>>(
        `SELECT
          COALESCE(sum(total) FILTER (WHERE status IN ('SENT','PAID') AND issued_at >= date_trunc('month', now())),0) AS revenue_month,
          COALESCE(sum(total) FILTER (WHERE status = 'PAID' AND paid_at >= date_trunc('month', now())),0) AS collected_month,
          COALESCE(sum(total) FILTER (WHERE status IN ('SENT','OVERDUE')),0) AS outstanding,
          COALESCE(sum(total) FILTER (WHERE status = 'OVERDUE' OR (status = 'SENT' AND due_at < now())),0) AS overdue_amount,
          count(*) FILTER (WHERE status = 'OVERDUE' OR (status = 'SENT' AND due_at < now()))::int AS overdue_count
         FROM invoices WHERE company_id = $1`,
        [companyId],
      ),
      queryOne<{ count: number }>(
        'SELECT count(*)::int AS count FROM clients WHERE company_id = $1 AND status = $2',
        [companyId, 'ACTIVE'],
      ),
      queryOne<{ count: number }>(
        'SELECT count(*)::int AS count FROM technicians WHERE company_id = $1 AND active = true',
        [companyId],
      ),
      queryOne<Record<string, number>>(
        `SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE completed_at <= sla_due_at OR sla_due_at IS NULL)::int AS on_time
         FROM work_orders WHERE company_id = $1 AND status = 'COMPLETED'
         AND completed_at >= now() - INTERVAL '60 days'`,
        [companyId],
      ),
      query(
        `SELECT to_char(date_trunc('month', issued_at), 'YYYY-MM') AS month,
          sum(total) AS revenue, count(*)::int AS invoices
         FROM invoices
         WHERE company_id = $1 AND status <> 'CANCELLED'
           AND issued_at >= date_trunc('month', now()) - INTERVAL '5 months'
         GROUP BY 1 ORDER BY 1`,
        [companyId],
      ),
      query(
        `SELECT status, count(*)::int AS count FROM work_orders WHERE company_id = $1 GROUP BY status`,
        [companyId],
      ),
      query(
        `SELECT w.id, w.order_number, w.title, w.priority, w.status, w.scheduled_start, w.scheduled_end,
          c.name AS client_name, l.name AS location_name, l.city AS location_city, l.lat, l.lng,
          t.full_name AS technician_name, t.color AS technician_color
         FROM work_orders w
         JOIN clients c ON c.id = w.client_id
         LEFT JOIN locations l ON l.id = w.location_id
         LEFT JOIN technicians t ON t.id = w.technician_id
         WHERE w.company_id = $1 AND w.scheduled_start::date = CURRENT_DATE
         ORDER BY w.scheduled_start`,
        [companyId],
      ),
      query(
        `SELECT w.id, w.order_number, w.title, w.priority, w.status, w.scheduled_start,
          c.name AS client_name, t.full_name AS technician_name, t.color AS technician_color
         FROM work_orders w
         JOIN clients c ON c.id = w.client_id
         LEFT JOIN technicians t ON t.id = w.technician_id
         WHERE w.company_id = $1 AND w.status NOT IN ('COMPLETED','CANCELLED')
           AND (w.scheduled_start > now() OR w.scheduled_start IS NULL)
         ORDER BY w.scheduled_start NULLS LAST LIMIT 6`,
        [companyId],
      ),
      query(
        `SELECT t.id, t.full_name, t.color, t.available, t.lat, t.lng, t.skills, b.name AS branch_name,
          (SELECT count(*)::int FROM work_orders w WHERE w.technician_id = t.id AND w.status NOT IN ('COMPLETED','CANCELLED')) AS open_orders,
          (SELECT count(*)::int FROM work_orders w WHERE w.technician_id = t.id AND w.status = 'COMPLETED' AND w.completed_at >= now() - INTERVAL '30 days') AS completed_30d
         FROM technicians t LEFT JOIN branches b ON b.id = t.branch_id
         WHERE t.company_id = $1 AND t.active = true ORDER BY t.full_name`,
        [companyId],
      ),
      queryOne<Record<string, number>>(
        `SELECT
          (SELECT count(*)::int FROM equipment WHERE company_id = $1 AND warranty_until BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '60 days') AS warranty_soon,
          (SELECT count(*)::int FROM maintenance_contracts WHERE company_id = $1 AND active = true AND next_due_at BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days') AS contracts_soon,
          (SELECT count(*)::int FROM parts WHERE company_id = $1 AND stock <= min_stock) AS low_stock,
          (SELECT count(*)::int FROM invoices WHERE company_id = $1 AND (status = 'OVERDUE' OR (status = 'SENT' AND due_at < now()))) AS overdue_invoices,
          (SELECT count(*)::int FROM work_orders WHERE company_id = $1 AND technician_id IS NULL AND status NOT IN ('COMPLETED','CANCELLED')) AS unassigned
        `,
        [companyId],
      ),
      query(
        `SELECT id, action, entity, entity_id, actor_name, details, created_at FROM audit_logs
         WHERE company_id = $1 ORDER BY created_at DESC LIMIT 10`,
        [companyId],
      ),
      query(
        `SELECT w.id, w.order_number, w.title, w.status, w.priority, w.created_at, c.name AS client_name
         FROM work_orders w JOIN clients c ON c.id = w.client_id
         WHERE w.company_id = $1 ORDER BY w.created_at DESC LIMIT 6`,
        [companyId],
      ),
      query(
        `SELECT c.id, c.name, COALESCE(sum(i.total),0) AS revenue, count(i.id)::int AS invoices
         FROM clients c LEFT JOIN invoices i ON i.client_id = c.id AND i.status IN ('SENT','PAID')
         WHERE c.company_id = $1 GROUP BY c.id, c.name ORDER BY revenue DESC LIMIT 5`,
        [companyId],
      ),
    ]);

    const monthLabels = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
    const revenueMonths: { key: string; label: string; revenue: number; invoices: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const row = revenueRows.find((r: any) => r.month === key);
      revenueMonths.push({
        key,
        label: `${monthLabels[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        revenue: Number(row?.revenue ?? 0),
        invoices: Number(row?.invoices ?? 0),
      });
    }

    const activeTechs = Number(techCount?.count ?? 0);
    const utilization = activeTechs
      ? Math.round((Number(orderStats?.hours_30d ?? 0) / (activeTechs * 160)) * 100)
      : 0;

    res.json({
      kpis: {
        openOrders: orderStats?.open_orders ?? 0,
        urgentOrders: orderStats?.urgent_orders ?? 0,
        todayOrders: orderStats?.today_orders ?? 0,
        unassignedOrders: orderStats?.unassigned_orders ?? 0,
        inProgress: orderStats?.in_progress ?? 0,
        completedMonth: orderStats?.completed_month ?? 0,
        revenueMonth: Number(invoiceStats?.revenue_month ?? 0),
        collectedMonth: Number(invoiceStats?.collected_month ?? 0),
        outstanding: Number(invoiceStats?.outstanding ?? 0),
        overdueAmount: Number(invoiceStats?.overdue_amount ?? 0),
        overdueCount: invoiceStats?.overdue_count ?? 0,
        clients: clientCount?.count ?? 0,
        technicians: activeTechs,
        slaCompliance: Number(sla?.total ?? 0)
          ? Math.round((Number(sla?.on_time ?? 0) / Number(sla?.total ?? 1)) * 100)
          : 100,
        utilization,
      },
      revenueMonths,
      ordersByStatus: statusRows,
      todayOrders,
      upcomingOrders,
      technicians,
      alerts: {
        warrantySoon: alerts?.warranty_soon ?? 0,
        contractsSoon: alerts?.contracts_soon ?? 0,
        lowStock: alerts?.low_stock ?? 0,
        overdueInvoices: alerts?.overdue_invoices ?? 0,
        unassigned: alerts?.unassigned ?? 0,
        slaBreached: orderStats?.sla_breached ?? 0,
      },
      activity,
      recentOrders,
      topClients,
    });
  }),
);
