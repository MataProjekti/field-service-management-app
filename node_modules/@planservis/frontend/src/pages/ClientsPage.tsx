import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  Users,
  Wrench,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import {
  Badge, Button, Card, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Textarea,
} from '../components/ui';
import { money, num, relative } from '../lib/format';

export function ClientsPage() {
  const navigate = useNavigate();
  const { success, error } = useToast();
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const load = () => {
    setLoading(true);
    api<{ items: any[]; total: number }>(`/api/clients${qs({ q: search, status, limit: 200 })}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [search, status]);

  const totalOutstanding = data?.items.reduce((sum, client) => sum + Number(client.outstanding ?? 0), 0) ?? 0;
  const activeCount = data?.items.filter((client) => client.status === 'ACTIVE').length ?? 0;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Evidencija"
        title="Klijenti"
        description={`${data?.total ?? 0} klijenata · ${activeCount} aktivnih · ${money(totalOutstanding)} potraživanja`}
        actions={<Button icon={<Plus size={17} />} onClick={() => setCreateOpen(true)}>Novi klijent</Button>}
      />

      <Card padded={false} className="filter-card">
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Naziv, email, telefon ili grad…" />
          </div>
          <div className="filter-selects">
            <Select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Svi statusi</option>
              <option value="ACTIVE">Aktivni</option>
              <option value="PROSPECT">Potencijalni</option>
              <option value="INACTIVE">Neaktivni</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <Loading text="Učitavam klijente…" />
      ) : !data ? (
        <ErrorState message="Klijenti nisu dostupni." onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<Users size={24} />}
          title="Nema klijenata"
          message="Dodajte prvog klijenta i njegove lokacije."
          action={<Button size="sm" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>Novi klijent</Button>}
        />
      ) : (
        <div className="client-grid">
          {data.items.map((client) => (
            <article key={client.id} className="client-card" onClick={() => navigate(`/app/klijenti/${client.id}`)}>
              <div className="client-card-head">
                <span className="client-logo"><Building2 size={21} /></span>
                <div>
                  <h3>{client.name}</h3>
                  <span><MapPin size={12} /> {client.city || 'Bez grada'}</span>
                </div>
                <Badge value={client.status} />
              </div>
              <div className="client-contact">
                {client.email && <span><Mail size={13} /> {client.email}</span>}
                {client.phone && <span><Phone size={13} /> {client.phone}</span>}
              </div>
              <div className="client-stats">
                <div><span>Lokacije</span><strong>{client.locationCount}</strong></div>
                <div><span>Oprema</span><strong>{client.equipmentCount}</strong></div>
                <div><span>Otvoreno</span><strong className={client.openOrders ? 'warn' : ''}>{client.openOrders}</strong></div>
                <div><span>Dug</span><strong className={Number(client.outstanding) > 0 ? 'danger' : ''}>{money(client.outstanding)}</strong></div>
              </div>
              <div className="client-card-foot">
                <span>{client.lastOrderAt ? `Poslednji nalog ${relative(client.lastOrderAt)}` : 'Još nema naloga'}</span>
                <span className="card-link">Otvori <ArrowUpRight size={14} /></span>
              </div>
            </article>
          ))}
        </div>
      )}

      <NewClientModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(client: any) => {
          setCreateOpen(false);
          success('Klijent je dodat.', client.name);
          navigate(`/app/klijenti/${client.id}`);
        }}
      />
    </div>
  );
}

export function NewClientModal({ open, onClose, onCreated }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '', type: 'COMPANY', taxId: '', email: '', phone: '', address: '', city: '', notes: '', status: 'ACTIVE',
  });

  useEffect(() => {
    if (open) setForm({ name: '', type: 'COMPANY', taxId: '', email: '', phone: '', address: '', city: '', notes: '', status: 'ACTIVE' });
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      const client = await api('/api/clients', { method: 'POST', body: form });
      onCreated(client);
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
      title="Novi klijent"
      subtitle="Dodajte firmu ili fizičko lice u evidenciju."
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.name.trim().length < 2}>Dodaj klijenta</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv klijenta" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="npr. Hotel Park d.o.o." />
        </Field>
        <Field label="Tip">
          <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
            <option value="COMPANY">Firma</option>
            <option value="INDIVIDUAL">Fizičko lice</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
            <option value="ACTIVE">Aktivan</option>
            <option value="PROSPECT">Potencijalni</option>
            <option value="INACTIVE">Neaktivan</option>
          </Select>
        </Field>
        <Field label="PIB / matični broj">
          <Input value={form.taxId} onChange={(event) => setForm({ ...form, taxId: event.target.value })} />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Grad">
          <Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
        </Field>
        <Field label="Adresa" className="span-2">
          <Input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
        </Field>
        <Field label="Napomena" className="span-2">
          <Textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Posebni uslovi, kontakti, istorija saradnje…" />
        </Field>
      </div>
    </Modal>
  );
}
