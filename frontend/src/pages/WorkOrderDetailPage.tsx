import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CloudOff,
  FileText,
  Image as ImageIcon,
  MapPin,
  Package,
  PenLine,
  Phone,
  Play,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  UserRound,
  Wand2,
  Wrench,
} from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { useToast } from '../lib/toast';
import { useAuth } from '../lib/auth';
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, Kv, Loading, Modal, Select, Tabs, Textarea,
} from '../components/ui';
import { SignaturePad } from '../components/SignaturePad';
import { date, dateTime, label, money, money2, num, relative, time, toLocalInput } from '../lib/format';

function fileToDataUrl(file: File, maxSize = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('Slika nije podržana.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      image.onerror = () => reject(new Error('Slika nije podržana.'));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Fajl nije moguće pročitati.'));
    reader.readAsDataURL(file);
  });
}

export function WorkOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { success, error } = useToast();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [partOpen, setPartOpen] = useState(false);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!id) return;
    api<any>(`/api/work-orders/${id}`)
      .then(setOrder)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    load();
    api<{ suggestions: any[] }>(`/api/work-orders/${id}/assignment-suggestions`)
      .then((data) => setSuggestions(data.suggestions))
      .catch(() => undefined);
    api<{ items: any[] }>('/api/technicians')
      .then((data) => setTechnicians(data.items.filter((tech) => tech.active)))
      .catch(() => undefined);
    api<{ items: any[] }>('/api/parts')
      .then((data) => setInventory(data.items))
      .catch(() => undefined);
  }, [id]);

  if (loading && !order) return <Loading text="Učitavam radni nalog…" />;
  if (!order) return <EmptyState title="Nalog nije pronađen" message="Vratite se na listu radnih naloga." action={<Button onClick={() => navigate('/app/nalozi')}>Nazad</Button>} />;

  const patch = async (body: any, message?: string) => {
    setBusy(true);
    try {
      const updated = await api<any>(`/api/work-orders/${id}`, { method: 'PATCH', body });
      setOrder(updated);
      if (message) success(message);
      return updated;
    } catch (err: any) {
      error(err.message);
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const assign = async (technicianId?: number, auto = false) => {
    setBusy(true);
    try {
      const updated = await api<any>(`/api/work-orders/${id}/assign`, {
        method: 'POST',
        body: auto ? { auto: true } : { technicianId },
      });
      setOrder(updated);
      setAssignOpen(false);
      success(auto ? 'Sistem je dodelio najboljeg tehničara.' : 'Tehničar je dodeljen.');
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createInvoice = async () => {
    setBusy(true);
    try {
      const invoice = await api<any>(`/api/work-orders/${id}/invoice`, { method: 'POST' });
      success(`Faktura ${invoice.number} je izdata.`);
      navigate(`/app/fakture/${invoice.id}`);
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async (photoId: number) => {
    try {
      await api(`/api/work-orders/${id}/photos/${photoId}`, { method: 'DELETE' });
      success('Fotografija je uklonjena.');
      load();
    } catch (err: any) {
      error(err.message);
    }
  };

  const removePart = async (rowId: number) => {
    try {
      await api(`/api/work-orders/${id}/parts/${rowId}`, { method: 'DELETE' });
      success('Deo je vraćen u magacin.');
      load();
    } catch (err: any) {
      error(err.message);
    }
  };

  const canEdit = user?.role !== 'CLIENT';
  const isClosed = ['COMPLETED', 'CANCELLED'].includes(order.status);
  const margin = order.total > 0 ? Math.round(((order.total - order.partsCost) / order.total) * 100) : 0;

  return (
    <div className="page order-detail-page">
      <div className="detail-topbar">
        <button type="button" className="back-link" onClick={() => navigate('/app/nalozi')}>
          <ArrowLeft size={16} /> Radni nalozi
        </button>
        <div className="detail-top-actions">
          <Button variant="secondary" icon={<FileText size={16} />} onClick={() => openPdf(`/api/work-orders/${id}/report.pdf`)}>
            PDF izveštaj
          </Button>
          {canEdit && !isClosed && (
            <Button variant="secondary" icon={<PenLine size={16} />} onClick={() => setEditOpen(true)}>Izmeni</Button>
          )}
        </div>
      </div>

      <header className="order-detail-head">
        <div className="order-detail-title">
          <div className="order-detail-meta">
            <span className="order-number">{order.orderNumber}</span>
            <Badge value={order.status} />
            <Badge value={order.priority} />
            {order.warrantyClaim && <Badge tone="warranty"><ShieldCheck size={12} /> Garancija</Badge>}
            {order.slaOverdue && <Badge tone="overdue"><AlertTriangle size={12} /> SLA prekoračen</Badge>}
          </div>
          <h1>{order.title}</h1>
          <div className="order-detail-sub">
            <span><MapPin size={14} /> {order.clientName} · {order.locationName ?? 'Bez lokacije'}{order.locationCity ? `, ${order.locationCity}` : ''}</span>
            <span><CalendarClock size={14} /> {order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano'}</span>
            <span><Clock3 size={14} /> Kreirano {relative(order.createdAt)}</span>
          </div>
        </div>
        <div className="order-detail-actions">
          {!isClosed && !order.technicianId && (
            <Button icon={<Wand2 size={16} />} onClick={() => setAssignOpen(true)}>Dodeli tehničara</Button>
          )}
          {!isClosed && order.technicianId && order.status !== 'IN_PROGRESS' && (
            <Button icon={<Play size={16} />} loading={busy} onClick={() => patch({ status: 'IN_PROGRESS' }, 'Intervencija je započeta.')}>
              Započni
            </Button>
          )}
          {!isClosed && (
            <Button variant="dark" icon={<CheckCircle2 size={16} />} onClick={() => setCompleteOpen(true)}>
              Završi intervenciju
            </Button>
          )}
          {order.status === 'COMPLETED' && (
            order.invoiceId ? (
              <Button icon={<Receipt size={16} />} onClick={() => navigate(`/app/fakture/${order.invoiceId}`)}>
                Faktura {order.invoiceNumber}
              </Button>
            ) : (
              <Button icon={<Banknote size={16} />} loading={busy} onClick={createInvoice}>Izdaj fakturu</Button>
            )
          )}
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <Tabs
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'Pregled' },
              { id: 'report', label: 'Izveštaj' },
              { id: 'parts', label: 'Delovi', count: order.parts.length },
              { id: 'photos', label: 'Fotografije', count: order.photos.length },
              { id: 'invoice', label: 'Faktura', count: order.invoiceId ? 1 : 0 },
            ]}
          />

          {tab === 'overview' && (
            <div className="tab-stack">
              <Card title="Opis prijave" subtitle={label(order.category)}>
                <p className="prose">{order.description || 'Nema opisa prijave.'}</p>
                <div className="info-chips">
                  <span><UserRound size={14} /> Izvor: {order.source === 'CLIENT_PORTAL' ? 'Klijentski portal' : 'Administracija'}</span>
                  <span><Timer size={14} /> SLA: {dateTime(order.slaDueAt)}</span>
                  <span><Phone size={14} /> {order.locationContactPhone ?? order.clientPhone ?? 'Bez kontakta'}</span>
                </div>
              </Card>

              <div className="info-card-grid">
                <Card title="Klijent i lokacija" actions={<Link to={`/app/klijenti/${order.clientId}`} className="card-link">Klijent <ArrowUpRight size={14} /></Link>}>
                  <Kv items={[
                    { label: 'Klijent', value: order.clientName },
                    { label: 'Adresa', value: order.locationAddress ?? '—' },
                    { label: 'Grad', value: order.locationCity ?? '—' },
                    { label: 'Kontakt', value: order.locationContactName ?? '—' },
                    { label: 'Telefon', value: order.locationContactPhone ?? order.clientPhone ?? '—' },
                    { label: 'Email', value: order.clientEmail ?? '—' },
                  ]} />
                  {order.accessNotes && <div className="note-box"><strong>Pristup:</strong> {order.accessNotes}</div>}
                </Card>
                <Card title="Oprema" actions={order.equipmentName ? <Badge value={order.equipmentCategory} /> : undefined}>
                  {order.equipmentName ? (
                    <Kv items={[
                      { label: 'Naziv', value: order.equipmentName },
                      { label: 'Brend / model', value: `${order.equipmentBrand ?? ''} ${order.equipmentModel ?? ''}`.trim() || '—' },
                      { label: 'Serijski broj', value: order.equipmentSerial ?? '—' },
                      { label: 'Garancija do', value: order.equipmentWarranty ? date(order.equipmentWarranty) : '—' },
                      { label: 'Ugrađeno', value: order.equipmentInstallDate ? date(order.equipmentInstallDate) : '—' },
                    ]} />
                  ) : (
                    <p className="muted">Nalog nije povezan sa opremom.</p>
                  )}
                </Card>
              </div>

              <Card title="Dodela i teren">
                <div className="assignment-panel">
                  <div className="assignment-tech">
                    <Avatar name={order.technicianName ?? 'Nedodeljen'} color={order.technicianColor} size={46} />
                    <div>
                      <span>Tehničar</span>
                      <strong>{order.technicianName ?? 'Nije dodeljen'}</strong>
                      <small>{order.technicianPhone ?? 'Bez telefona'} · {order.branchName ?? 'Bez poslovnice'}</small>
                    </div>
                    {canEdit && !isClosed && (
                      <Button size="sm" variant="secondary" icon={<Wand2 size={14} />} onClick={() => setAssignOpen(true)}>
                        Promeni
                      </Button>
                    )}
                  </div>
                  <div className="assignment-times">
                    <div><span>Planirani početak</span><strong>{dateTime(order.scheduledStart)}</strong></div>
                    <div><span>Stvarni početak</span><strong>{dateTime(order.startedAt)}</strong></div>
                    <div><span>Završeno</span><strong>{dateTime(order.completedAt)}</strong></div>
                  </div>
                </div>
              </Card>

              {order.events.length > 0 && (
                <Card title="Istorija naloga" subtitle="Sve promene se beleže u audit log">
                  <div className="timeline">
                    {order.events.map((event: any) => (
                      <div className="timeline-row" key={event.id}>
                        <span className="timeline-dot" />
                        <div>
                          <strong>{event.actorName}</strong>
                          <span>{event.action.toLowerCase().replaceAll('_', ' ')}</span>
                        </div>
                        <small title={dateTime(event.createdAt)}>{relative(event.createdAt)}</small>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === 'report' && (
            <ReportTab
              order={order}
              canEdit={canEdit}
              isClosed={isClosed}
              onSave={patch}
              onSignature={() => setSignatureOpen(true)}
            />
          )}

          {tab === 'parts' && (
            <div className="tab-stack">
              <Card
                title="Utrošeni delovi"
                subtitle={`${order.parts.length} stavki · nabavna vrednost ${money(order.partsCost)}`}
                actions={canEdit && !isClosed && <Button size="sm" icon={<Plus size={15} />} onClick={() => setPartOpen(true)}>Dodaj deo</Button>}
                padded={false}
              >
                {order.parts.length === 0 ? (
                  <div className="inline-empty"><Package size={22} /><p>Nema evidentiranih delova.</p></div>
                ) : (
                  <table className="data-table compact">
                    <thead><tr><th>Deo</th><th>Šifra</th><th className="right">Kol.</th><th className="right">Cena</th><th className="right">Ukupno</th><th /></tr></thead>
                    <tbody>
                      {order.parts.map((part: any) => (
                        <tr key={part.id}>
                          <td><strong>{part.name}</strong></td>
                          <td><span className="mono">{part.sku || '—'}</span></td>
                          <td className="right">{num(part.quantity, 2)}</td>
                          <td className="right">{money(part.unitPrice)}</td>
                          <td className="right"><strong>{money(Number(part.quantity) * Number(part.unitPrice))}</strong></td>
                          <td className="right">
                            {canEdit && !isClosed && (
                              <button type="button" className="icon-btn danger" onClick={() => removePart(part.id)} title="Ukloni">
                                <Trash2 size={15} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              <Card title="Obračun naloga">
                <div className="cost-breakdown">
                  <div><span>Rad tehničara</span><strong>{order.laborHours} h × {money(order.laborRate)}</strong><b>{money(order.laborTotal)}</b></div>
                  <div><span>Delovi</span><strong>{order.parts.length} stavki</strong><b>{money(order.partsTotal)}</b></div>
                  <div className="cost-total"><span>Ukupno bez PDV-a</span><strong /><b>{money(order.total)}</b></div>
                  <div><span>Nabavna vrednost delova</span><strong /><b className="muted">{money(order.partsCost)}</b></div>
                  <div className="cost-profit"><span>Bruto marža</span><strong /><b>{money(order.total - order.partsCost)} · {margin}%</b></div>
                </div>
              </Card>
            </div>
          )}

          {tab === 'photos' && (
            <PhotosTab
              order={order}
              canEdit={canEdit}
              isClosed={isClosed}
              onUploaded={load}
              onRemove={removePhoto}
            />
          )}

          {tab === 'invoice' && (
            <InvoiceTab order={order} onCreate={createInvoice} busy={busy} navigate={navigate} />
          )}
        </div>

        <aside className="detail-side">
          <Card title="Sažetak" className="summary-card">
            <div className="summary-status">
              <Badge value={order.status} />
              <Badge value={order.priority} />
            </div>
            <Kv items={[
              { label: 'Klijent', value: order.clientName },
              { label: 'Tehničar', value: order.technicianName ?? 'Nedodeljen' },
              { label: 'Termin', value: order.scheduledStart ? `${date(order.scheduledStart)} · ${time(order.scheduledStart)}` : '—' },
              { label: 'Radni sati', value: `${order.laborHours} h` },
              { label: 'Vrednost', value: <strong>{money(order.total)}</strong> },
            ]} />
            <div className="summary-progress">
              <div className="summary-progress-head"><span>Napredak naloga</span><strong>{order.status === 'COMPLETED' ? '100%' : order.status === 'IN_PROGRESS' ? '60%' : order.technicianId ? '30%' : '10%'}</strong></div>
              <div className="progress"><span style={{ width: order.status === 'COMPLETED' ? '100%' : order.status === 'IN_PROGRESS' ? '60%' : order.technicianId ? '30%' : '10%' }} /></div>
            </div>
          </Card>

          <Card title="Prečice">
            <div className="quick-links">
              <button type="button" onClick={() => openPdf(`/api/work-orders/${id}/report.pdf`)}><FileText size={16} /> Preuzmi PDF izveštaj <ChevronRight size={15} /></button>
              <button type="button" onClick={() => setTab('photos')}><Camera size={16} /> Fotografije ({order.photos.length}) <ChevronRight size={15} /></button>
              <button type="button" onClick={() => setTab('parts')}><Package size={16} /> Delovi ({order.parts.length}) <ChevronRight size={15} /></button>
              {order.invoiceId && (
                <button type="button" onClick={() => navigate(`/app/fakture/${order.invoiceId}`)}><Receipt size={16} /> Faktura {order.invoiceNumber} <ChevronRight size={15} /></button>
              )}
            </div>
          </Card>

          {order.contracts?.length > 0 && (
            <Card title="Ugovori o održavanju">
              {order.contracts.map((contract: any) => (
                <div key={contract.id} className="contract-row">
                  <ShieldCheck size={16} />
                  <div>
                    <strong>{contract.name}</strong>
                    <span>Sledeće: {date(contract.nextDueAt)} · svakih {contract.intervalDays} dana</span>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </aside>
      </div>

      <AssignModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        suggestions={suggestions}
        technicians={technicians}
        current={order.technicianId}
        busy={busy}
        onAssign={assign}
      />
      <CompleteModal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        order={order}
        onCompleted={(updated: any) => { setOrder(updated); setCompleteOpen(false); success('Intervencija je završena. Izveštaj je spreman.'); }}
      />
      <PartModal
        open={partOpen}
        onClose={() => setPartOpen(false)}
        inventory={inventory}
        orderId={Number(id)}
        onAdded={() => { setPartOpen(false); load(); success('Deo je dodat na nalog.'); }}
      />
      <SignatureModal
        open={signatureOpen}
        onClose={() => setSignatureOpen(false)}
        order={order}
        onSaved={(updated: any) => { setOrder(updated); setSignatureOpen(false); success('Potpis je sačuvan.'); }}
      />
      <EditOrderModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        order={order}
        onSaved={(updated: any) => { setOrder(updated); setEditOpen(false); success('Nalog je izmenjen.'); }}
      />
    </div>
  );
}

function ReportTab({ order, canEdit, isClosed, onSave, onSignature }: any) {
  const { success, error } = useToast();
  const [form, setForm] = useState({
    reportNotes: order.reportNotes ?? '',
    resolutionSummary: order.resolutionSummary ?? '',
    laborHours: String(order.laborHours ?? 0),
    laborRate: String(order.laborRate ?? 0),
    followUpNeeded: Boolean(order.followUpNeeded),
  });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await onSave({
        reportNotes: form.reportNotes,
        resolutionSummary: form.resolutionSummary,
        laborHours: Number(form.laborHours) || 0,
        laborRate: Number(form.laborRate) || 0,
        followUpNeeded: form.followUpNeeded,
      }, 'Izveštaj je sačuvan.');
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tab-stack">
      <Card title="Izveštaj tehničara" subtitle="Šta je urađeno i koji je rezultat intervencije">
        <div className="form-grid">
          <Field label="Šta je urađeno" className="span-2">
            <Textarea
              rows={5}
              value={form.reportNotes}
              onChange={(event) => setForm({ ...form, reportNotes: event.target.value })}
              disabled={!canEdit || isClosed}
              placeholder="Detaljan opis radova, dijagnostike i zamena…"
            />
          </Field>
          <Field label="Rezultat / preporuka" className="span-2">
            <Textarea
              rows={3}
              value={form.resolutionSummary}
              onChange={(event) => setForm({ ...form, resolutionSummary: event.target.value })}
              disabled={!canEdit || isClosed}
              placeholder="npr. Sistem stabilan. Preporučena zamena filtera u narednih 30 dana."
            />
          </Field>
          <Field label="Radni sati">
            <Input type="number" step="0.25" min="0" value={form.laborHours} onChange={(event) => setForm({ ...form, laborHours: event.target.value })} disabled={!canEdit || isClosed} />
          </Field>
          <Field label="Satnica (RSD)">
            <Input type="number" step="100" min="0" value={form.laborRate} onChange={(event) => setForm({ ...form, laborRate: event.target.value })} disabled={!canEdit || isClosed} />
          </Field>
          <label className="check span-2">
            <input type="checkbox" checked={form.followUpNeeded} onChange={(event) => setForm({ ...form, followUpNeeded: event.target.checked })} disabled={!canEdit || isClosed} />
            <span><strong>Potreban dodatni izlazak</strong><small>Oprema ostaje u statusu „potreban servis“ do sledeće intervencije.</small></span>
          </label>
        </div>
        <div className="form-actions">
          <span className="muted">Vrednost rada: <strong>{money(Number(form.laborHours) * Number(form.laborRate))}</strong></span>
          {canEdit && !isClosed && <Button onClick={save} loading={busy}>Sačuvaj izveštaj</Button>}
        </div>
      </Card>

      <Card title="Potpis klijenta" subtitle="Digitalni potpis se automatski dodaje u PDF izveštaj">
        <div className="signature-summary">
          {order.signatureName ? (
            <>
              <div className="signature-preview">
                {order.signatureData?.startsWith('data:image') ? (
                  <img src={order.signatureData} alt={`Potpis ${order.signatureName}`} />
                ) : (
                  <span className="signature-fallback"><PenLine size={26} /></span>
                )}
              </div>
              <div>
                <strong>{order.signatureName}</strong>
                <span>Potpisano {dateTime(order.completedAt ?? order.updatedAt)}</span>
                {canEdit && !isClosed && <Button size="sm" variant="secondary" onClick={onSignature}>Zameni potpis</Button>}
              </div>
            </>
          ) : (
            <div className="inline-empty">
              <PenLine size={22} />
              <p>Klijent još nije potpisao nalog.</p>
              {canEdit && <Button size="sm" onClick={onSignature} disabled={isClosed}>Dodaj potpis</Button>}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function PhotosTab({ order, canEdit, isClosed, onUploaded, onRemove }: any) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'BEFORE' | 'AFTER'>('BEFORE');
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState('');
  const { success, error } = useToast();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const dataUrl = await fileToDataUrl(file);
        await api(`/api/work-orders/${order.id}/photos`, {
          method: 'POST',
          body: { kind, dataUrl, caption },
        });
      }
      success(`${files.length} ${files.length === 1 ? 'fotografija je dodata' : 'fotografije su dodate'}.`);
      setCaption('');
      onUploaded();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const before = order.photos.filter((photo: any) => photo.kind === 'BEFORE');
  const after = order.photos.filter((photo: any) => photo.kind === 'AFTER');

  return (
    <div className="tab-stack">
      <Card title="Foto dokumentacija" subtitle="Pre i posle intervencije — automatski deo PDF izveštaja">
        {canEdit && !isClosed && (
          <div className="upload-zone">
            <div className="upload-head">
              <Camera size={20} />
              <div>
                <strong>Dodaj fotografije</strong>
                <span>JPG, PNG ili WEBP · automatski se optimizuju</span>
              </div>
            </div>
            <div className="upload-controls">
              <Select value={kind} onChange={(event) => setKind(event.target.value as 'BEFORE' | 'AFTER')}>
                <option value="BEFORE">Pre intervencije</option>
                <option value="AFTER">Posle intervencije</option>
              </Select>
              <Input value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Kratak opis (opciono)" />
              <Button loading={busy} icon={<Plus size={15} />} onClick={() => inputRef.current?.click()}>Izaberi fajlove</Button>
              <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(event) => upload(event.target.files)} />
            </div>
          </div>
        )}

        {order.photos.length === 0 ? (
          <div className="inline-empty"><ImageIcon size={24} /><p>Još nema fotografija sa intervencije.</p></div>
        ) : (
          <div className="photo-groups">
            {[['Pre intervencije', before, 'BEFORE'], ['Posle intervencije', after, 'AFTER']].map(([title, photos, groupKind]: any) => (
              <div key={groupKind} className="photo-group">
                <h3>{title} <span>{photos.length}</span></h3>
                {photos.length === 0 ? (
                  <p className="muted">Nema fotografija.</p>
                ) : (
                  <div className="photo-grid">
                    {photos.map((photo: any) => (
                      <figure key={photo.id} className="photo-card">
                        <img src={photo.filePath} alt={photo.caption || title} loading="lazy" />
                        <figcaption>
                          <span>{photo.caption || (groupKind === 'BEFORE' ? 'Stanje pre' : 'Stanje posle')}</span>
                          {canEdit && !isClosed && (
                            <button type="button" onClick={() => onRemove(photo.id)} title="Ukloni fotografiju"><Trash2 size={14} /></button>
                          )}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="offline-note"><CloudOff size={14} /> U terenskom režimu fotografije se čuvaju lokalno dok se ne pošalju.</div>
      </Card>
    </div>
  );
}

function InvoiceTab({ order, onCreate, busy, navigate }: any) {
  if (!order.invoiceId) {
    return (
      <Card title="Faktura" subtitle="Faktura se kreira iz radnih sati i utrošenih delova">
        <div className="inline-empty">
          <Receipt size={26} />
          <p>{order.status === 'COMPLETED' ? 'Nalog je završen i spreman za fakturisanje.' : 'Fakturu možete izdati nakon završetka intervencije.'}</p>
          {order.status === 'COMPLETED' && <Button icon={<Banknote size={16} />} loading={busy} onClick={onCreate}>Izdaj fakturu sa PDV-om</Button>}
        </div>
        <div className="invoice-preview">
          <div><span>Rad ({order.laborHours} h)</span><strong>{money(order.laborTotal)}</strong></div>
          <div><span>Delovi</span><strong>{money(order.partsTotal)}</strong></div>
          <div className="total"><span>Osnovica</span><strong>{money(order.total)}</strong></div>
          <div><span>PDV 20%</span><strong>{money(order.total * 0.2)}</strong></div>
          <div className="grand"><span>Ukupno za naplatu</span><strong>{money(order.total * 1.2)}</strong></div>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Faktura" subtitle={`${order.invoiceNumber} · ${label(order.invoiceStatus)}`}>
      <div className="invoice-linked">
        <span className="invoice-linked-icon"><Receipt size={26} /></span>
        <div>
          <strong>{order.invoiceNumber}</strong>
          <span>Ukupno: {money(order.invoiceTotal)}</span>
          <Badge value={order.invoiceStatus} />
        </div>
        <Button onClick={() => navigate(`/app/fakture/${order.invoiceId}`)}>Otvori fakturu <ArrowUpRight size={15} /></Button>
      </div>
      {order.invoiceItems?.length > 0 && (
        <table className="data-table compact">
          <thead><tr><th>Opis</th><th className="right">Količina</th><th className="right">Cena</th><th className="right">Ukupno</th></tr></thead>
          <tbody>
            {order.invoiceItems.map((item: any) => (
              <tr key={item.id}>
                <td>{item.description}</td>
                <td className="right">{num(item.quantity, 2)}</td>
                <td className="right">{money(item.unitPrice)}</td>
                <td className="right"><strong>{money(Number(item.quantity) * Number(item.unitPrice))}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function AssignModal({ open, onClose, suggestions, technicians, current, busy, onAssign }: any) {
  const [selected, setSelected] = useState<string>(current ? String(current) : '');
  useEffect(() => {
    if (open) setSelected(current ? String(current) : '');
  }, [open, current]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Dodela tehničara"
      subtitle="Predlozi su rangirani po veštini, lokaciji, udaljenosti i opterećenju."
      width={640}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Otkaži</Button>
          <Button disabled={!selected} loading={busy} onClick={() => onAssign(Number(selected))}>Dodeli izabranog</Button>
        </>
      }
    >
      <div className="suggestion-list">
        {suggestions.map((suggestion: any, index: number) => (
          <button
            type="button"
            key={suggestion.technicianId}
            className={`suggestion ${selected === String(suggestion.technicianId) ? 'selected' : ''} ${index === 0 ? 'best' : ''}`}
            onClick={() => setSelected(String(suggestion.technicianId))}
          >
            <Avatar name={suggestion.fullName} color={suggestion.color} size={40} />
            <div className="suggestion-body">
              <div>
                <strong>{suggestion.fullName}</strong>
                {index === 0 && <span className="best-tag"><Sparkles size={11} /> Najbolji izbor</span>}
                {suggestion.skillMatch && <span className="skill-tag">Veština ✓</span>}
              </div>
              <small>{suggestion.branchName ?? 'Bez poslovnice'} · {suggestion.openOrders} otvorenih · {suggestion.distanceKm != null ? `${suggestion.distanceKm} km` : 'udaljenost nepoznata'}</small>
              <div className="reason-chips">
                {suggestion.reasons.slice(0, 3).map((reason: string) => <span key={reason}>{reason}</span>)}
              </div>
            </div>
            <span className="score">{suggestion.score}<small>%</small></span>
          </button>
        ))}
      </div>
      <div className="assign-manual">
        <span>Ili izaberite ručno:</span>
        <Select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Izaberite tehničara…</option>
          {technicians.map((tech: any) => (
            <option key={tech.id} value={tech.id}>{tech.fullName} · {tech.openOrders} naloga</option>
          ))}
        </Select>
        <Button variant="secondary" icon={<Wand2 size={15} />} loading={busy} onClick={() => onAssign(undefined, true)}>
          Prepusti sistemu
        </Button>
      </div>
    </Modal>
  );
}

function CompleteModal({ open, onClose, order, onCompleted }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    laborHours: String(order.laborHours || 1),
    reportNotes: order.reportNotes ?? '',
    resolutionSummary: order.resolutionSummary ?? '',
    signatureName: order.signatureName ?? '',
    followUpNeeded: Boolean(order.followUpNeeded),
  });
  const [signature, setSignature] = useState<string | null>(order.signatureData ?? null);

  useEffect(() => {
    if (open) {
      setForm({
        laborHours: String(order.laborHours || 1),
        reportNotes: order.reportNotes ?? '',
        resolutionSummary: order.resolutionSummary ?? '',
        signatureName: order.signatureName ?? '',
        followUpNeeded: Boolean(order.followUpNeeded),
      });
      setSignature(order.signatureData ?? null);
    }
  }, [open]);

  const submit = async () => {
    if (form.reportNotes.trim().length < 10) return error('Izveštaj mora imati najmanje 10 karaktera.');
    if (form.signatureName.trim().length < 2) return error('Unesite ime potpisnika.');
    setBusy(true);
    try {
      const updated = await api(`/api/work-orders/${order.id}/complete`, {
        method: 'POST',
        body: {
          laborHours: Number(form.laborHours) || 0,
          reportNotes: form.reportNotes.trim(),
          resolutionSummary: form.resolutionSummary.trim(),
          signatureName: form.signatureName.trim(),
          signatureData: signature,
          followUpNeeded: form.followUpNeeded,
        },
      });
      onCompleted(updated);
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Završi intervenciju"
      subtitle={`${order.orderNumber} · ${order.title}`}
      width={680}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Otkaži</Button>
          <Button loading={busy} icon={<CheckCircle2 size={16} />} onClick={submit}>Završi i sačuvaj</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Radni sati" className="span-2">
          <Input type="number" step="0.25" min="0" value={form.laborHours} onChange={(event) => setForm({ ...form, laborHours: event.target.value })} />
        </Field>
        <Field label="Izveštaj sa intervencije" className="span-2" hint="Minimum 10 karaktera. Ovaj tekst ide u PDF izveštaj.">
          <Textarea rows={4} value={form.reportNotes} onChange={(event) => setForm({ ...form, reportNotes: event.target.value })} placeholder="Dijagnostika, radovi, zamenjeni delovi, testiranje…" />
        </Field>
        <Field label="Rezultat i preporuka" className="span-2">
          <Textarea rows={2} value={form.resolutionSummary} onChange={(event) => setForm({ ...form, resolutionSummary: event.target.value })} />
        </Field>
        <label className="check span-2">
          <input type="checkbox" checked={form.followUpNeeded} onChange={(event) => setForm({ ...form, followUpNeeded: event.target.checked })} />
          <span><strong>Potreban dodatni izlazak</strong><small>Oprema se označava kao „potreban servis“.</small></span>
        </label>
        <Field label="Ime potpisnika" className="span-2">
          <Input value={form.signatureName} onChange={(event) => setForm({ ...form, signatureName: event.target.value })} placeholder="Ime i prezime osobe koja potpisuje" />
        </Field>
        <div className="span-2">
          <span className="field-label">Digitalni potpis klijenta</span>
          <SignaturePad value={signature} onChange={setSignature} />
        </div>
      </div>
    </Modal>
  );
}

function PartModal({ open, onClose, inventory, orderId, onAdded }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [partId, setPartId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');

  useEffect(() => {
    if (open) {
      setPartId('');
      setQuantity('1');
      setCustomName('');
      setCustomPrice('');
    }
  }, [open]);

  const selected = inventory.find((item: any) => String(item.id) === partId);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/work-orders/${orderId}/parts`, {
        method: 'POST',
        body: partId
          ? { partId: Number(partId), quantity: Number(quantity) || 1 }
          : { name: customName.trim(), quantity: Number(quantity) || 1, unitPrice: Number(customPrice) || 0 },
      });
      onAdded();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Dodaj deo na nalog"
      subtitle="Izaberite deo iz magacina ili unesite stavku ručno."
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={!partId && !customName}>Dodaj</Button></>}
    >
      <div className="form-grid">
        <Field label="Deo iz magacina" className="span-2">
          <Select value={partId} onChange={(event) => setPartId(event.target.value)}>
            <option value="">Ručni unos</option>
            {inventory.map((item: any) => (
              <option key={item.id} value={item.id} disabled={Number(item.stock) <= 0}>
                {item.name} · {item.stock} na stanju · {money(item.unitPrice)}
              </option>
            ))}
          </Select>
        </Field>
        {partId ? (
          selected && (
            <div className="span-2 part-summary">
              <span>Šifra: <strong>{selected.sku}</strong></span>
              <span>Stanje: <strong>{selected.stock}</strong></span>
              <span>Cena: <strong>{money(selected.unitPrice)}</strong></span>
            </div>
          )
        ) : (
          <>
            <Field label="Naziv dela" className="span-2">
              <Input value={customName} onChange={(event) => setCustomName(event.target.value)} placeholder="npr. Filter klime" />
            </Field>
            <Field label="Cena (RSD)" className="span-2">
              <Input type="number" min="0" value={customPrice} onChange={(event) => setCustomPrice(event.target.value)} />
            </Field>
          </>
        )}
        <Field label="Količina">
          <Input type="number" min="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function SignatureModal({ open, onClose, order, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(order.signatureName ?? '');
  const [signature, setSignature] = useState<string | null>(order.signatureData ?? null);

  useEffect(() => {
    if (open) {
      setName(order.signatureName ?? '');
      setSignature(order.signatureData ?? null);
    }
  }, [open]);

  const submit = async () => {
    if (name.trim().length < 2) return error('Unesite ime potpisnika.');
    setBusy(true);
    try {
      const updated = await api(`/api/work-orders/${order.id}/signature`, {
        method: 'POST',
        body: { signatureName: name.trim(), signatureData: signature },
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
      open={open}
      onClose={onClose}
      title="Potpis klijenta"
      subtitle="Potpis se čuva uz nalog i prikazuje u PDF izveštaju."
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit}>Sačuvaj potpis</Button></>}
    >
      <div className="form-grid">
        <Field label="Ime potpisnika" className="span-2">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ime i prezime" />
        </Field>
        <div className="span-2">
          <SignaturePad value={signature} onChange={setSignature} height={170} />
        </div>
      </div>
    </Modal>
  );
}

function EditOrderModal({ open, onClose, order, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: order.title,
    description: order.description ?? '',
    priority: order.priority,
    category: order.category,
    scheduledStart: toLocalInput(order.scheduledStart),
    scheduledEnd: toLocalInput(order.scheduledEnd),
  });

  useEffect(() => {
    if (open) {
      setForm({
        title: order.title,
        description: order.description ?? '',
        priority: order.priority,
        category: order.category,
        scheduledStart: toLocalInput(order.scheduledStart),
        scheduledEnd: toLocalInput(order.scheduledEnd),
      });
    }
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      const updated = await api(`/api/work-orders/${order.id}`, {
        method: 'PATCH',
        body: {
          ...form,
          scheduledStart: form.scheduledStart || null,
          scheduledEnd: form.scheduledEnd || null,
        },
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
      open={open}
      onClose={onClose}
      title="Izmena naloga"
      subtitle={order.orderNumber}
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit}>Sačuvaj izmene</Button></>}
    >
      <div className="form-grid">
        <Field label="Naslov" className="span-2">
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </Field>
        <Field label="Opis" className="span-2">
          <Textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </Field>
        <Field label="Prioritet">
          <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
            {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </Select>
        </Field>
        <Field label="Kategorija">
          <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'].map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </Select>
        </Field>
        <Field label="Početak">
          <Input type="datetime-local" value={form.scheduledStart} onChange={(event) => setForm({ ...form, scheduledStart: event.target.value })} />
        </Field>
        <Field label="Završetak">
          <Input type="datetime-local" value={form.scheduledEnd} onChange={(event) => setForm({ ...form, scheduledEnd: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
