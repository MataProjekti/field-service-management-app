import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  CloudUpload,
  Clock3,
  FileText,
  MapPin,
  Navigation,
  Package,
  Phone,
  Play,
  RefreshCw,
  ShieldCheck,
  Signature,
  Smartphone,
  UserRound,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { api, openPdf, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, Loading, Modal, Select, Textarea,
} from '../components/ui';
import { SignaturePad } from '../components/SignaturePad';
import { date, dateTime, label, money, num, time, today } from '../lib/format';

const QUEUE_KEY = 'ps247.field.queue';

interface QueueItem {
  id: string;
  kind: 'STATUS' | 'COMPLETE' | 'PHOTO' | 'PART';
  orderId: number;
  orderNumber: string;
  payload: any;
  createdAt: string;
}

function readQueue(): QueueItem[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function writeQueue(items: QueueItem[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    /* storage may be unavailable */
  }
}

async function shrinkImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Fotografija nije moguće pročitati.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Fotografija nije ispravna.'));
    img.src = dataUrl;
  });
  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  if (scale === 1 && dataUrl.length < 1_500_000) return dataUrl;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function FieldModePage() {
  const { user } = useAuth();
  const { success, error, info } = useToast();
  const isTechnician = user?.role === 'TECHNICIAN';
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [techId, setTechId] = useState<string>(isTechnician ? String(user?.technicianId ?? '') : '');
  const [orders, setOrders] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [completeOrder, setCompleteOrder] = useState<any>(null);
  const [photoOrder, setPhotoOrder] = useState<any>(null);
  const [partOrder, setPartOrder] = useState<any>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [queue, setQueue] = useState<QueueItem[]>(readQueue());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (isTechnician) return;
    api<{ items: any[] }>('/api/technicians')
      .then((data) => {
        const active = data.items.filter((tech) => tech.active);
        setTechnicians(active);
        if (!techId && active.length > 0) setTechId(String(active[0].id));
      })
      .catch(() => undefined);
  }, [isTechnician]);

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>(`/api/work-orders${qs({ technicianId: techId || undefined, limit: 100 })}`)
      .then((data) => setOrders(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [techId]);

  const selectedTech = technicians.find((tech) => String(tech.id) === techId);

  const groups = useMemo(() => {
    const items = orders ?? [];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const end = start + 86_400_000;
    const openStatuses = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD'];
    const todays = items.filter((order) => {
      if (!openStatuses.includes(order.status)) return false;
      if (!order.scheduledStart) return false;
      const at = new Date(order.scheduledStart).getTime();
      return at >= start && at < end;
    });
    const active = items.filter((order) => order.status === 'IN_PROGRESS' && !todays.includes(order));
    const upcoming = items.filter((order) => {
      if (!openStatuses.includes(order.status)) return false;
      if (todays.includes(order) || active.includes(order)) return false;
      return !order.scheduledStart || new Date(order.scheduledStart).getTime() >= end;
    });
    const late = items.filter((order) => {
      if (!openStatuses.includes(order.status) || !order.scheduledStart) return false;
      return new Date(order.scheduledStart).getTime() < start && !active.includes(order);
    });
    const done = items
      .filter((order) => order.status === 'COMPLETED' && order.completedAt)
      .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
      .slice(0, 5);
    return { todays, active, upcoming, late, done };
  }, [orders]);

  const setOrder = (updated: any) => {
    setOrders((current) => (current ?? []).map((order) => (order.id === updated.id ? { ...order, ...updated } : order)));
    setCompleteOrder(null);
    setPhotoOrder(null);
    setPartOrder(null);
    setExpanded(updated.id);
  };

  const startOrder = async (order: any) => {
    try {
      const updated = await api(`/api/work-orders/${order.id}`, { method: 'PATCH', body: { status: 'IN_PROGRESS' } });
      setOrder(updated);
      success(`${order.orderNumber} je započet. Srećan rad!`);
    } catch (err: any) {
      error(err.message);
    }
  };

  const openNavigation = (order: any) => {
    if (order.lat == null || order.lng == null) {
      info('Lokacija nema koordinate. Otvorite adresu u mapama ručno.');
      return;
    }
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${order.lat},${order.lng}`, '_blank', 'noopener');
  };

  const enqueue = (item: Omit<QueueItem, 'id' | 'createdAt'>) => {
    const next = [...readQueue(), { ...item, id: crypto.randomUUID(), createdAt: new Date().toISOString() }];
    writeQueue(next);
    setQueue(next);
    return next;
  };

  const syncQueue = async () => {
    const items = readQueue();
    if (items.length === 0) return;
    setSyncing(true);
    let remaining = [...items];
    let sent = 0;
    for (const item of items) {
      try {
        if (item.kind === 'STATUS') {
          await api(`/api/work-orders/${item.orderId}`, { method: 'PATCH', body: item.payload });
        } else if (item.kind === 'COMPLETE') {
          await api(`/api/work-orders/${item.orderId}/complete`, { method: 'POST', body: item.payload });
        } else if (item.kind === 'PHOTO') {
          await api(`/api/work-orders/${item.orderId}/photos`, { method: 'POST', body: item.payload });
        } else if (item.kind === 'PART') {
          await api(`/api/work-orders/${item.orderId}/parts`, { method: 'POST', body: item.payload });
        }
        remaining = remaining.filter((row) => row.id !== item.id);
        sent += 1;
        writeQueue(remaining);
        setQueue(remaining);
      } catch {
        break;
      }
    }
    setSyncing(false);
    if (sent > 0) {
      success(`${sent} ${sent === 1 ? 'akcija je sinhronizovana' : 'akcije su sinhronizovane'}.`);
      load();
    } else {
      error('Sinhronizacija nije uspela. Proverite vezu i pokušajte ponovo.');
    }
  };

  useEffect(() => {
    if (online && readQueue().length > 0) void syncQueue();
  }, [online]);

  const handlePhoto = async (order: any, kind: 'BEFORE' | 'AFTER', file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await shrinkImage(file);
      const payload = { kind, dataUrl, caption: kind === 'BEFORE' ? 'Stanje pre intervencije' : 'Stanje posle intervencije' };
      try {
        await api(`/api/work-orders/${order.id}/photos`, { method: 'POST', body: payload });
        success('Fotografija je sačuvana.');
        load();
      } catch (err: any) {
        if (!navigator.onLine || err?.name === 'TypeError') {
          enqueue({ kind: 'PHOTO', orderId: order.id, orderNumber: order.orderNumber, payload });
          info('Fotografija je sačuvana lokalno i biće poslata kada se veza vrati.');
        } else {
          throw err;
        }
      }
      setPhotoOrder(null);
    } catch (err: any) {
      error(err.message);
    }
  };

  if (loading && !orders) return <Loading text="Pripremam terenski režim…" />;

  const orderCount = groups.todays.length + groups.active.length + groups.late.length;
  const completedToday = (orders ?? []).filter(
    (order) => order.status === 'COMPLETED' && order.completedAt && new Date(order.completedAt).toDateString() === new Date().toDateString(),
  ).length;

  return (
    <div className="page field-page">
      <div className="field-hero">
        <div className="field-hero-main">
          <span className="field-hero-icon"><Smartphone size={24} /></span>
          <div>
            <span className="eyebrow">Terenski režim</span>
            <h1>Današnja ruta</h1>
            <p>Pokrenite intervenciju, dodajte fotografije, potpišite nalog i završite posao — i kada nema interneta.</p>
          </div>
        </div>
        <div className="field-hero-controls">
          {!isTechnician && (
            <Field label="Tehničar">
              <Select value={techId} onChange={(event) => setTechId(event.target.value)}>
                {technicians.length === 0 && <option value="">Nema aktivnih tehničara</option>}
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>{tech.fullName}</option>
                ))}
              </Select>
            </Field>
          )}
          {selectedTech && (
            <div className="field-tech-chip">
              <Avatar name={selectedTech.fullName} color={selectedTech.color} size={38} />
              <div>
                <strong>{selectedTech.fullName}</strong>
                <span>{selectedTech.branchName ?? 'Terenski tim'}</span>
              </div>
            </div>
          )}
          <span className={`field-connection ${online ? 'online' : 'offline'}`}>
            {online ? <Wifi size={14} /> : <WifiOff size={14} />}
            {online ? 'Online' : 'Offline režim'}
          </span>
        </div>
      </div>

      <div className="field-stats">
        <div><span>Danas</span><strong>{orderCount}</strong></div>
        <div><span>U toku</span><strong>{groups.active.length + groups.todays.filter((order) => order.status === 'IN_PROGRESS').length}</strong></div>
        <div><span>Završeno danas</span><strong>{completedToday}</strong></div>
        <div><span>Na čekanju</span><strong>{groups.late.length}</strong></div>
      </div>

      {queue.length > 0 && (
        <div className="offline-banner">
          <CloudOff size={19} />
          <div>
            <strong>{queue.length} {queue.length === 1 ? 'akcija čeka' : 'akcija čekaju'} sinhronizaciju</strong>
            <span>Sačuvano na uređaju. Poslaćemo automatski kada se veza vrati.</span>
          </div>
          <Button size="sm" variant="secondary" icon={<CloudUpload size={15} />} loading={syncing} onClick={syncQueue}>
            Sinhronizuj sada
          </Button>
        </div>
      )}

      {!techId ? (
        <EmptyState
          icon={<UserRound size={24} />}
          title="Izaberite tehničara"
          message="Odaberite člana tima da biste videli njegove današnje intervencije."
        />
      ) : (
        <div className="field-layout">
          <div className="field-main">
            {groups.active.length > 0 && (
              <FieldSection title="U toku" tone="active" count={groups.active.length}>
                {groups.active.map((order) => (
                  <FieldOrderCard
                    key={order.id}
                    order={order}
                    expanded={expanded === order.id}
                    onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
                    onStart={() => startOrder(order)}
                    onComplete={() => setCompleteOrder(order)}
                    onPhoto={() => setPhotoOrder(order)}
                    onPart={() => setPartOrder(order)}
                    onNavigate={() => openNavigation(order)}
                  />
                ))}
              </FieldSection>
            )}

            <FieldSection title="Danas" tone="today" count={groups.todays.length}>
              {groups.todays.length === 0 ? (
                <div className="inline-empty"><CheckCircle2 size={22} /><p>Nema zakazanih intervencija za danas.</p></div>
              ) : (
                groups.todays.map((order) => (
                  <FieldOrderCard
                    key={order.id}
                    order={order}
                    expanded={expanded === order.id}
                    onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
                    onStart={() => startOrder(order)}
                    onComplete={() => setCompleteOrder(order)}
                    onPhoto={() => setPhotoOrder(order)}
                    onPart={() => setPartOrder(order)}
                    onNavigate={() => openNavigation(order)}
                  />
                ))
              )}
            </FieldSection>

            {groups.late.length > 0 && (
              <FieldSection title="Prekoračeno" tone="late" count={groups.late.length}>
                {groups.late.map((order) => (
                  <FieldOrderCard
                    key={order.id}
                    order={order}
                    expanded={expanded === order.id}
                    onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
                    onStart={() => startOrder(order)}
                    onComplete={() => setCompleteOrder(order)}
                    onPhoto={() => setPhotoOrder(order)}
                    onPart={() => setPartOrder(order)}
                    onNavigate={() => openNavigation(order)}
                  />
                ))}
              </FieldSection>
            )}

            <FieldSection title="Predstojeće" tone="upcoming" count={groups.upcoming.length}>
              {groups.upcoming.length === 0 ? (
                <div className="inline-empty"><Clock3 size={22} /><p>Nema dodatnih otvorenih naloga.</p></div>
              ) : (
                groups.upcoming.slice(0, 12).map((order) => (
                  <FieldOrderCard
                    key={order.id}
                    order={order}
                    expanded={expanded === order.id}
                    onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
                    onStart={() => startOrder(order)}
                    onComplete={() => setCompleteOrder(order)}
                    onPhoto={() => setPhotoOrder(order)}
                    onPart={() => setPartOrder(order)}
                    onNavigate={() => openNavigation(order)}
                  />
                ))
              )}
            </FieldSection>
          </div>

          <aside className="field-side">
            <Card title="Brze akcije">
              <div className="field-quick">
                <Link to="/app/rute"><Navigation size={16} /> Otvori mapu ruta</Link>
                <Link to="/app/kalendar"><Clock3 size={16} /> Kalendar</Link>
                <Link to="/app/tehnicari"><Wrench size={16} /> Tehničari</Link>
              </div>
            </Card>

            <Card title="Pravila terenskog rada">
              <ul className="info-list">
                <li><CheckCircle2 size={15} /> Pre početka proverite adresu i kontakt osobu.</li>
                <li><Camera size={15} /> Fotografišite stanje pre i posle intervencije.</li>
                <li><Signature size={15} /> Zatražite potpis klijenta pre završetka.</li>
                <li><CloudOff size={15} /> Bez interneta, akcije se čuvaju lokalno.</li>
              </ul>
            </Card>

            <Card title="Završeno danas" padded={false}>
              {groups.done.length === 0 ? (
                <div className="inline-empty"><ClipboardCheck size={20} /><p>Još nema završenih naloga.</p></div>
              ) : (
                <div className="field-done-list">
                  {groups.done.map((order) => (
                    <Link key={order.id} to={`/app/nalozi/${order.id}`}>
                      <span className="dot" />
                      <div>
                        <strong>{order.orderNumber}</strong>
                        <span>{order.title}</span>
                      </div>
                      <small>{time(order.completedAt)}</small>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </aside>
        </div>
      )}

      <CompleteFieldModal
        order={completeOrder}
        onClose={() => setCompleteOrder(null)}
        onSaved={(updated: any) => {
          setOrder(updated);
          success('Intervencija je završena. Izveštaj je sačuvan.');
        }}
        onQueued={() => {
          setCompleteOrder(null);
          info('Nalog je sačuvan lokalno i biće završen kada se veza vrati.');
        }}
      />

      <PhotoModal
        order={photoOrder}
        onClose={() => setPhotoOrder(null)}
        onUpload={(kind: 'BEFORE' | 'AFTER', file: File) => handlePhoto(photoOrder, kind, file)}
      />

      <PartModal
        order={partOrder}
        onClose={() => setPartOrder(null)}
        onSaved={(updated: any) => {
          setOrder(updated);
          success('Deo je dodat na nalog.');
        }}
      />
    </div>
  );
}

function FieldSection({ title, tone, count, children }: { title: string; tone: string; count: number; children: any }) {
  return (
    <section className={`field-section field-section-${tone}`}>
      <div className="field-section-head">
        <h2>{title}</h2>
        <span>{count}</span>
      </div>
      <div className="field-section-body">{children}</div>
    </section>
  );
}

function FieldOrderCard({
  order, expanded, onToggle, onStart, onComplete, onPhoto, onPart, onNavigate,
}: {
  order: any;
  expanded: boolean;
  onToggle: () => void;
  onStart: () => void;
  onComplete: () => void;
  onPhoto: () => void;
  onPart: () => void;
  onNavigate: () => void;
}) {
  const canStart = ['ASSIGNED', 'SCHEDULED', 'ON_HOLD'].includes(order.status);
  const inProgress = order.status === 'IN_PROGRESS';
  const isNew = order.status === 'NEW';

  return (
    <article className={`field-order ${expanded ? 'expanded' : ''} status-${String(order.status).toLowerCase()}`}>
      <button type="button" className="field-order-head" onClick={onToggle}>
        <span className="field-order-time">{order.scheduledStart ? time(order.scheduledStart) : '—'}</span>
        <div className="field-order-title">
          <strong>{order.title}</strong>
          <span>{order.orderNumber} · {order.clientName}</span>
        </div>
        <Badge value={order.priority} />
        <Badge value={order.status} />
        <ChevronDown size={17} className="field-order-chevron" />
      </button>

      <div className="field-order-facts">
        <span><MapPin size={13} /> {order.locationName ?? 'Bez lokacije'}{order.locationCity ? `, ${order.locationCity}` : ''}</span>
        {order.equipmentName && <span><Package size={13} /> {order.equipmentName}</span>}
        {order.technicianName && <span><UserRound size={13} /> {order.technicianName}</span>}
      </div>

      {expanded && (
        <div className="field-order-body">
          {order.description && <p className="field-order-desc">{order.description}</p>}
          <div className="field-order-meta">
            <div><span>Kategorija</span><strong>{label(order.category)}</strong></div>
            <div><span>Zakazano</span><strong>{order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano'}</strong></div>
            <div><span>Kontakt</span><strong>{order.contactName ?? order.clientPhone ?? '—'}</strong></div>
            <div><span>Pristup</span><strong>{order.accessNotes || '—'}</strong></div>
          </div>

          {order.photoCount > 0 && (
            <div className="field-order-photos-note"><Camera size={14} /> {order.photoCount} fotografija na nalogu</div>
          )}

          <div className="field-order-actions">
            {isNew && (
              <Link to={`/app/nalozi/${order.id}`} className="btn btn-secondary btn-sm">
                <ArrowRight size={15} /> Dodeli tehničara
              </Link>
            )}
            {canStart && (
              <Button size="sm" icon={<Play size={15} />} onClick={onStart}>Počni intervenciju</Button>
            )}
            {(inProgress || order.status === 'ASSIGNED' || order.status === 'SCHEDULED') && (
              <Button size="sm" variant={inProgress ? 'primary' : 'secondary'} icon={<CheckCircle2 size={15} />} onClick={onComplete}>
                Završi
              </Button>
            )}
            {!isNew && (
              <>
                <Button size="sm" variant="secondary" icon={<Camera size={15} />} onClick={onPhoto}>Fotografija</Button>
                <Button size="sm" variant="secondary" icon={<Package size={15} />} onClick={onPart}>Deo</Button>
                <Button size="sm" variant="ghost" icon={<Navigation size={15} />} onClick={onNavigate}>Navigacija</Button>
                <a className="btn btn-ghost btn-sm" href={`tel:${order.clientPhone ?? ''}`}><Phone size={15} /> Pozovi</a>
                <Button size="sm" variant="ghost" icon={<FileText size={15} />} onClick={() => openPdf(`/api/work-orders/${order.id}/report.pdf`)}>Izveštaj</Button>
              </>
            )}
          </div>

          {['ASSIGNED', 'SCHEDULED'].includes(order.status) && (
            <p className="field-order-hint"><ShieldCheck size={14} /> Za završetak je potreban izveštaj i potpis klijenta.</p>
          )}
        </div>
      )}
    </article>
  );
}

function CompleteFieldModal({ order, onClose, onSaved, onQueued }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    laborHours: '1',
    reportNotes: '',
    resolutionSummary: '',
    signatureName: '',
    followUpNeeded: false,
  });
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(() => {
    if (order) {
      setForm({
        laborHours: String(order.laborHours && Number(order.laborHours) > 0 ? order.laborHours : 1),
        reportNotes: '',
        resolutionSummary: '',
        signatureName: '',
        followUpNeeded: false,
      });
      setSignature(null);
    }
  }, [order]);

  const submit = async () => {
    setBusy(true);
    const payload = {
      laborHours: Number(form.laborHours) || 0,
      reportNotes: form.reportNotes,
      resolutionSummary: form.resolutionSummary,
      signatureName: form.signatureName,
      signatureData: signature,
      followUpNeeded: form.followUpNeeded,
    };
    try {
      const updated = await api(`/api/work-orders/${order.id}/complete`, { method: 'POST', body: payload });
      onSaved(updated);
    } catch (err: any) {
      if (!navigator.onLine || err?.name === 'TypeError') {
        const current = readQueue();
        writeQueue([...current, {
          id: crypto.randomUUID(),
          kind: 'COMPLETE',
          orderId: order.id,
          orderNumber: order.orderNumber,
          payload,
          createdAt: new Date().toISOString(),
        }]);
        onQueued();
      } else {
        error(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title="Završi intervenciju"
      subtitle={order ? `${order.orderNumber} · ${order.title}` : undefined}
      width={720}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Otkaži</Button>
          <Button
            loading={busy}
            icon={<CheckCircle2 size={16} />}
            onClick={submit}
            disabled={form.reportNotes.trim().length < 10 || form.signatureName.trim().length < 2}
          >
            Završi i sačuvaj
          </Button>
        </>
      }
    >
      {order && (
        <div className="form-grid">
          <Field label="Radni sati" hint="Vreme provedeno na intervenciji." className="span-2">
            <Input type="number" min="0" step="0.25" value={form.laborHours} onChange={(event) => setForm({ ...form, laborHours: event.target.value })} />
          </Field>
          <Field label="Izveštaj sa intervencije" className="span-2" hint="Šta je urađeno, šta je pronađeno i preporuke.">
            <Textarea rows={4} value={form.reportNotes} onChange={(event) => setForm({ ...form, reportNotes: event.target.value })} placeholder="npr. Zamenjen filter i očišćen kondenzator. Proveren pritisak freona…" />
          </Field>
          <Field label="Rezime za klijenta" className="span-2">
            <Textarea rows={2} value={form.resolutionSummary} onChange={(event) => setForm({ ...form, resolutionSummary: event.target.value })} placeholder="Kratko objašnjenje vidljivo u klijentskom portalu." />
          </Field>
          <Field label="Ime potpisnika" className="span-2">
            <Input value={form.signatureName} onChange={(event) => setForm({ ...form, signatureName: event.target.value })} placeholder="Ime i prezime osobe koja potpisuje" />
          </Field>
          <div className="span-2">
            <span className="field-label">Digitalni potpis klijenta</span>
            <SignaturePad value={signature} onChange={setSignature} height={170} />
          </div>
          <label className="check span-2">
            <input type="checkbox" checked={form.followUpNeeded} onChange={(event) => setForm({ ...form, followUpNeeded: event.target.checked })} />
            <span><strong>Potreban follow-up</strong><small>Oprema se označava kao „potreban servis“ i otvara se preporuka za novi nalog.</small></span>
          </label>
          <div className="span-2 field-summary-line">
            <span>Naplata rada</span>
            <strong>{money(Number(form.laborHours) * Number(order.laborRate ?? order.techRate ?? 0))}</strong>
          </div>
        </div>
      )}
    </Modal>
  );
}

function PhotoModal({ order, onClose, onUpload }: any) {
  const beforeRef = useRef<HTMLInputElement>(null);
  const afterRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'BEFORE' | 'AFTER'>('BEFORE');

  useEffect(() => {
    if (order) setKind('BEFORE');
  }, [order]);

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title="Dodaj fotografiju"
      subtitle={order ? `${order.orderNumber} · ${order.title}` : undefined}
      width={560}
      footer={<Button variant="ghost" onClick={onClose}>Zatvori</Button>}
    >
      <div className="photo-modal">
        <div className="photo-kind">
          <button type="button" className={kind === 'BEFORE' ? 'active' : ''} onClick={() => setKind('BEFORE')}>Pre intervencije</button>
          <button type="button" className={kind === 'AFTER' ? 'active' : ''} onClick={() => setKind('AFTER')}>Posle intervencije</button>
        </div>
        <input
          ref={beforeRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload('BEFORE', file);
            event.target.value = '';
          }}
        />
        <input
          ref={afterRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload('AFTER', file);
            event.target.value = '';
          }}
        />
        <button type="button" className="photo-capture" onClick={() => (kind === 'BEFORE' ? beforeRef : afterRef).current?.click()}>
          <Camera size={32} />
          <strong>Otvori kameru</strong>
          <span>Fotografija se automatski kompresuje i šalje na nalog.</span>
        </button>
        <p className="muted small">Na računaru možete izabrati postojeću fotografiju iz galerije.</p>
      </div>
    </Modal>
  );
}

function PartModal({ order, onClose, onSaved }: any) {
  const { error } = useToast();
  const [parts, setParts] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ partId: '', quantity: '1' });

  useEffect(() => {
    if (!order) return;
    setForm({ partId: '', quantity: '1' });
    api<{ items: any[] }>('/api/parts')
      .then((data) => setParts(data.items.filter((part) => Number(part.stock) > 0)))
      .catch(() => setParts([]));
  }, [order]);

  const selected = parts.find((part) => String(part.id) === form.partId);
  const total = selected ? Number(selected.unitPrice ?? selected.unit_price) * (Number(form.quantity) || 0) : 0;

  const submit = async () => {
    setBusy(true);
    try {
      const updated = await api(`/api/work-orders/${order.id}/parts`, {
        method: 'POST',
        body: { partId: Number(form.partId), quantity: Number(form.quantity) || 1 },
      });
      onSaved(updated);
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title="Dodaj deo sa naloga"
      subtitle={order ? `${order.orderNumber} · ${order.title}` : undefined}
      width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={!form.partId}>Dodaj deo</Button></>}
    >
      {parts.length === 0 ? (
        <div className="inline-empty"><Package size={22} /><p>Nema delova na stanju. Proverite magacin.</p><Link to="/app/podesavanja?tab=delovi" className="btn btn-secondary btn-sm">Otvori magacin</Link></div>
      ) : (
        <div className="form-grid">
          <Field label="Deo iz magacina" className="span-2">
            <Select value={form.partId} onChange={(event) => setForm({ ...form, partId: event.target.value })}>
              <option value="">Izaberite deo</option>
              {parts.map((part) => (
                <option key={part.id} value={part.id}>{part.name} · {num(part.stock)} na stanju</option>
              ))}
            </Select>
          </Field>
          <Field label="Količina">
            <Input type="number" min="1" step="1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
          </Field>
          <div className="field-summary-line span-2">
            <span>Vrednost dela</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      )}
    </Modal>
  );
}
