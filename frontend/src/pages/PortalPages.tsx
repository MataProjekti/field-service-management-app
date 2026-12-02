import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  PlusCircle,
  Receipt,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
} from 'lucide-react';
import { api, openPdf, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import {
  Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Kv, Loading, Modal, PageHeader, Progress, Select, Tabs, Textarea,
} from '../components/ui';
import { date, dateTime, label, money, num, relative, time } from '../lib/format';

export function PortalDashboardPage() {
  const { user } = useAuth();
  const { error } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api<any>('/api/portal/overview')
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) return <Loading text="Pripremam pregled vašeg servisa…" />;
  if (!data) return <ErrorState message="Portal trenutno nije dostupan." onRetry={load} />;

  const k = data.stats;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Dobro jutro' : hour < 17 ? 'Dobar dan' : 'Dobro veče';
  const attention = data.equipment.filter(
    (item: any) => item.status !== 'OPERATIONAL' || (item.warrantyDaysLeft != null && Number(item.warrantyDaysLeft) >= 0 && Number(item.warrantyDaysLeft) <= 60),
  );

  return (
    <div className="page portal-page">
      <section className="portal-hero">
        <div className="portal-hero-copy">
          <span className="eyebrow">{data.company?.name ?? 'PlanServis24/7'}</span>
          <h1>{greeting}, {user?.fullName?.split(' ')[0] ?? ''}.</h1>
          <p>Vaš servisni tim je tu 24/7. Prijavite kvar, pratite intervenciju i preuzmite izveštaje na jednom mestu.</p>
          <div className="portal-hero-actions">
            <Link to="/portal/zahtev" className="btn btn-primary"><PlusCircle size={16} /> Novi zahtev</Link>
            <Link to="/portal/intervencije" className="btn btn-secondary">Moje intervencije <ArrowRight size={15} /></Link>
          </div>
        </div>
        <div className="portal-hero-card">
          <span className="portal-hero-badge"><ShieldCheck size={14} /> Ugovor aktivan</span>
          <strong>{data.client?.name}</strong>
          <span>{data.client?.address}{data.client?.city ? `, ${data.client?.city}` : ''}</span>
          <div className="portal-hero-stats">
            <div><span>Otvoreno</span><strong>{k.openOrders}</strong></div>
            <div><span>Oprema</span><strong>{k.equipment}</strong></div>
            <div><span>Dug</span><strong>{money(k.outstanding)}</strong></div>
          </div>
          {data.company?.phone && (
            <a href={`tel:${data.company.phone}`} className="portal-hero-phone">
              <Phone size={15} /> {data.company.phone}
            </a>
          )}
        </div>
      </section>

      <div className="portal-kpis">
        <Card><span className="team-kpi-icon blue"><Wrench size={18} /></span><div><span>Aktivne intervencije</span><strong>{k.openOrders}</strong><small>{k.inProgress} u toku</small></div></Card>
        <Card><span className="team-kpi-icon teal"><CheckCircle2 size={18} /></span><div><span>Završene intervencije</span><strong>{k.completedOrders}</strong><small>celokupna istorija</small></div></Card>
        <Card><span className="team-kpi-icon amber"><ShieldCheck size={18} /></span><div><span>Garancija ističe</span><strong>{k.warrantySoon}</strong><small>u narednih 60 dana</small></div></Card>
        <Card><span className="team-kpi-icon rose"><CreditCard size={18} /></span><div><span>Za plaćanje</span><strong>{money(k.outstanding)}</strong><small>{data.invoices.filter((invoice: any) => ['SENT', 'OVERDUE'].includes(invoice.status)).length} otvorenih faktura</small></div></Card>
      </div>

      <div className="portal-grid">
        <div className="portal-main">
          <Card title="Predstojeće intervencije" subtitle="Zakazani dolasci i aktivni nalozi" actions={<Link to="/portal/intervencije" className="card-link">Sve intervencije <ArrowUpRight size={14} /></Link>} padded={false}>
            {data.upcoming.length === 0 ? (
              <div className="inline-empty"><CheckCircle2 size={22} /><p>Trenutno nema otvorenih intervencija.</p><Link to="/portal/zahtev" className="btn btn-secondary btn-sm">Prijavi kvar</Link></div>
            ) : (
              <div className="portal-upcoming">
                {data.upcoming.map((order: any) => (
                  <Link key={order.id} to={`/portal/intervencije/${order.id}`} className="portal-upcoming-row">
                    <span className={`portal-upcoming-date ${order.status === 'IN_PROGRESS' ? 'live' : ''}`}>
                      {order.scheduledStart ? date(order.scheduledStart) : '—'}
                      <small>{order.scheduledStart ? time(order.scheduledStart) : 'Nije zakazano'}</small>
                    </span>
                    <div className="portal-upcoming-info">
                      <strong>{order.title}</strong>
                      <span>{order.orderNumber} · {order.locationName ?? 'Lokacija nije uneta'}</span>
                      {order.technicianName && <small><UserRound size={12} /> {order.technicianName}</small>}
                    </div>
                    <Badge value={order.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title="Poslednje završene intervencije" subtitle="Izveštaji i fotografije su dostupni u detaljima" actions={<Link to="/portal/intervencije" className="card-link">Istorija <ArrowUpRight size={14} /></Link>} padded={false}>
            {data.recent.length === 0 ? (
              <div className="inline-empty"><Wrench size={22} /><p>Još nema završenih intervencija.</p></div>
            ) : (
              <div className="portal-history">
                {data.recent.map((order: any) => (
                  <Link key={order.id} to={`/portal/intervencije/${order.id}`} className="portal-history-row">
                    <span className="portal-history-icon"><CheckCircle2 size={17} /></span>
                    <div>
                      <strong>{order.title}</strong>
                      <span>{order.orderNumber} · {order.equipmentName ?? 'Bez opreme'} · {order.completedAt ? date(order.completedAt) : ''}</span>
                    </div>
                    {order.photoCount > 0 && <span className="meta-chip">{order.photoCount} fot.</span>}
                    {order.technicianName && <span className="muted small">{order.technicianName}</span>}
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title="Oprema pod garancijom" subtitle="Pratimo rokove umesto vas" padded={false}>
            {attention.length === 0 ? (
              <div className="inline-empty"><BadgeCheck size={22} /><p>Sva oprema je u funkciji i pod garancijom.</p></div>
            ) : (
              <div className="portal-equipment-list">
                {attention.slice(0, 5).map((item: any) => (
                  <Link key={item.id} to="/portal/oprema" className="portal-equipment-row">
                    <span className="equipment-dot" />
                    <div>
                      <strong>{item.name}</strong>
                      <span>{item.locationName ?? 'Bez lokacije'} · {item.brand} {item.model}</span>
                    </div>
                    {item.warrantyUntil && <span className="muted small">Garancija do {date(item.warrantyUntil)}</span>}
                    <Badge value={item.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <aside className="portal-side">
          <Card title="Ugovori o održavanju">
            {data.contracts.length === 0 ? (
              <p className="muted">Nema aktivnih ugovora.</p>
            ) : (
              <div className="portal-contract-list">
                {data.contracts.map((contract: any) => (
                  <div key={contract.id}>
                    <span className="portal-contract-icon"><ShieldCheck size={16} /></span>
                    <div>
                      <strong>{contract.name}</strong>
                      <span>{contract.equipmentName ?? 'Sva oprema'}</span>
                      <small>Sledeći servis: {date(contract.nextDueAt)}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Fakture" actions={<Link to="/portal/fakture" className="card-link">Sve <ArrowUpRight size={14} /></Link>}>
            {data.invoices.length === 0 ? (
              <p className="muted">Nema izdatih faktura.</p>
            ) : (
              <div className="portal-invoice-mini">
                {data.invoices.slice(0, 4).map((invoice: any) => (
                  <Link key={invoice.id} to="/portal/fakture">
                    <div>
                      <strong>{invoice.number}</strong>
                      <span>{date(invoice.issuedAt)}</span>
                    </div>
                    <strong>{money(invoice.total)}</strong>
                    <Badge value={invoice.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title="Trebate pomoć?">
            <div className="portal-support">
              <span className="portal-support-icon"><MessageSquare size={20} /></span>
              <strong>Servisna podrška 24/7</strong>
              <span>Za hitne slučajeve pozovite naš dispečerski centar.</span>
              {data.company?.phone && <a href={`tel:${data.company.phone}`} className="btn btn-secondary btn-sm"><Phone size={14} /> {data.company.phone}</a>}
              {data.company?.email && <a href={`mailto:${data.company.email}`} className="muted small">{data.company.email}</a>}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export function PortalRequestPage() {
  const { success, error } = useToast();
  const navigate = useNavigate();
  const [locations, setLocations] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ orderNumber: string; id: number } | null>(null);
  const [form, setForm] = useState({
    locationId: '',
    equipmentId: '',
    title: '',
    description: '',
    priority: 'NORMAL',
    preferredDate: '',
  });

  useEffect(() => {
    Promise.all([api<{ items: any[] }>('/api/portal/locations'), api<{ items: any[] }>('/api/portal/equipment')])
      .then(([locationData, equipmentData]) => {
        setLocations(locationData.items);
        setEquipment(equipmentData.items);
        if (locationData.items[0]) setForm((current) => ({ ...current, locationId: String(locationData.items[0].id) }));
      })
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filteredEquipment = useMemo(() => {
    if (!form.locationId) return equipment;
    return equipment.filter((item) => !item.locationId || String(item.locationId) === form.locationId);
  }, [equipment, form.locationId]);

  const submit = async () => {
    setBusy(true);
    try {
      const result = await api<{ id: number; orderNumber: string }>('/api/portal/requests', {
        method: 'POST',
        body: {
          locationId: Number(form.locationId),
          equipmentId: form.equipmentId ? Number(form.equipmentId) : null,
          title: form.title,
          description: form.description,
          priority: form.priority,
          preferredDate: form.preferredDate || null,
        },
      });
      setCreated(result);
      success('Zahtev je poslat servisnom timu.');
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Pripremam formu za zahtev…" />;

  if (created) {
    return (
      <div className="page portal-page">
        <Card className="request-success">
          <span className="request-success-icon"><CheckCircle2 size={34} /></span>
          <h1>Zahtev je primljen</h1>
          <p>Vaš zahtev <strong>{created.orderNumber}</strong> je prosleđen dispečeru. Kontaktiraćemo vas radi potvrde termina.</p>
          <div className="request-success-actions">
            <Button onClick={() => navigate(`/portal/intervencije/${created.id}`)}>Pogledaj zahtev</Button>
            <Button variant="secondary" onClick={() => {
              setCreated(null);
              setForm({ ...form, title: '', description: '', equipmentId: '', priority: 'NORMAL', preferredDate: '' });
            }}>Novi zahtev</Button>
          </div>
          <Link to="/portal" className="card-link">Nazad na pregled</Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="page portal-page">
      <PageHeader
        eyebrow="Servisni zahtev"
        title="Prijavite kvar ili zakažite intervenciju"
        description="Opišite problem i izaberite lokaciju. Dispečer će potvrditi termin i dodeliti tehničara."
      />

      <div className="portal-request-layout">
        <Card title="Detalji zahteva">
          <div className="form-grid">
            <Field label="Lokacija" className="span-2">
              <Select value={form.locationId} onChange={(event) => setForm({ ...form, locationId: event.target.value, equipmentId: '' })}>
                {locations.length === 0 && <option value="">Nema unetih lokacija</option>}
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>{location.name} — {location.address}{location.city ? `, ${location.city}` : ''}</option>
                ))}
              </Select>
            </Field>
            <Field label="Oprema (opciono)" className="span-2" hint="Ako znate koji uređaj je u pitanju, izaberite ga iz evidencije.">
              <Select value={form.equipmentId} onChange={(event) => setForm({ ...form, equipmentId: event.target.value })}>
                <option value="">Nije vezano za konkretnu opremu</option>
                {filteredEquipment.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {item.brand} {item.model}</option>
                ))}
              </Select>
            </Field>
            <Field label="Naslov zahteva" className="span-2">
              <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="npr. Klima ne hladi u kancelariji 204" />
            </Field>
            <Field label="Opis problema" className="span-2" hint="Što više detalja — to je brža i tačnija intervencija.">
              <Textarea rows={5} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Kada je problem počeo, da li se ponavlja, da li ima neobičnih zvukova ili prikaza greške…" />
            </Field>
            <Field label="Prioritet">
              <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
                <option value="LOW">Nizak — može da čeka</option>
                <option value="NORMAL">Normalan</option>
                <option value="HIGH">Visok — ometa rad</option>
                <option value="URGENT">Urgentno — bezbednosni rizik</option>
              </Select>
            </Field>
            <Field label="Željeni datum (opciono)">
              <Input type="date" value={form.preferredDate} onChange={(event) => setForm({ ...form, preferredDate: event.target.value })} />
            </Field>
          </div>
          <div className="form-actions">
            <Button loading={busy} onClick={submit} disabled={!form.locationId || form.title.trim().length < 5 || form.description.trim().length < 10}>
              Pošalji zahtev
            </Button>
            <span className="muted small">Odgovor obično stiže u roku od 2 radna sata.</span>
          </div>
        </Card>

        <aside className="portal-request-side">
          <Card title="Šta se dešava dalje?">
            <ol className="request-steps">
              <li><span>1</span><div><strong>Potvrda zahteva</strong><small>Dispečer proverava prioritet i dostupnost tima.</small></div></li>
              <li><span>2</span><div><strong>Zakazivanje</strong><small>Dobijate termin i ime tehničara.</small></div></li>
              <li><span>3</span><div><strong>Intervencija</strong><small>Tehničar dolazi, rešava kvar i beleži izveštaj.</small></div></li>
              <li><span>4</span><div><strong>Izveštaj i faktura</strong><small>Fotografije, potpis i dokumentacija u portalu.</small></div></li>
            </ol>
          </Card>

          <Card title="Hitno?">
            <div className="portal-support">
              <span className="portal-support-icon urgent"><AlertTriangle size={20} /></span>
              <strong>Bezbednosni rizik ili havarija</strong>
              <span>Pozovite dispečerski centar i naznačite da je hitno.</span>
              <a href="tel:+381112400247" className="btn btn-secondary btn-sm"><Phone size={14} /> +381 11 2400 247</a>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

const ORDER_TABS = [
  { id: 'all', label: 'Sve' },
  { id: 'open', label: 'Otvorene' },
  { id: 'completed', label: 'Završene' },
];

export function PortalOrdersPage() {
  const { error } = useToast();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const tab = params.get('tab') ?? 'all';
  const search = params.get('q') ?? '';

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>('/api/portal/orders')
      .then((data) => setItems(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || (key === 'tab' && value === 'all')) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    let rows = items ?? [];
    if (tab === 'open') rows = rows.filter((order) => !['COMPLETED', 'CANCELLED'].includes(order.status));
    if (tab === 'completed') rows = rows.filter((order) => order.status === 'COMPLETED');
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      rows = rows.filter((order) =>
        `${order.title} ${order.orderNumber} ${order.equipmentName ?? ''} ${order.locationName ?? ''}`.toLowerCase().includes(term),
      );
    }
    return rows;
  }, [items, tab, search]);

  if (loading && !items) return <Loading text="Učitavam intervencije…" />;
  if (!items) return <ErrorState message="Intervencije nisu dostupne." onRetry={load} />;

  return (
    <div className="page portal-page">
      <PageHeader
        eyebrow="Istorija servisa"
        title="Moje intervencije"
        description={`${items.length} intervencija · ${items.filter((order) => !['COMPLETED', 'CANCELLED'].includes(order.status)).length} otvorenih`}
        actions={<Link to="/portal/zahtev" className="btn btn-primary"><PlusCircle size={16} /> Novi zahtev</Link>}
      />

      <Card padded={false} className="filter-card">
        <Tabs tabs={ORDER_TABS} active={tab} onChange={(id) => update('tab', id)} />
        <div className="filter-row">
          <div className="search-field">
            <Input value={search} onChange={(event) => update('q', event.target.value)} placeholder="Pretražite po nazivu, broju ili opremi…" />
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={<Wrench size={24} />} title="Nema intervencija" message="Kada pošaljete zahtev, intervencija će se pojaviti ovde." />
      ) : (
        <div className="portal-orders">
          {filtered.map((order) => (
            <Link key={order.id} to={`/portal/intervencije/${order.id}`} className="portal-order-card">
              <div className="portal-order-head">
                <span className="order-number">{order.orderNumber}</span>
                <Badge value={order.priority} />
                <Badge value={order.status} />
              </div>
              <h3>{order.title}</h3>
              <div className="portal-order-facts">
                <span><CalendarClock size={13} /> {order.scheduledStart ? dateTime(order.scheduledStart) : order.createdAt ? dateTime(order.createdAt) : '—'}</span>
                <span><MapPin size={13} /> {order.locationName ?? 'Bez lokacije'}</span>
                {order.equipmentName && <span><Package size={13} /> {order.equipmentName}</span>}
                {order.technicianName && <span><UserRound size={13} /> {order.technicianName}</span>}
              </div>
              <div className="portal-order-foot">
                <span>{order.photoCount > 0 ? `${order.photoCount} fotografija` : 'Bez fotografija'}</span>
                {order.invoiceNumber && <span className="meta-chip"><Receipt size={12} /> {order.invoiceNumber}</span>}
                <span className="card-link">Detalji <ArrowRight size={14} /></span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function PortalOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { error } = useToast();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api<any>(`/api/portal/orders/${id}`)
      .then(setOrder)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading && !order) return <Loading text="Učitavam intervenciju…" />;
  if (!order) {
    return <EmptyState title="Intervencija nije pronađena" action={<Button onClick={() => navigate('/portal/intervencije')}>Nazad na intervencije</Button>} />;
  }

  const steps = [
    { label: 'Zahtev primljen', at: order.createdAt, done: true },
    { label: 'Termin zakazan', at: order.scheduledStart, done: Boolean(order.scheduledStart) },
    { label: 'Intervencija u toku', at: order.startedAt, done: Boolean(order.startedAt) },
    { label: 'Završeno', at: order.completedAt, done: order.status === 'COMPLETED' },
  ];

  return (
    <div className="page portal-page">
      <div className="detail-topbar">
        <button type="button" className="back-link" onClick={() => navigate('/portal/intervencije')}>
          <ArrowLeft size={16} /> Intervencije
        </button>
        {order.invoiceId && (
          <Button variant="secondary" icon={<Download size={16} />} onClick={() => openPdf(`/api/invoices/${order.invoiceId}/pdf`)}>
            Preuzmi fakturu
          </Button>
        )}
      </div>

      <header className="portal-order-header">
        <div>
          <div className="order-detail-meta">
            <span className="order-number">{order.orderNumber}</span>
            <Badge value={order.status} />
            <Badge value={order.priority} />
          </div>
          <h1>{order.title}</h1>
          <p>{order.description || 'Bez dodatnog opisa.'}</p>
        </div>
        <div className="portal-order-header-side">
          {order.technicianName ? (
            <div className="portal-tech">
              <Avatar name={order.technicianName} size={42} />
              <div>
                <span>Vaš tehničar</span>
                <strong>{order.technicianName}</strong>
                {order.technicianPhone && <a href={`tel:${order.technicianPhone}`}><Phone size={12} /> {order.technicianPhone}</a>}
              </div>
            </div>
          ) : (
            <div className="portal-tech empty">
              <span className="portal-tech-icon"><Clock3 size={18} /></span>
              <div>
                <span>Tehničar</span>
                <strong>Biva dodeljen</strong>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="portal-order-layout">
        <div className="portal-order-main">
          <Card title="Tok intervencije">
            <ol className="portal-timeline">
              {steps.map((step) => (
                <li key={step.label} className={step.done ? 'done' : ''}>
                  <span className="portal-timeline-dot">{step.done ? <CheckCircle2 size={14} /> : null}</span>
                  <div>
                    <strong>{step.label}</strong>
                    <small>{step.at ? dateTime(step.at) : 'Čeka se'}</small>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          {order.reportNotes && (
            <Card title="Izveštaj servisera">
              <p className="prose">{order.reportNotes}</p>
              {order.resolutionSummary && <div className="note-box"><strong>Rezime:</strong> {order.resolutionSummary}</div>}
              <div className="report-footer">
                {order.signatureName && <span><ShieldCheck size={14} /> Potpisao: <strong>{order.signatureName}</strong></span>}
                {order.followUpNeeded && <Badge value="HIGH">Potreban follow-up</Badge>}
                <span className="muted small">{order.laborHours ? `${num(order.laborHours, 2)} h rada` : ''}</span>
              </div>
            </Card>
          )}

          {order.parts?.length > 0 && (
            <Card title="Ugrađeni delovi" padded={false}>
              <table className="data-table compact">
                <thead><tr><th>Deo</th><th className="right">Količina</th></tr></thead>
                <tbody>
                  {order.parts.map((part: any, index: number) => (
                    <tr key={index}><td>{part.name}</td><td className="right">{num(part.quantity)}</td></tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          <Card title="Fotografije sa intervencije" subtitle="Pre i posle izvršenog servisa" padded={false}>
            {order.photos.length === 0 ? (
              <div className="inline-empty"><Package size={22} /><p>Nema priloženih fotografija.</p></div>
            ) : (
              <div className="portal-photos">
                {order.photos.map((photo: any) => (
                  <a key={photo.id} href={photo.filePath} target="_blank" rel="noreferrer" className="portal-photo">
                    <img src={photo.filePath} alt={photo.caption || label(photo.kind)} loading="lazy" />
                    <span>{label(photo.kind)}{photo.caption ? ` · ${photo.caption}` : ''}</span>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>

        <aside className="portal-order-side">
          <Card title="Termin i lokacija">
            <Kv
              items={[
                { label: 'Zakazano', value: order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano' },
                { label: 'Završeno', value: order.completedAt ? dateTime(order.completedAt) : '—' },
                { label: 'Lokacija', value: order.locationName ?? '—' },
                { label: 'Adresa', value: order.locationAddress ? `${order.locationAddress}${order.locationCity ? `, ${order.locationCity}` : ''}` : '—' },
                { label: 'Kontakt', value: order.contactName ?? '—' },
              ]}
            />
          </Card>

          <Card title="Oprema">
            {order.equipmentName ? (
              <Kv
                items={[
                  { label: 'Uređaj', value: order.equipmentName },
                  { label: 'Brend / model', value: `${order.equipmentBrand ?? ''} ${order.equipmentModel ?? ''}`.trim() || '—' },
                  { label: 'Serijski broj', value: order.equipmentSerial || '—' },
                  { label: 'Garancija', value: order.equipmentWarranty ? date(order.equipmentWarranty) : '—' },
                ]}
              />
            ) : (
              <p className="muted">Intervencija nije vezana za konkretnu opremu.</p>
            )}
          </Card>

          <Card title="Faktura">
            {order.invoiceId ? (
              <div className="portal-invoice-box">
                <div>
                  <span>Broj fakture</span>
                  <strong className="mono">{order.invoiceNumber}</strong>
                </div>
                <div>
                  <span>Ukupno</span>
                  <strong>{money(order.invoiceTotal)}</strong>
                </div>
                <Badge value={order.invoiceStatus} />
                <Button size="sm" variant="secondary" className="btn-block" icon={<Download size={15} />} onClick={() => openPdf(`/api/invoices/${order.invoiceId}/pdf`)}>
                  Preuzmi PDF
                </Button>
              </div>
            ) : (
              <p className="muted">Faktura još nije izdata.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

export function PortalEquipmentPage() {
  const { error } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>('/api/portal/equipment')
      .then((data) => setItems(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !items) return <Loading text="Učitavam opremu…" />;
  if (!items) return <ErrorState message="Oprema nije dostupna." onRetry={load} />;

  const operational = items.filter((item) => item.status === 'OPERATIONAL').length;
  const attention = items.filter((item) => item.status !== 'OPERATIONAL').length;
  const underWarranty = items.filter((item) => item.warrantyDaysLeft != null && Number(item.warrantyDaysLeft) > 0).length;

  return (
    <div className="page portal-page">
      <PageHeader
        eyebrow="Evidencija"
        title="Moja oprema"
        description="Garancije, servisna istorija i status svakog uređaja."
        actions={<Link to="/portal/zahtev" className="btn btn-primary"><PlusCircle size={16} /> Prijavi kvar</Link>}
      />

      <div className="portal-kpis">
        <Card><span className="team-kpi-icon teal"><Package size={18} /></span><div><span>Ukupno uređaja</span><strong>{items.length}</strong></div></Card>
        <Card><span className="team-kpi-icon green"><CheckCircle2 size={18} /></span><div><span>U funkciji</span><strong>{operational}</strong></div></Card>
        <Card><span className="team-kpi-icon amber"><Wrench size={18} /></span><div><span>Potreban servis</span><strong>{attention}</strong></div></Card>
        <Card><span className="team-kpi-icon blue"><ShieldCheck size={18} /></span><div><span>Pod garancijom</span><strong>{underWarranty}</strong></div></Card>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={<Package size={24} />} title="Nema evidentirane opreme" message="Kontaktirajte servisni tim da unese vašu opremu u evidenciju." />
      ) : (
        <div className="portal-equipment-grid">
          {items.map((item) => {
            const days = item.warrantyDaysLeft != null ? Number(item.warrantyDaysLeft) : null;
            return (
              <article key={item.id} className={`portal-equipment-card status-${String(item.status).toLowerCase()}`}>
                <div className="portal-equipment-top">
                  <span className="equipment-icon"><Package size={19} /></span>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.brand} {item.model}</span>
                  </div>
                  <Badge value={item.status} />
                </div>
                <div className="portal-equipment-location"><MapPin size={13} /> {item.locationName ?? 'Bez lokacije'}</div>
                <div className="portal-equipment-facts">
                  <div><span>Serijski broj</span><strong className="mono">{item.serialNumber || '—'}</strong></div>
                  <div><span>Servisa</span><strong>{item.serviceCount ?? 0}</strong></div>
                  <div><span>Zadnji servis</span><strong>{item.lastServiceAt ? date(item.lastServiceAt) : '—'}</strong></div>
                </div>
                <div className={`warranty-bar ${days == null ? 'warranty-none' : days < 0 ? 'warranty-expired' : days <= 60 ? 'warranty-soon' : 'warranty-active'}`}>
                  <ShieldCheck size={14} />
                  <span>
                    {item.warrantyUntil
                      ? days != null && days < 0
                        ? `Garancija istekla ${date(item.warrantyUntil)}`
                        : `Garancija do ${date(item.warrantyUntil)}`
                      : 'Garancija nije evidentirana'}
                  </span>
                </div>
                <div className="portal-equipment-foot">
                  <button type="button" className="card-link" onClick={() => setDetail(item)}>Detalji <ArrowUpRight size={14} /></button>
                  <Link to={`/portal/zahtev?equipment=${item.id}`} className="card-link">Prijavi kvar</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name ?? 'Oprema'}
        subtitle={detail ? `${detail.brand ?? ''} ${detail.model ?? ''}`.trim() : undefined}
        width={620}
        footer={<Button onClick={() => setDetail(null)}>Zatvori</Button>}
      >
        {detail && (
          <div className="portal-equipment-detail">
            <Kv
              items={[
                { label: 'Kategorija', value: label(detail.category) },
                { label: 'Lokacija', value: detail.locationName ?? '—' },
                { label: 'Serijski broj', value: detail.serialNumber || '—' },
                { label: 'Datum ugradnje', value: detail.installDate ? date(detail.installDate) : '—' },
                { label: 'Garancija do', value: detail.warrantyUntil ? date(detail.warrantyUntil) : '—' },
                { label: 'Zadnji servis', value: detail.lastServiceAt ? dateTime(detail.lastServiceAt) : '—' },
                { label: 'Ukupno servisa', value: String(detail.serviceCount ?? 0) },
                { label: 'Status', value: <Badge value={detail.status} /> },
              ]}
            />
            {detail.notes && <div className="note-box">{detail.notes}</div>}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function PortalInvoicesPage() {
  const { error, success } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>('/api/portal/invoices')
      .then((data) => setItems(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openInvoice = async (invoice: any) => {
    setDetailLoading(true);
    try {
      const full = await api<any>(`/api/invoices/${invoice.id}`);
      setDetail(full);
    } catch (err: any) {
      error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading && !items) return <Loading text="Učitavam fakture…" />;
  if (!items) return <ErrorState message="Fakture nisu dostupne." onRetry={load} />;

  const outstanding = items.filter((invoice) => ['SENT', 'OVERDUE'].includes(invoice.status)).reduce((sum, invoice) => sum + Number(invoice.total), 0);
  const paid = items.filter((invoice) => invoice.status === 'PAID').reduce((sum, invoice) => sum + Number(invoice.total), 0);
  const overdue = items.filter((invoice) => invoice.status === 'OVERDUE' || invoice.isOverdue);

  return (
    <div className="page portal-page">
      <PageHeader eyebrow="Dokumentacija" title="Fakture" description={`${items.length} faktura · ${money(outstanding)} za plaćanje`} />

      <div className="portal-kpis">
        <Card><span className="team-kpi-icon teal"><Banknote size={18} /></span><div><span>Ukupno plaćeno</span><strong>{money(paid)}</strong></div></Card>
        <Card><span className="team-kpi-icon blue"><CreditCard size={18} /></span><div><span>Za plaćanje</span><strong>{money(outstanding)}</strong></div></Card>
        <Card><span className="team-kpi-icon rose"><AlertTriangle size={18} /></span><div><span>Dospele</span><strong>{overdue.length}</strong></div></Card>
      </div>

      {overdue.length > 0 && (
        <div className="portal-overdue-note">
          <AlertTriangle size={18} />
          <div>
            <strong>{overdue.length} {overdue.length === 1 ? 'faktura je dospela' : 'fakture su dospele'}</strong>
            <span>Molimo vas da izvršite uplatu ili nas kontaktirate radi dogovora.</span>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState icon={<Receipt size={24} />} title="Nema faktura" message="Fakture se izdaju nakon završene intervencije." />
      ) : (
        <Card padded={false}>
          <div className="table-wrap">
            <table className="data-table portal-invoice-table">
              <thead><tr><th>Broj</th><th>Nalog</th><th>Datum</th><th>Dospeva</th><th>Status</th><th className="right">Ukupno</th><th /></tr></thead>
              <tbody>
                {items.map((invoice) => (
                  <tr key={invoice.id}>
                    <td><strong className="mono">{invoice.number}</strong></td>
                    <td>{invoice.orderNumber ?? '—'}</td>
                    <td>{date(invoice.issuedAt)}</td>
                    <td className={invoice.status !== 'PAID' && (invoice.isOverdue || new Date(invoice.dueAt).getTime() < Date.now()) ? 'danger-text' : ''}>
                      {date(invoice.dueAt)}
                    </td>
                    <td><Badge value={invoice.status} /></td>
                    <td className="right"><strong>{money(invoice.total)}</strong></td>
                    <td className="row-actions">
                      <button type="button" title="Detalji" onClick={() => openInvoice(invoice)}><FileText size={15} /></button>
                      <button type="button" title="PDF" onClick={() => openPdf(`/api/invoices/${invoice.id}/pdf`)}><Download size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Faktura ${detail.number}` : 'Faktura'}
        subtitle={detail ? `Izdato ${date(detail.issuedAt)}` : undefined}
        width={720}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetail(null)}>Zatvori</Button>
            {detail && <Button icon={<Download size={15} />} onClick={() => openPdf(`/api/invoices/${detail.id}/pdf`)}>Preuzmi PDF</Button>}
          </>
        }
      >
        {detailLoading && !detail ? (
          <Loading text="Učitavam fakturu…" />
        ) : detail ? (
          <div className="portal-invoice-detail">
            <div className="portal-invoice-detail-head">
              <div>
                <span>Kupac</span>
                <strong>{detail.clientName}</strong>
                <span>{detail.clientAddress}{detail.clientCity ? `, ${detail.clientCity}` : ''}</span>
                {detail.clientTaxId && <span>PIB {detail.clientTaxId}</span>}
              </div>
              <div>
                <span>Ukupno</span>
                <strong className="big">{money(detail.total)}</strong>
                <Badge value={detail.status} />
              </div>
            </div>
            <table className="data-table compact">
              <thead><tr><th>Opis</th><th className="right">Kol.</th><th className="right">Cena</th><th className="right">Ukupno</th></tr></thead>
              <tbody>
                {detail.items?.map((item: any) => (
                  <tr key={item.id}>
                    <td>{item.description}</td>
                    <td className="right">{num(item.quantity, 2)}</td>
                    <td className="right">{money(item.unitPrice)}</td>
                    <td className="right"><strong>{money(Number(item.quantity) * Number(item.unitPrice))}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="portal-invoice-totals">
              <div><span>Osnovica</span><strong>{money(detail.subtotal)}</strong></div>
              <div><span>PDV</span><strong>{money(detail.taxTotal)}</strong></div>
              <div><span>Ukupno</span><strong>{money(detail.total)}</strong></div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export function PortalProfilePage() {
  const { user, company, refresh } = useAuth();
  const { success, error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fullName: user?.fullName ?? '', phone: user?.phone ?? '' });

  useEffect(() => {
    setForm({ fullName: user?.fullName ?? '', phone: user?.phone ?? '' });
  }, [user]);

  const submit = async () => {
    setBusy(true);
    try {
      await api('/api/portal/profile', { method: 'PATCH', body: form });
      await refresh();
      success('Profil je ažuriran.');
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page portal-page">
      <PageHeader eyebrow="Nalog" title="Moj profil" description="Kontakt podaci i podešavanja klijentskog portala." />

      <div className="portal-profile-layout">
        <Card className="portal-profile-card">
          <div className="portal-profile-head">
            <Avatar name={user?.fullName} color={user?.avatarColor} size={64} />
            <div>
              <h2>{user?.fullName}</h2>
              <span>{user?.email}</span>
              <Badge value="CLIENT">Klijentski nalog</Badge>
            </div>
          </div>
          <div className="form-grid">
            <Field label="Ime i prezime" className="span-2">
              <Input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
            </Field>
            <Field label="Email" className="span-2" hint="Email se menja kroz podršku, radi bezbednosti naloga.">
              <Input value={user?.email ?? ''} disabled />
            </Field>
            <Field label="Telefon" className="span-2">
              <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="+381 6x xxx xxxx" />
            </Field>
          </div>
          <div className="form-actions">
            <Button loading={busy} onClick={submit} disabled={form.fullName.trim().length < 2}>Sačuvaj profil</Button>
          </div>
        </Card>

        <aside className="portal-profile-side">
          <Card title="Vaša firma">
            <Kv
              items={[
                { label: 'Klijent', value: user?.clientName ?? '—' },
                { label: 'Serviser', value: company?.name ?? '—' },
                { label: 'Telefon servisa', value: company?.phone ?? '—' },
                { label: 'Email servisa', value: company?.email ?? '—' },
              ]}
            />
          </Card>

          <Card title="Bezbednost naloga">
            <ul className="info-list">
              <li><ShieldCheck size={15} /> Podaci su vidljivi samo vašoj firmi i servisnom timu.</li>
              <li><Mail size={15} /> Promena email adrese ide kroz korisničku podršku.</li>
              <li><Phone size={15} /> Ažurirajte telefon da bi tehničar mogao da vas kontaktira.</li>
            </ul>
          </Card>

          <Card title="Podrška">
            <div className="portal-support">
              <span className="portal-support-icon"><Sparkles size={19} /></span>
              <strong>Tu smo 24/7</strong>
              <span>Za sva pitanja o intervencijama, fakturama ili opremi.</span>
              <a href={`tel:${company?.phone ?? ''}`} className="btn btn-secondary btn-sm"><Phone size={14} /> Pozovi podršku</a>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
