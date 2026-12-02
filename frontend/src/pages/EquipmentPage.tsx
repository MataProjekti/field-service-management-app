import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Boxes,
  CalendarClock,
  Eye,
  Package,
  Pencil,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Kv, Loading, Modal, PageHeader, Select, Textarea } from '../components/ui';
import { date, dateTime, label, relative } from '../lib/format';

const CATEGORIES = ['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'];

export function EquipmentPage() {
  const [params, setParams] = useSearchParams();
  const { error } = useToast();
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);

  const search = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const warranty = params.get('warranty') ?? '';

  const load = () => {
    setLoading(true);
    api<{ items: any[]; total: number }>(`/api/equipment${qs({ q: search, category, warranty })}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [search, category, warranty]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const stats = useMemo(() => {
    const items = data?.items ?? [];
    const today = Date.now();
    return {
      total: data?.total ?? 0,
      operational: items.filter((item) => item.status === 'OPERATIONAL').length,
      attention: items.filter((item) => item.status !== 'OPERATIONAL').length,
      warrantySoon: items.filter((item) => {
        if (!item.warrantyUntil) return false;
        const days = (new Date(item.warrantyUntil).getTime() - today) / 86_400_000;
        return days >= 0 && days <= 60;
      }).length,
    };
  }, [data]);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Evidencija"
        title="Oprema"
        description={`${stats.total} uređaja · ${stats.operational} u funkciji · ${stats.attention} zahteva servis · ${stats.warrantySoon} garancija ističe`}
      />

      <Card padded={false} className="filter-card">
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <Input value={search} onChange={(event) => update('q', event.target.value)} placeholder="Naziv, serijski broj, brend ili klijent…" />
          </div>
          <div className="filter-selects">
            <Select value={category} onChange={(event) => update('category', event.target.value)}>
              <option value="">Sve kategorije</option>
              {CATEGORIES.map((value) => <option key={value} value={value}>{label(value)}</option>)}
            </Select>
            <Select value={warranty} onChange={(event) => update('warranty', event.target.value)}>
              <option value="">Sve garancije</option>
              <option value="active">U garanciji</option>
              <option value="soon">Ističe u 60 dana</option>
              <option value="expired">Istekla</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <Loading text="Učitavam opremu…" />
      ) : !data ? (
        <ErrorState message="Oprema nije dostupna." onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<Package size={24} />}
          title="Nema opreme za izabrane filtere"
          message="Oprema se dodaje kroz karton klijenta."
        />
      ) : (
        <div className="equipment-grid">
          {data.items.map((item) => {
            const days = item.warrantyDaysLeft != null ? Number(item.warrantyDaysLeft) : null;
            const warrantyTone = days == null ? 'none' : days < 0 ? 'expired' : days <= 60 ? 'soon' : 'active';
            return (
              <article key={item.id} className={`equipment-card status-${String(item.status).toLowerCase()}`}>
                <div className="equipment-card-head">
                  <span className="equipment-icon"><Boxes size={20} /></span>
                  <div className="equipment-title">
                    <strong>{item.name}</strong>
                    <span>{item.brand} {item.model}</span>
                  </div>
                  <Badge value={item.status} />
                </div>
                <div className="equipment-client">
                  <span>{item.clientName}</span>
                  <small>{item.locationName ?? 'Bez lokacije'}</small>
                </div>
                <div className="equipment-facts">
                  <div><span>Kategorija</span><strong>{label(item.category)}</strong></div>
                  <div><span>Kritičnost</span><strong>{label(item.criticality)}</strong></div>
                  <div><span>Serijski broj</span><strong className="mono">{item.serialNumber || '—'}</strong></div>
                </div>
                <div className={`warranty-bar warranty-${warrantyTone}`}>
                  {warrantyTone === 'expired' ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                  <span>
                    {item.warrantyUntil
                      ? days != null && days < 0
                        ? `Garancija istekla ${date(item.warrantyUntil)}`
                        : `Garancija do ${date(item.warrantyUntil)}${days != null ? ` · još ${days} d` : ''}`
                      : 'Garancija nije evidentirana'}
                  </span>
                </div>
                <div className="equipment-card-foot">
                  <span><Wrench size={13} /> {item.lastServiceAt ? `Servis ${relative(item.lastServiceAt)}` : 'Bez servisa'}</span>
                  <div>
                    <button type="button" className="icon-btn" title="Detalji" onClick={() => setSelected(item)}><Eye size={15} /></button>
                    <button type="button" className="icon-btn" title="Izmeni" onClick={() => setEdit(item)}><Pencil size={15} /></button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <EquipmentDetail item={selected} onClose={() => setSelected(null)} onEdit={() => { setEdit(selected); setSelected(null); }} />
      <EquipmentEditModal
        item={edit}
        onClose={() => setEdit(null)}
        onSaved={() => {
          setEdit(null);
          load();
        }}
      />
    </div>
  );
}

function EquipmentDetail({ item, onClose, onEdit }: { item: any; onClose: () => void; onEdit: () => void }) {
  const [qr, setQr] = useState('');
  const [serviceHistory, setServiceHistory] = useState<any[]>([]);

  useEffect(() => {
    if (!item) {
      setQr('');
      setServiceHistory([]);
      return;
    }
    const token = item.qrToken ?? `PS-EQ-${item.id}`;
    QRCode.toDataURL(`https://planservis247.rs/oprema/${token}`, { margin: 1, width: 220, color: { dark: '#0b2239', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(''));
    api<{ items: any[] }>(`/api/work-orders${qs({ q: item.name, limit: 5 })}`)
      .then((data) => setServiceHistory(data.items))
      .catch(() => setServiceHistory([]));
  }, [item]);

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item?.name ?? 'Oprema'}
      subtitle={item ? `${item.clientName} · ${item.locationName ?? 'Bez lokacije'}` : undefined}
      width={700}
      footer={<><Button variant="ghost" onClick={onClose}>Zatvori</Button><Button icon={<Pencil size={15} />} onClick={onEdit}>Izmeni opremu</Button></>}
    >
      {item && (
        <div className="equipment-detail">
          <div className="equipment-detail-grid">
            <div>
              <Kv
                items={[
                  { label: 'Kategorija', value: label(item.category) },
                  { label: 'Brend / model', value: `${item.brand ?? ''} ${item.model ?? ''}`.trim() || '—' },
                  { label: 'Serijski broj', value: item.serialNumber || '—' },
                  { label: 'Kritičnost', value: label(item.criticality) },
                  { label: 'Status', value: <Badge value={item.status} /> },
                  { label: 'Datum ugradnje', value: item.installDate ? date(item.installDate) : '—' },
                  { label: 'Garancija do', value: item.warrantyUntil ? date(item.warrantyUntil) : '—' },
                  { label: 'Zadnji servis', value: item.lastServiceAt ? dateTime(item.lastServiceAt) : '—' },
                ]}
              />
              {item.notes && <div className="note-box">{item.notes}</div>}
            </div>
            <div className="qr-box">
              <span className="field-label">QR kod opreme</span>
              {qr ? <img src={qr} alt="QR kod opreme" /> : <div className="qr-placeholder"><QrCode size={40} /></div>}
              <small className="mono">{item.qrToken ?? `PS-EQ-${item.id}`}</small>
              <span className="muted">Skenirajte na terenu za brz pristup istoriji.</span>
            </div>
          </div>

          <div className="equipment-history">
            <h3>Istorija servisa</h3>
            {serviceHistory.length === 0 ? (
              <p className="muted">Nema povezanih radnih naloga.</p>
            ) : (
              serviceHistory.map((order) => (
                <div key={order.id} className="equipment-history-row">
                  <span className="order-number">{order.orderNumber}</span>
                  <div>
                    <strong>{order.title}</strong>
                    <span>{item.clientName} · {date(order.createdAt)}</span>
                  </div>
                  <Badge value={order.status} />
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function EquipmentEditModal({ item, onClose, onSaved }: any) {
  const { success, error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', brand: '', model: '', serialNumber: '', installDate: '', warrantyUntil: '', criticality: 'NORMAL', status: 'OPERATIONAL', notes: '' });

  useEffect(() => {
    if (item) {
      setForm({
        name: item.name ?? '',
        brand: item.brand ?? '',
        model: item.model ?? '',
        serialNumber: item.serialNumber ?? '',
        installDate: item.installDate ? String(item.installDate).slice(0, 10) : '',
        warrantyUntil: item.warrantyUntil ? String(item.warrantyUntil).slice(0, 10) : '',
        criticality: item.criticality ?? 'NORMAL',
        status: item.status ?? 'OPERATIONAL',
        notes: item.notes ?? '',
      });
    }
  }, [item]);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/equipment/${item.id}`, {
        method: 'PATCH',
        body: {
          ...form,
          installDate: form.installDate || null,
          warrantyUntil: form.warrantyUntil || null,
        },
      });
      success('Oprema je ažurirana.');
      onSaved();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title="Izmena opreme"
      subtitle={item?.name}
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit}>Sačuvaj izmene</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <Field label="Brend">
          <Input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} />
        </Field>
        <Field label="Model">
          <Input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} />
        </Field>
        <Field label="Serijski broj">
          <Input value={form.serialNumber} onChange={(event) => setForm({ ...form, serialNumber: event.target.value })} />
        </Field>
        <Field label="Kritičnost">
          <Select value={form.criticality} onChange={(event) => setForm({ ...form, criticality: event.target.value })}>
            {['LOW', 'NORMAL', 'HIGH', 'CRITICAL'].map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </Select>
        </Field>
        <Field label="Datum ugradnje">
          <Input type="date" value={form.installDate} onChange={(event) => setForm({ ...form, installDate: event.target.value })} />
        </Field>
        <Field label="Garancija do">
          <Input type="date" value={form.warrantyUntil} onChange={(event) => setForm({ ...form, warrantyUntil: event.target.value })} />
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
            <option value="OPERATIONAL">U funkciji</option>
            <option value="NEEDS_SERVICE">Potreban servis</option>
            <option value="OUT_OF_SERVICE">Van funkcije</option>
          </Select>
        </Field>
        <Field label="Napomene" className="span-2">
          <Textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
      <p className="muted small"><CalendarClock size={13} /> Garancija i servisna istorija se automatski prikazuju u klijentskom portalu.</p>
    </Modal>
  );
}
