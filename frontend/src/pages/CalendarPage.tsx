import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Plus,
  Route,
  UserRound,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Avatar, Badge, Button, Card, EmptyState, Loading, PageHeader } from '../components/ui';
import { WorkOrderForm } from '../components/WorkOrderForm';
import { addDays, date, label, time } from '../lib/format';

function mondayOf(input: Date) {
  const d = new Date(input);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + diff);
  return d;
}

const DAY_NAMES = ['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'];

export function CalendarPage() {
  const navigate = useNavigate();
  const { error } = useToast();
  const [anchor, setAnchor] = useState(() => new Date());
  const [orders, setOrders] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const weekStart = useMemo(() => mondayOf(anchor), [anchor]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart]);
  const from = days[0].toISOString();
  const to = new Date(days[6].getTime() + 86_399_000).toISOString();

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api<{ orders: any[] }>(`/api/work-orders/calendar${qs({ from, to })}`),
      api<{ items: any[] }>('/api/technicians'),
    ])
      .then(([calendar, techs]) => {
        setOrders(calendar.orders);
        setTechnicians(techs.items.filter((tech) => tech.active));
      })
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  }, [from, to]);

  const roster = useMemo(() => {
    const rows = technicians.map((tech) => ({ ...tech, isUnassigned: false }));
    const hasUnassigned = orders.some((order) => !order.technicianId);
    if (hasUnassigned) rows.push({ id: 0, fullName: 'Nedodeljeni', color: '#94a3b8', isUnassigned: true, openOrders: 0 });
    return rows;
  }, [technicians, orders]);

  const eventsFor = (day: Date, techId: number) => {
    const key = day.toISOString().slice(0, 10);
    return orders
      .filter((order) => {
        if (!order.scheduledStart) return false;
        const match = String(order.scheduledStart).slice(0, 10) === key;
        if (techId === 0) return !order.technicianId;
        return order.technicianId === techId;
      })
      .sort((a, b) => String(a.scheduledStart).localeCompare(String(b.scheduledStart)));
  };

  const dayOrders = useMemo(() => {
    if (!selectedDay) return [];
    return orders
      .filter((order) => order.scheduledStart && String(order.scheduledStart).slice(0, 10) === selectedDay)
      .sort((a, b) => String(a.scheduledStart).localeCompare(String(b.scheduledStart)));
  }, [orders, selectedDay]);

  const weekCount = orders.length;
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <div className="page calendar-page">
      <PageHeader
        eyebrow="Planiranje"
        title="Kalendar intervencija"
        description={`${weekCount} intervencija u nedelji ${date(days[0])} – ${date(days[6])}`}
        actions={
          <>
            <Button variant="secondary" icon={<Route size={16} />} onClick={() => navigate('/app/rute')}>Rute i mapa</Button>
            <Button icon={<Plus size={17} />} onClick={() => setCreateOpen(true)}>Zakaži intervenciju</Button>
          </>
        }
      />

      <Card padded={false} className="calendar-card">
        <div className="calendar-toolbar">
          <div className="calendar-nav">
            <button type="button" onClick={() => setAnchor(addDays(anchor, -7))} aria-label="Prethodna nedelja">
              <ChevronLeft size={18} />
            </button>
            <div>
              <strong>{date(days[0])} – {date(days[6])}</strong>
              <span>Nedelja {weekNumber(days[0])}</span>
            </div>
            <button type="button" onClick={() => setAnchor(addDays(anchor, 7))} aria-label="Sledeća nedelja">
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="calendar-actions">
            <Button size="sm" variant="secondary" onClick={() => { setAnchor(new Date()); setSelectedDay(todayKey); }}>Danas</Button>
            <div className="calendar-legend">
              {['URGENT', 'HIGH', 'NORMAL'].map((priority) => (
                <span key={priority}><i className={`priority-dot ${priority.toLowerCase()}`} /> {label(priority)}</span>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <Loading text="Popunjavam kalendar…" />
        ) : roster.length === 0 ? (
          <EmptyState title="Nema tehničara" message="Dodajte tehničare da biste planirali intervencije." />
        ) : (
          <div className="week-grid">
            <div className="week-grid-head">
              <div className="week-tech-col">Tehničar</div>
              {days.map((day) => {
                const key = day.toISOString().slice(0, 10);
                const isToday = key === todayKey;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`week-day-head ${isToday ? 'today' : ''}`}
                    onClick={() => setSelectedDay(key)}
                  >
                    <span>{DAY_NAMES[(day.getDay() + 6) % 7]}</span>
                    <strong>{day.getDate()}</strong>
                    <small>{day.toLocaleDateString('sr-RS', { month: 'short' })}</small>
                  </button>
                );
              })}
            </div>
            {roster.map((tech) => (
              <div className="week-row" key={tech.id}>
                <div className="week-tech-col">
                  <Avatar name={tech.fullName} color={tech.color} size={30} />
                  <div>
                    <strong>{tech.fullName}</strong>
                    <small>{tech.isUnassigned ? 'Čeka dodelu' : tech.available ? 'Dostupan' : 'Odsutan'}</small>
                  </div>
                </div>
                {days.map((day) => {
                  const events = eventsFor(day, tech.id);
                  const key = `${tech.id}-${day.toISOString().slice(0, 10)}`;
                  return (
                    <div className="week-cell" key={key}>
                      {events.map((event) => (
                        <button
                          type="button"
                          key={event.id}
                          className={`calendar-event priority-${event.priority?.toLowerCase()} status-${event.status?.toLowerCase()}`}
                          onClick={() => navigate(`/app/nalozi/${event.id}`)}
                          style={{ borderLeftColor: tech.color }}
                        >
                          <span className="event-time">{time(event.scheduledStart)}</span>
                          <strong>{event.title}</strong>
                          <small>{event.clientName}</small>
                          {event.locationCity && <small><MapPin size={10} /> {event.locationCity}</small>}
                        </button>
                      ))}
                      {events.length === 0 && <span className="week-empty">—</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="calendar-bottom">
        <Card
          title={selectedDay ? `Agenda · ${date(selectedDay)}` : 'Današnja agenda'}
          subtitle={selectedDay ? `${dayOrders.length} intervencija` : 'Izaberite dan u kalendaru'}
          padded={false}
        >
          {(selectedDay ? dayOrders : orders.filter((order) => order.scheduledStart && String(order.scheduledStart).slice(0, 10) === todayKey)).length === 0 ? (
            <div className="inline-empty">
              <CalendarDays size={22} />
              <p>Nema intervencija za izabrani dan.</p>
            </div>
          ) : (
            <div className="agenda-list">
              {(selectedDay ? dayOrders : orders.filter((order) => order.scheduledStart && String(order.scheduledStart).slice(0, 10) === todayKey)).map((order) => (
                <button type="button" key={order.id} onClick={() => navigate(`/app/nalozi/${order.id}`)} className="agenda-row">
                  <span className="agenda-time">{time(order.scheduledStart)}</span>
                  <span className="agenda-line" style={{ background: order.technicianColor ?? '#94a3b8' }} />
                  <div>
                    <strong>{order.title}</strong>
                    <span>{order.clientName} · {order.locationName ?? 'Bez lokacije'}</span>
                  </div>
                  <span className="agenda-tech">
                    <UserRound size={13} /> {order.technicianName ?? 'Nedodeljen'}
                  </span>
                  <Badge value={order.status} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card title="Opterećenje tima" subtitle="Broj intervencija u nedelji">
          <div className="load-list">
            {technicians.map((tech) => {
              const count = orders.filter((order) => order.technicianId === tech.id).length;
              const max = Math.max(1, ...technicians.map((t) => orders.filter((order) => order.technicianId === t.id).length));
              return (
                <div key={tech.id} className="load-row">
                  <Avatar name={tech.fullName} color={tech.color} size={28} />
                  <div className="load-row-body">
                    <span>{tech.fullName}</span>
                    <div className="progress"><span style={{ width: `${(count / max) * 100}%`, background: tech.color }} /></div>
                  </div>
                  <strong>{count}</strong>
                </div>
              );
            })}
            {orders.some((order) => !order.technicianId) && (
              <div className="load-row unassigned">
                <span className="load-unassigned"><Clock3 size={14} /></span>
                <div className="load-row-body">
                  <span>Nedodeljeni</span>
                  <div className="progress"><span style={{ width: '40%', background: '#94a3b8' }} /></div>
                </div>
                <strong>{orders.filter((order) => !order.technicianId).length}</strong>
              </div>
            )}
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

function weekNumber(value: Date) {
  const date = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}
