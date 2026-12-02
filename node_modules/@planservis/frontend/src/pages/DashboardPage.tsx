import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  CreditCard,
  FileWarning,
  Gauge,
  Package,
  Plus,
  ShieldAlert,
  Siren,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { RevenueAreaChart, StatusDonut } from '../components/charts';
import { WorkOrderForm } from '../components/WorkOrderForm';
import { Avatar, Badge, Button, Card, ErrorState, Loading, PageHeader, Progress } from '../components/ui';
import { money, money2, num, pct, relative, time, label } from '../lib/format';

export function DashboardPage() {
  const { user } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const load = () => {
    setLoading(true);
    api('/api/dashboard')
      .then(setData)
      .catch((err) => error(err.message ?? 'Pregled nije dostupan.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) return <Loading text="Pripremam današnji pregled…" />;
  if (!data) return <ErrorState message="Pregled trenutno nije dostupan." onRetry={load} />;

  const k = data.kpis;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Dobro jutro' : hour < 17 ? 'Dobar dan' : 'Dobro veče';
  const alertItems = [
    { icon: Siren, label: 'SLA prekoračen', value: data.alerts.slaBreached, to: '/app/nalozi?status=open', tone: 'red' },
    { icon: UserCheck, label: 'Nedodeljeni nalozi', value: data.alerts.unassigned, to: '/app/nalozi?unassigned=1', tone: 'amber' },
    { icon: CreditCard, label: 'Dospele fakture', value: data.alerts.overdueInvoices, to: '/app/fakture?status=OVERDUE', tone: 'rose' },
    { icon: ShieldAlert, label: 'Garancija ističe (60 d)', value: data.alerts.warrantySoon, to: '/app/oprema?warranty=soon', tone: 'blue' },
    { icon: CalendarCheck, label: 'Ugovori ističu (30 d)', value: data.alerts.contractsSoon, to: '/app/klijenti', tone: 'violet' },
    { icon: Package, label: 'Niske zalihe', value: data.alerts.lowStock, to: '/app/podesavanja?tab=delovi', tone: 'slate' },
  ].filter((item) => item.value > 0);

  return (
    <div className="page dashboard-page">
      <PageHeader
        eyebrow={new Date().toLocaleDateString('sr-Latn-RS', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        title={`${greeting}, ${user?.fullName?.split(' ')[0] ?? ''}.`}
        description={
          k.todayOrders > 0
            ? `Danas vas čeka ${k.todayOrders} ${k.todayOrders === 1 ? 'intervencija' : 'intervencije'} — ${k.inProgress} je u toku.`
            : 'Nema zakazanih intervencija za danas. Iskoristite vreme za preventivne preglede.'
        }
        actions={
          <>
            <Button variant="secondary" icon={<CalendarDays size={17} />} onClick={() => navigate('/app/kalendar')}>
              Kalendar
            </Button>
            <Button icon={<Plus size={17} />} onClick={() => setCreateOpen(true)}>Novi nalog</Button>
          </>
        }
      />

      {alertItems.length > 0 && (
        <div className="alert-strip">
          <span className="alert-strip-label"><AlertTriangle size={15} /> Zahteva pažnju</span>
          {alertItems.map((item) => (
            <Link key={item.label} to={item.to} className={`alert-chip tone-${item.tone}`}>
              <item.icon size={14} />
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </Link>
          ))}
        </div>
      )}

      <div className="kpi-grid">
        <Card className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-icon teal"><CircleDollarSign size={20} /></span>
            <Badge value="PAID">Prihod · mesec</Badge>
          </div>
          <strong className="kpi-value">{money(k.revenueMonth)}</strong>
          <span className="kpi-sub">
            <span className="trend up"><TrendingUp size={13} /> Naplaćeno {money(k.collectedMonth)}</span>
          </span>
          <span className="kpi-foot">Potraživanja: {money(k.outstanding)}</span>
        </Card>

        <Card className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-icon blue"><Wrench size={20} /></span>
            <Badge value="ASSIGNED">Aktivni nalozi</Badge>
          </div>
          <strong className="kpi-value">{k.openOrders}</strong>
          <span className="kpi-sub">
            <span className="trend up"><Clock3 size={13} /> {k.inProgress} u toku · {k.todayOrders} danas</span>
          </span>
          <span className="kpi-foot">{k.unassignedOrders} čeka dodelu · {k.urgentOrders} urgentno</span>
        </Card>

        <Card className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-icon green"><Gauge size={20} /></span>
            <span className="kpi-score">{pct(k.slaCompliance)}</span>
          </div>
          <strong className="kpi-value">{pct(k.slaCompliance)}</strong>
          <span className="kpi-sub">
            <span className="trend up">SLA ispunjenost · 60 dana</span>
          </span>
          <Progress value={k.slaCompliance} tone="#10b981" />
        </Card>

        <Card className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-icon amber"><Users size={20} /></span>
            <Badge value="ACTIVE">{k.technicians} tehničara</Badge>
          </div>
          <strong className="kpi-value">{pct(k.utilization)}</strong>
          <span className="kpi-sub">
            <span className="trend up">Iskorišćenost tima · 30 dana</span>
          </span>
          <Progress value={k.utilization} tone="#f59e0b" />
        </Card>
      </div>

      <div className="dashboard-main">
        <Card
          title="Prihod i fakturisanje"
          subtitle="Poslednjih šest meseci"
          actions={
            <Link className="card-link" to="/app/izvestaji">
              Detaljni izveštaji <ArrowUpRight size={15} />
            </Link>
          }
        >
          <div className="chart-legend-row">
            <div><span className="legend-dot teal" /> Prihod</div>
            <div className="chart-total">
              <strong>{money(data.revenueMonths.reduce((sum: number, item: any) => sum + Number(item.revenue), 0))}</strong>
              <span>ukupno u periodu</span>
            </div>
          </div>
          <RevenueAreaChart data={data.revenueMonths} />
        </Card>

        <Card title="Nalozi po statusu" subtitle={`${k.openOrders} otvorenih od ukupno ${data.ordersByStatus.reduce((s: number, i: any) => s + i.count, 0)}`}>
          <StatusDonut data={data.ordersByStatus} />
        </Card>
      </div>

      <div className="dashboard-secondary">
        <Card
          title="Današnji raspored"
          subtitle={data.todayOrders.length ? `${data.todayOrders.length} intervencija` : 'Nema intervencija'}
          actions={<Link className="card-link" to="/app/kalendar">Ceo kalendar <ArrowRight size={15} /></Link>}
          padded={false}
        >
          {data.todayOrders.length === 0 ? (
            <div className="inline-empty">
              <CalendarDays size={22} />
              <p>Danas nema zakazanih intervencija.</p>
              <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>Zakaži intervenciju</Button>
            </div>
          ) : (
            <div className="schedule-list">
              {data.todayOrders.map((order: any) => (
                <Link to={`/app/nalozi/${order.id}`} key={order.id} className="schedule-row">
                  <span className="schedule-time">{time(order.scheduledStart)}</span>
                  <span
                    className="schedule-line"
                    style={{ background: order.technicianColor ?? '#94a3b8' }}
                  />
                  <span className="schedule-body">
                    <span className="schedule-title">{order.title}</span>
                    <span className="schedule-meta">
                      {order.clientName} · {order.locationName ?? 'Bez lokacije'}
                    </span>
                  </span>
                  <span className="schedule-tech">
                    <Avatar name={order.technicianName ?? 'Nedodeljen'} color={order.technicianColor} size={26} />
                    <span>{order.technicianName ?? 'Nedodeljen'}</span>
                  </span>
                  <Badge value={order.status} />
                  <Badge value={order.priority} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Tehničari danas"
          subtitle={`${data.technicians.filter((tech: any) => tech.available).length} dostupno`}
          actions={<Link className="card-link" to="/app/tehnicari">Svi tehničari <ArrowRight size={15} /></Link>}
          padded={false}
        >
          <div className="technician-list">
            {data.technicians.map((tech: any) => (
              <div className="technician-row" key={tech.id}>
                <Avatar name={tech.fullName} color={tech.color} size={36} />
                <div className="technician-row-body">
                  <strong>{tech.fullName}</strong>
                  <span>{tech.branchName ?? 'Bez poslovnice'} · {tech.openOrders} otvorenih</span>
                </div>
                <span className={`availability ${tech.available ? 'on' : 'off'}`}>
                  {tech.available ? 'Dostupan' : 'Odsutan'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="dashboard-bottom">
        <Card title="Aktivnost tima" subtitle="Poslednje promene u sistemu" padded={false}>
          <div className="activity-list">
            {data.activity.map((item: any) => (
              <div className="activity-row" key={item.id}>
                <span className="activity-dot" />
                <div>
                  <span><strong>{item.actorName}</strong> · {item.action.toLowerCase().replaceAll('_', ' ')}</span>
                  <small>{item.entity} #{item.entityId} · {relative(item.createdAt)}</small>
                </div>
              </div>
            ))}
            {data.activity.length === 0 && <p className="muted pad">Nema aktivnosti.</p>}
          </div>
        </Card>

        <Card title="Najbolji klijenti" subtitle="Po fakturisanom prihodu" padded={false}>
          <div className="top-clients">
            {data.topClients.map((client: any, index: number) => (
              <Link to={`/app/klijenti/${client.id}`} key={client.id} className="top-client-row">
                <span className="top-client-rank">{index + 1}</span>
                <div>
                  <strong>{client.name}</strong>
                  <span>{client.invoices} {client.invoices === 1 ? 'faktura' : 'fakture'}</span>
                </div>
                <strong className="top-client-value">{money(client.revenue)}</strong>
              </Link>
            ))}
          </div>
        </Card>

        <Card title="Novi zahtevi" subtitle="Poslednje prijavljeni nalozi" padded={false}>
          <div className="recent-orders">
            {data.recentOrders.slice(0, 4).map((order: any) => (
              <Link to={`/app/nalozi/${order.id}`} key={order.id} className="recent-order-row">
                <span className="recent-order-icon"><FileWarning size={16} /></span>
                <div>
                  <strong>{order.title}</strong>
                  <span>{order.clientName} · {relative(order.createdAt)}</span>
                </div>
                <Badge value={order.status} />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <WorkOrderForm
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(order) => navigate(`/app/nalozi/${order.id}`)}
      />
    </div>
  );
}
