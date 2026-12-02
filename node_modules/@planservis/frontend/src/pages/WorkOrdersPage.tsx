import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  Filter,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  UserRound,
  Wrench,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Select } from '../components/ui';
import { WorkOrderForm } from '../components/WorkOrderForm';
import { dateTime, label, money, time } from '../lib/format';

const STATUS_TABS = [
  { id: 'open', label: 'Otvoreni' },
  { id: 'all', label: 'Svi' },
  { id: 'NEW', label: 'Novi' },
  { id: 'ASSIGNED', label: 'Dodeljeni' },
  { id: 'SCHEDULED', label: 'Zakazani' },
  { id: 'IN_PROGRESS', label: 'U toku' },
  { id: 'COMPLETED', label: 'Završeni' },
];

export function WorkOrdersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { error } = useToast();
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const status = params.get('status') ?? 'open';
  const search = params.get('q') ?? '';
  const priority = params.get('priority') ?? '';
  const technicianId = params.get('technicianId') ?? '';
  const unassigned = params.get('unassigned') === '1';

  const load = () => {
    setLoading(true);
    const query: Record<string, string> = { status, limit: '200' };
    if (search) query.q = search;
    if (priority) query.priority = priority;
    if (technicianId) query.technicianId = technicianId;
    api<{ items: any[]; total: number }>(`/api/work-orders${qs(query)}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api<{ items: any[] }>('/api/technicians')
      .then((res) => setTechnicians(res.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [status, search, priority, technicianId]);

  // Keep filter changes in the URL so links from the dashboard land in the right view.
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || (key === 'status' && value === 'open')) next.delete(key);
    else next.set(key, value);
    if (key !== 'unassigned') next.delete('unassigned');
    setParams(next, { replace: true });
  };

  const items = useMemo(() => {
    if (!data) return [];
    if (!unassigned) return data.items;
    return data.items.filter((order) => !order.technicianId);
  }, [data, unassigned]);

  const stats = useMemo(() => {
    const all = data?.items ?? [];
    return {
      total: data?.total ?? 0,
      urgent: all.filter((order) => order.priority === 'URGENT' && !['COMPLETED', 'CANCELLED'].includes(order.status)).length,
      unassigned: all.filter((order) => !order.technicianId && !['COMPLETED', 'CANCELLED'].includes(order.status)).length,
      inProgress: all.filter((order) => order.status === 'IN_PROGRESS').length,
    };
  }, [data]);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Operativa"
        title="Radni nalozi"
        description={`${stats.total} naloga u evidenciji · ${stats.unassigned} čeka dodelu · ${stats.urgent} urgentno`}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<UserRound size={17} />}
              onClick={() => update('unassigned', unassigned ? '' : '1')}
            >
              {unassigned ? 'Prikaži sve' : 'Samo nedodeljeni'}
            </Button>
            <Button icon={<Plus size={17} />} onClick={() => setCreateOpen(true)}>Novi nalog</Button>
          </>
        }
      />

      <Card padded={false} className="filter-card">
        <div className="filter-tabs">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={status === tab.id ? 'active' : ''}
              onClick={() => update('status', tab.id)}
            >
              {tab.label}
              {tab.id === 'open' && <span>{stats.total}</span>}
            </button>
          ))}
        </div>
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <Input
              value={search}
              onChange={(event) => update('q', event.target.value)}
              placeholder="Broj naloga, naslov ili klijent…"
            />
          </div>
          <div className="filter-selects">
            <Select value={priority} onChange={(event) => update('priority', event.target.value)}>
              <option value="">Svi prioriteti</option>
              {['URGENT', 'HIGH', 'NORMAL', 'LOW'].map((value) => (
                <option key={value} value={value}>{label(value)}</option>
              ))}
            </Select>
            <Select value={technicianId} onChange={(event) => update('technicianId', event.target.value)}>
              <option value="">Svi tehničari</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>{tech.fullName}</option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <div className="mini-stats">
        <div><span>Ukupno prikazano</span><strong>{items.length}</strong></div>
        <div><span>U toku</span><strong>{stats.inProgress}</strong></div>
        <div><span>Nedodeljeno</span><strong className={stats.unassigned ? 'warn' : ''}>{stats.unassigned}</strong></div>
        <div><span>Urgentno</span><strong className={stats.urgent ? 'danger' : ''}>{stats.urgent}</strong></div>
      </div>

      {loading && !data ? (
        <Loading text="Učitavam radne naloge…" />
      ) : !data ? (
        <ErrorState message="Radni nalozi nisu dostupni." onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Wrench size={24} />}
          title="Nema naloga za izabrane filtere"
          message="Promenite filtere ili kreirajte novi radni nalog."
          action={<Button size="sm" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>Novi nalog</Button>}
        />
      ) : (
        <Card padded={false} className="table-card">
          <div className="table-wrap">
            <table className="data-table order-table">
              <thead>
                <tr>
                  <th>Nalog</th>
                  <th>Klijent / lokacija</th>
                  <th>Tehničar</th>
                  <th>Termin</th>
                  <th>Status</th>
                  <th>Prioritet</th>
                  <th className="right">Vrednost</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((order) => (
                  <tr key={order.id} onClick={() => navigate(`/app/nalozi/${order.id}`)}>
                    <td>
                      <div className="order-cell">
                        <span className="order-number">{order.orderNumber}</span>
                        <strong>{order.title}</strong>
                        <small>{label(order.category)}</small>
                      </div>
                    </td>
                    <td>
                      <div className="order-cell">
                        <strong>{order.clientName}</strong>
                        <small><MapPin size={12} /> {order.locationName ?? 'Bez lokacije'}{order.locationCity ? ` · ${order.locationCity}` : ''}</small>
                      </div>
                    </td>
                    <td>
                      {order.technicianName ? (
                        <span className="tech-chip">
                          <i style={{ background: order.technicianColor ?? '#94a3b8' }} />
                          {order.technicianName}
                        </span>
                      ) : (
                        <span className="unassigned-chip"><AlertCircle size={13} /> Nedodeljen</span>
                      )}
                    </td>
                    <td>
                      <div className="order-cell">
                        <span>{order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano'}</span>
                        {order.scheduledStart && <small><CalendarClock size={12} /> {time(order.scheduledStart)}–{time(order.scheduledEnd)}</small>}
                      </div>
                    </td>
                    <td><Badge value={order.status} /></td>
                    <td><Badge value={order.priority} /></td>
                    <td className="right">
                      <strong className="money">{order.laborHours || order.partsTotal ? money(Number(order.laborHours ?? 0) * Number(order.laborRate ?? 0) + Number(order.partsTotal ?? 0)) : '—'}</strong>
                      {order.invoiceNumber && <small className="invoice-tag">{order.invoiceNumber}</small>}
                    </td>
                    <td className="arrow-cell"><ArrowUpRight size={16} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span>Prikazano {items.length} od {data.total} naloga</span>
            <span className="table-hint"><Filter size={13} /> Kliknite na nalog za detalje</span>
          </div>
        </Card>
      )}

      <WorkOrderForm
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(order) => navigate(`/app/nalozi/${order.id}`)}
      />
    </div>
  );
}
