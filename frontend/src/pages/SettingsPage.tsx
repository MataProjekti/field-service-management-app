import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  History,
  KeyRound,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, Kv, Loading, Modal, PageHeader, Progress, Select, Tabs, Textarea,
} from '../components/ui';
import { date, dateTime, label, money, num, relative } from '../lib/format';

const TABS = [
  { id: 'kompanija', label: 'Kompanija' },
  { id: 'poslovnice', label: 'Poslovnice' },
  { id: 'tim', label: 'Tim i pristup' },
  { id: 'delovi', label: 'Magacin' },
  { id: 'pretplata', label: 'Pretplata' },
  { id: 'revizija', label: 'Revizija' },
];

const PLAN_ORDER = ['STARTER', 'PROFESSIONAL', 'BUSINESS'];

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const { company, setCompany } = useAuth();
  const { success, error } = useToast();
  const tab = params.get('tab') ?? 'kompanija';

  const [settings, setSettings] = useState<{ company: any; plans: any[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api<{ company: any; plans: any[] }>('/api/settings')
      .then(setSettings)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const switchTab = (next: string) => {
    const search = new URLSearchParams(params);
    search.set('tab', next);
    setParams(search, { replace: true });
  };

  const plan = settings?.plans.find((item) => item.id === settings.company?.plan) ?? null;

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Konfiguracija"
        title="Podešavanja"
        description="Podaci kompanije, poslovnice, tim, magacin i pretplata na jednom mestu."
      />

      <Tabs tabs={TABS} active={tab} onChange={switchTab} />

      {loading && !settings ? (
        <Loading text="Učitavam podešavanja…" />
      ) : !settings ? (
        <EmptyState title="Podešavanja nisu dostupna" message="Pokušajte ponovo za koji trenutak." />
      ) : (
        <div className="settings-body">
          {tab === 'kompanija' && (
            <CompanyTab
              company={settings.company}
              onSaved={(updated) => {
                setSettings({ ...settings, company: updated });
                setCompany({ ...(company as any), ...updated });
                success('Podaci kompanije su sačuvani.');
              }}
            />
          )}
          {tab === 'poslovnice' && <BranchesTab plan={plan} />}
          {tab === 'tim' && <TeamTab onChanged={load} />}
          {tab === 'delovi' && <PartsTab />}
          {tab === 'pretplata' && (
            <SubscriptionTab company={settings.company} plans={settings.plans} plan={plan} onChanged={load} />
          )}
          {tab === 'revizija' && <AuditTab />}
        </div>
      )}
    </div>
  );
}

function CompanyTab({ company, onSaved }: { company: any; onSaved: (company: any) => void }) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: company.name ?? '',
    legalName: company.legalName ?? '',
    taxId: company.taxId ?? '',
    email: company.email ?? '',
    billingEmail: company.billingEmail ?? '',
    phone: company.phone ?? '',
    address: company.address ?? '',
    city: company.city ?? '',
    website: company.website ?? '',
    bankName: company.bankName ?? '',
    bankAccount: company.bankAccount ?? '',
    taxRate: String(company.taxRate ?? 20),
    invoicePrefix: company.invoicePrefix ?? 'FA',
    primaryColor: company.primaryColor ?? '#0f766e',
  });

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    setBusy(true);
    try {
      const updated = await api('/api/settings', {
        method: 'PATCH',
        body: { ...form, taxRate: Number(form.taxRate) },
      });
      onSaved(updated);
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-grid">
      <Card title="Identitet kompanije" subtitle="Podaci se koriste na fakturama, izveštajima i u portalu.">
        <div className="form-grid">
          <Field label="Naziv brenda" className="span-2">
            <Input value={form.name} onChange={(event) => set('name', event.target.value)} />
          </Field>
          <Field label="Pravni naziv" className="span-2">
            <Input value={form.legalName} onChange={(event) => set('legalName', event.target.value)} />
          </Field>
          <Field label="PIB">
            <Input value={form.taxId} onChange={(event) => set('taxId', event.target.value)} />
          </Field>
          <Field label="Website">
            <Input value={form.website} onChange={(event) => set('website', event.target.value)} placeholder="planservis247.rs" />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(event) => set('email', event.target.value)} />
          </Field>
          <Field label="Email za fakture">
            <Input type="email" value={form.billingEmail} onChange={(event) => set('billingEmail', event.target.value)} />
          </Field>
          <Field label="Telefon">
            <Input value={form.phone} onChange={(event) => set('phone', event.target.value)} />
          </Field>
          <Field label="Grad">
            <Input value={form.city} onChange={(event) => set('city', event.target.value)} />
          </Field>
          <Field label="Adresa" className="span-2">
            <Input value={form.address} onChange={(event) => set('address', event.target.value)} />
          </Field>
        </div>
      </Card>

      <div className="settings-side">
        <Card title="Fakturisanje" subtitle="Podrazumevane vrednosti za nove fakture.">
          <div className="form-grid">
            <Field label="PDV stopa (%)">
              <Input type="number" min="0" max="100" value={form.taxRate} onChange={(event) => set('taxRate', event.target.value)} />
            </Field>
            <Field label="Prefiks fakture">
              <Input value={form.invoicePrefix} onChange={(event) => set('invoicePrefix', event.target.value)} maxLength={10} />
            </Field>
            <Field label="Banka" className="span-2">
              <Input value={form.bankName} onChange={(event) => set('bankName', event.target.value)} />
            </Field>
            <Field label="Tekući račun" className="span-2">
              <Input value={form.bankAccount} onChange={(event) => set('bankAccount', event.target.value)} />
            </Field>
            <Field label="Boja brenda">
              <div className="color-input">
                <input type="color" value={form.primaryColor} onChange={(event) => set('primaryColor', event.target.value)} />
                <Input value={form.primaryColor} onChange={(event) => set('primaryColor', event.target.value)} />
              </div>
            </Field>
          </div>
          <div className="form-actions">
            <Button loading={busy} onClick={submit}>Sačuvaj podešavanja</Button>
          </div>
        </Card>

        <Card title="Kako se podaci koriste">
          <ul className="info-list">
            <li><CheckCircle2 size={15} /> Pravni naziv, PIB i adresa idu na svaku fakturu.</li>
            <li><CheckCircle2 size={15} /> Banka i račun se prikazuju u podacima za plaćanje.</li>
            <li><CheckCircle2 size={15} /> PDV stopa se primenjuje na nove fakture.</li>
            <li><CheckCircle2 size={15} /> Prefiks određuje numeraciju faktura.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function BranchesTab({ plan }: { plan: any }) {
  const { success, error } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ open: boolean; branch?: any }>({ open: false });

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>('/api/branches')
      .then((data) => setItems(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !items) return <Loading text="Učitavam poslovnice…" />;
  if (!items) return <EmptyState title="Poslovnice nisu dostupne" message="Pokušajte ponovo." />;

  const limit = plan?.branchLimit ?? 1;
  const atLimit = items.length >= limit;

  return (
    <div className="settings-stack">
      <Card
        title="Poslovnice"
        subtitle={`${items.length} od ${limit} dozvoljenih na paketu ${plan?.name ?? '—'}`}
        actions={
          <Button size="sm" icon={<Plus size={15} />} disabled={atLimit} onClick={() => setModal({ open: true })}>
            Nova poslovnica
          </Button>
        }
        padded={false}
      >
        <div className="branch-grid">
          {items.map((branch) => (
            <article key={branch.id} className="branch-card">
              <div className="branch-card-head">
                <span className="branch-icon"><Building2 size={19} /></span>
                <div>
                  <strong>{branch.name}</strong>
                  <span>{branch.city || 'Grad nije unet'}</span>
                </div>
                <Badge value={branch.active ? 'ACTIVE' : 'INACTIVE'} />
              </div>
              <div className="branch-facts">
                <div><span>Tehničari</span><strong>{branch.technicianCount ?? branch.technician_count ?? 0}</strong></div>
                <div><span>Otvoreni nalozi</span><strong>{branch.openOrders ?? branch.open_orders ?? 0}</strong></div>
              </div>
              <div className="branch-contact">
                {branch.address && <span><MapPin size={13} /> {branch.address}</span>}
                {branch.phone && <span><Phone size={13} /> {branch.phone}</span>}
                {branch.email && <span><Mail size={13} /> {branch.email}</span>}
                {branch.managerName && <span><Users size={13} /> {branch.managerName}</span>}
              </div>
              <div className="branch-card-foot">
                <span className="muted small">Dodata {date(branch.createdAt)}</span>
                <Button size="sm" variant="secondary" onClick={() => setModal({ open: true, branch })}>Izmeni</Button>
              </div>
            </article>
          ))}
          {!atLimit && (
            <button type="button" className="branch-add" onClick={() => setModal({ open: true })}>
              <Plus size={20} />
              <strong>Dodaj poslovnicu</strong>
              <span>Novi grad ili tim</span>
            </button>
          )}
        </div>
        {atLimit && (
          <div className="plan-limit-note">
            <Sparkles size={16} /> Dostigli ste limit poslovnica za paket {plan?.name}. Nadogradite paket za dodatne lokacije.
          </div>
        )}
      </Card>

      <BranchModal
        open={modal.open}
        branch={modal.branch}
        onClose={() => setModal({ open: false })}
        onSaved={() => {
          setModal({ open: false });
          success(modal.branch ? 'Poslovnica je ažurirana.' : 'Poslovnica je dodata.');
          load();
        }}
      />
    </div>
  );
}

function BranchModal({ open, branch, onClose, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '', address: '', city: '', phone: '', email: '', managerName: '', active: true,
  });

  useEffect(() => {
    if (!open) return;
    setForm({
      name: branch?.name ?? '',
      address: branch?.address ?? '',
      city: branch?.city ?? '',
      phone: branch?.phone ?? '',
      email: branch?.email ?? '',
      managerName: branch?.managerName ?? branch?.manager_name ?? '',
      active: branch ? Boolean(branch.active) : true,
    });
  }, [open, branch]);

  const submit = async () => {
    setBusy(true);
    try {
      if (branch) await api(`/api/branches/${branch.id}`, { method: 'PATCH', body: form });
      else await api('/api/branches', { method: 'POST', body: form });
      onSaved();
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
      title={branch ? 'Izmena poslovnice' : 'Nova poslovnica'}
      subtitle="Poslovnica povezuje tim, opremu i naloge po gradu."
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.name.trim().length < 2}>{branch ? 'Sačuvaj izmene' : 'Dodaj poslovnicu'}</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv poslovnice" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="npr. Beograd — Novi Beograd" />
        </Field>
        <Field label="Adresa">
          <Input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
        </Field>
        <Field label="Grad">
          <Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="Šef poslovnice" className="span-2">
          <Input value={form.managerName} onChange={(event) => setForm({ ...form, managerName: event.target.value })} />
        </Field>
        <label className="check span-2">
          <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
          <span><strong>Aktivna poslovnica</strong><small>Neaktivne poslovnice se ne nude pri dodeli naloga.</small></span>
        </label>
      </div>
    </Modal>
  );
}

function TeamTab({ onChanged }: { onChanged: () => void }) {
  const { success, error } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [reset, setReset] = useState<any>(null);

  const load = () => {
    setLoading(true);
    Promise.all([api<{ items: any[] }>('/api/team'), api<{ items: any[] }>('/api/clients?limit=200')])
      .then(([team, clientData]) => {
        setItems(team.items);
        setClients(clientData.items);
      })
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleActive = async (user: any) => {
    try {
      await api(`/api/team/${user.id}`, { method: 'PATCH', body: { active: !user.active } });
      success(user.active ? 'Pristup je deaktiviran.' : 'Pristup je aktiviran.');
      load();
      onChanged();
    } catch (err: any) {
      error(err.message);
    }
  };

  if (loading && !items) return <Loading text="Učitavam tim…" />;
  if (!items) return <EmptyState title="Tim nije dostupan" message="Pokušajte ponovo." />;

  const staff = items.filter((user) => user.role !== 'CLIENT');
  const portalUsers = items.filter((user) => user.role === 'CLIENT');

  return (
    <div className="settings-stack">
      <Card
        title="Interni tim"
        subtitle={`${staff.length} korisnika sa pristupom operativi`}
        actions={<Button size="sm" icon={<UserPlus size={15} />} onClick={() => setAddOpen(true)}>Dodaj člana</Button>}
        padded={false}
      >
        <div className="table-wrap">
          <table className="data-table team-table">
            <thead><tr><th>Korisnik</th><th>Uloga</th><th>Telefon</th><th>Zadnja prijava</th><th>Status</th><th /></tr></thead>
            <tbody>
              {staff.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="user-cell">
                      <Avatar name={user.fullName} color={user.avatarColor} size={34} />
                      <div><strong>{user.fullName}</strong><small>{user.email}</small></div>
                    </div>
                  </td>
                  <td><Badge value={user.role} /></td>
                  <td>{user.phone || '—'}</td>
                  <td>{user.lastLoginAt ? relative(user.lastLoginAt) : 'Nikad'}</td>
                  <td><Badge value={user.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="row-actions">
                    <button type="button" title="Izmeni" onClick={() => setEdit(user)}><ClipboardList size={15} /></button>
                    <button type="button" title="Promeni lozinku" onClick={() => setReset(user)}><KeyRound size={15} /></button>
                    <button type="button" title={user.active ? 'Deaktiviraj' : 'Aktiviraj'} onClick={() => toggleActive(user)}>
                      <ShieldCheck size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-foot">
          <span className="table-hint">Tehničari dobijaju pristup kroz karticu tehničara, a klijenti kroz klijentski portal.</span>
        </div>
      </Card>

      <Card title="Klijentski nalozi" subtitle={`${portalUsers.length} korisnika sa pristupom portalu`} padded={false}>
        {portalUsers.length === 0 ? (
          <div className="inline-empty"><Users size={22} /><p>Još nema klijentskih naloga.</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table compact">
              <thead><tr><th>Korisnik</th><th>Klijent</th><th>Email</th><th>Status</th><th /></tr></thead>
              <tbody>
                {portalUsers.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.fullName}</strong></td>
                    <td>{user.clientName ?? '—'}</td>
                    <td>{user.email}</td>
                    <td><Badge value={user.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td className="row-actions">
                      <button type="button" title="Promeni lozinku" onClick={() => setReset(user)}><KeyRound size={15} /></button>
                      <button type="button" title={user.active ? 'Deaktiviraj' : 'Aktiviraj'} onClick={() => toggleActive(user)}><ShieldCheck size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <AddTeamModal
        open={addOpen}
        clients={clients}
        onClose={() => setAddOpen(false)}
        onSaved={() => {
          setAddOpen(false);
          success('Član tima je dodat.');
          load();
          onChanged();
        }}
      />
      <EditTeamModal
        user={edit}
        onClose={() => setEdit(null)}
        onSaved={() => {
          setEdit(null);
          success('Podaci korisnika su sačuvani.');
          load();
        }}
      />
      <ResetPasswordModal
        user={reset}
        onClose={() => setReset(null)}
        onSaved={() => {
          setReset(null);
          success('Lozinka je promenjena.');
        }}
      />
    </div>
  );
}

function AddTeamModal({ open, clients, onClose, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', role: 'DISPATCHER', password: '', clientId: '' });

  useEffect(() => {
    if (open) setForm({ fullName: '', email: '', phone: '', role: 'DISPATCHER', password: '', clientId: '' });
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      await api('/api/team', {
        method: 'POST',
        body: {
          ...form,
          clientId: form.role === 'CLIENT' && form.clientId ? Number(form.clientId) : null,
        },
      });
      onSaved();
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
      title="Novi član tima"
      subtitle="Dispečeri upravljaju nalogima, administratori imaju pun pristup."
      width={620}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.fullName.length < 2 || form.password.length < 6 || !form.email}>Dodaj člana</Button></>}
    >
      <div className="form-grid">
        <Field label="Ime i prezime" className="span-2">
          <Input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Uloga">
          <Select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            <option value="DISPATCHER">Dispečer</option>
            <option value="ADMIN">Administrator</option>
            <option value="CLIENT">Klijentski portal</option>
          </Select>
        </Field>
        <Field label="Početna lozinka" hint="Najmanje 6 karaktera.">
          <Input value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        </Field>
        {form.role === 'CLIENT' && (
          <Field label="Povezani klijent" className="span-2">
            <Select value={form.clientId} onChange={(event) => setForm({ ...form, clientId: event.target.value })}>
              <option value="">Izaberite klijenta</option>
              {clients.map((client: any) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </Select>
          </Field>
        )}
        <div className="span-2 note-box">
          <strong>Tehničari:</strong> pristup terenskom režimu se kreira iz kartice tehničara, gde se bira i lični email.
        </div>
      </div>
    </Modal>
  );
}

function EditTeamModal({ user, onClose, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', role: 'DISPATCHER', active: true });

  useEffect(() => {
    if (user) {
      setForm({
        fullName: user.fullName ?? '',
        phone: user.phone ?? '',
        role: user.role ?? 'DISPATCHER',
        active: Boolean(user.active),
      });
    }
  }, [user]);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/team/${user.id}`, { method: 'PATCH', body: form });
      onSaved();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title="Izmena korisnika"
      subtitle={user?.email}
      width={520}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit}>Sačuvaj izmene</Button></>}
    >
      <div className="form-grid">
        <Field label="Ime i prezime" className="span-2">
          <Input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Uloga">
          <Select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            <option value="ADMIN">Administrator</option>
            <option value="DISPATCHER">Dispečer</option>
            <option value="TECHNICIAN">Tehničar</option>
            <option value="CLIENT">Klijent</option>
          </Select>
        </Field>
        <label className="check span-2">
          <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
          <span><strong>Aktivan nalog</strong><small>Deaktiviran korisnik ne može da se prijavi.</small></span>
        </label>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  useEffect(() => {
    if (user) {
      setPassword('');
      setConfirm('');
    }
  }, [user]);

  const submit = async () => {
    if (password !== confirm) {
      error('Lozinke se ne poklapaju.');
      return;
    }
    setBusy(true);
    try {
      await api(`/api/team/${user.id}`, { method: 'PATCH', body: { password } });
      onSaved();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title="Promena lozinke"
      subtitle={user?.email}
      width={480}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={password.length < 6 || confirm.length < 6}>Promeni lozinku</Button></>}
    >
      <div className="form-grid">
        <Field label="Nova lozinka" className="span-2">
          <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <Field label="Potvrdi lozinku" className="span-2" error={confirm && confirm !== password ? 'Lozinke se ne poklapaju.' : undefined}>
          <Input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </Field>
        <div className="span-2 note-box">Korisnik će morati da koristi novu lozinku pri sledećoj prijavi.</div>
      </div>
    </Modal>
  );
}

function PartsTab() {
  const { success, error } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{ open: boolean; part?: any }>({ open: false });

  const load = () => {
    setLoading(true);
    api<{ items: any[] }>(`/api/parts${qs({ q: search })}`)
      .then((data) => setItems(data.items))
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [search]);

  const stats = useMemo(() => {
    const rows = items ?? [];
    return {
      total: rows.length,
      low: rows.filter((part) => part.lowStock ?? part.low_stock).length,
      value: rows.reduce((sum, part) => sum + Number(part.stock) * Number(part.costPrice ?? part.cost_price), 0),
    };
  }, [items]);

  if (loading && !items) return <Loading text="Učitavam magacin…" />;

  return (
    <div className="settings-stack">
      <div className="parts-kpis">
        <Card><span className="team-kpi-icon teal"><Package size={18} /></span><div><span>Artikala</span><strong>{stats.total}</strong></div></Card>
        <Card><span className="team-kpi-icon rose"><Truck size={18} /></span><div><span>Niske zalihe</span><strong>{stats.low}</strong></div></Card>
        <Card><span className="team-kpi-icon blue"><CreditCard size={18} /></span><div><span>Vrednost magacina</span><strong>{money(stats.value)}</strong></div></Card>
      </div>

      <Card
        title="Magacin delova"
        subtitle="Stanje se automatski umanjuje kada tehničar doda deo na nalog."
        actions={<Button size="sm" icon={<Plus size={15} />} onClick={() => setModal({ open: true })}>Novi deo</Button>}
        padded={false}
      >
        <div className="filter-row parts-filter">
          <div className="search-field">
            <Search size={17} />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Naziv ili šifra dela…" />
          </div>
        </div>
        {!items || items.length === 0 ? (
          <div className="inline-empty"><Package size={22} /><p>Nema delova u magacinu.</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table parts-table">
              <thead><tr><th>Deo</th><th>Šifra</th><th>Kategorija</th><th className="right">Stanje</th><th className="right">Min.</th><th className="right">Nabavna</th><th className="right">Prodajna</th><th>Status</th><th /></tr></thead>
              <tbody>
                {items.map((part) => {
                  const low = part.lowStock ?? part.low_stock;
                  return (
                    <tr key={part.id}>
                      <td><strong>{part.name}</strong></td>
                      <td><span className="mono">{part.sku || '—'}</span></td>
                      <td><Badge value={part.category} /></td>
                      <td className="right"><strong>{num(part.stock)}</strong></td>
                      <td className="right muted">{num(part.minStock ?? part.min_stock)}</td>
                      <td className="right">{money(part.costPrice ?? part.cost_price)}</td>
                      <td className="right"><strong>{money(part.unitPrice ?? part.unit_price)}</strong></td>
                      <td>{low ? <Badge value="LOW">Niska zaliha</Badge> : <Badge value="ACTIVE">OK</Badge>}</td>
                      <td className="row-actions"><button type="button" title="Izmeni" onClick={() => setModal({ open: true, part })}><Plus size={15} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <PartModal
        open={modal.open}
        part={modal.part}
        onClose={() => setModal({ open: false })}
        onSaved={() => {
          setModal({ open: false });
          success(modal.part ? 'Deo je ažuriran.' : 'Deo je dodat u magacin.');
          load();
        }}
      />
    </div>
  );
}

function PartModal({ open, part, onClose, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '', sku: '', category: 'OTHER', stock: '0', minStock: '0', unitPrice: '0', costPrice: '0',
  });

  useEffect(() => {
    if (!open) return;
    setForm({
      name: part?.name ?? '',
      sku: part?.sku ?? '',
      category: part?.category ?? 'OTHER',
      stock: String(part?.stock ?? 0),
      minStock: String(part?.minStock ?? part?.min_stock ?? 0),
      unitPrice: String(part?.unitPrice ?? part?.unit_price ?? 0),
      costPrice: String(part?.costPrice ?? part?.cost_price ?? 0),
    });
  }, [open, part]);

  const submit = async () => {
    setBusy(true);
    try {
      const body = {
        name: form.name,
        sku: form.sku,
        category: form.category,
        stock: Number(form.stock) || 0,
        minStock: Number(form.minStock) || 0,
        unitPrice: Number(form.unitPrice) || 0,
        costPrice: Number(form.costPrice) || 0,
      };
      if (part) await api(`/api/parts/${part.id}`, { method: 'PATCH', body });
      else await api('/api/parts', { method: 'POST', body });
      onSaved();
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
      title={part ? 'Izmena dela' : 'Novi deo'}
      subtitle="Vodi se stanje, minimalna zaliha i cene."
      width={620}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.name.trim().length < 2}>{part ? 'Sačuvaj izmene' : 'Dodaj deo'}</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv dela" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="npr. Filter za klimu 60x60" />
        </Field>
        <Field label="Šifra / SKU">
          <Input value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} />
        </Field>
        <Field label="Kategorija">
          <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'].map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </Select>
        </Field>
        <Field label="Stanje">
          <Input type="number" min="0" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} />
        </Field>
        <Field label="Minimalna zaliha">
          <Input type="number" min="0" value={form.minStock} onChange={(event) => setForm({ ...form, minStock: event.target.value })} />
        </Field>
        <Field label="Nabavna cena (RSD)">
          <Input type="number" min="0" value={form.costPrice} onChange={(event) => setForm({ ...form, costPrice: event.target.value })} />
        </Field>
        <Field label="Prodajna cena (RSD)">
          <Input type="number" min="0" value={form.unitPrice} onChange={(event) => setForm({ ...form, unitPrice: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function SubscriptionTab({ company, plans, plan, onChanged }: any) {
  const { success, error } = useToast();
  const [modal, setModal] = useState<any>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const request = async () => {
    setBusy(true);
    try {
      await api('/api/subscription/request', { method: 'POST', body: { plan: modal.id, note } });
      success('Zahtev je poslat. Kontaktiraćemo vas radi aktivacije paketa.');
      setModal(null);
      setNote('');
      onChanged();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-stack">
      <Card className="subscription-current">
        <div className="subscription-current-main">
          <span className="team-kpi-icon teal"><ShieldCheck size={20} /></span>
          <div>
            <span className="eyebrow">Trenutni paket</span>
            <h2>{plan?.name ?? company?.plan}</h2>
            <p>{plan?.tagline ?? 'Aktivan paket za vaš servisni tim.'}</p>
          </div>
        </div>
        <div className="subscription-current-meta">
          <div><span>Status</span><Badge value={company?.subscriptionStatus ?? 'ACTIVE'} /></div>
          <div><span>Cena</span><strong>{plan ? `€${plan.priceMonthly} / mesec` : '—'}</strong></div>
          <div><span>Tehničari</span><strong>do {plan?.technicianLimit ?? '—'}</strong></div>
          <div><span>Poslovnice</span><strong>do {plan?.branchLimit ?? '—'}</strong></div>
        </div>
        <div className="subscription-billing-note">
          <CreditCard size={15} /> Naplata karticom još nije povezana. Promena paketa se potvrđuje kroz zahtev.
        </div>
      </Card>

      <div className="plan-grid">
        {[...plans].sort((a: any, b: any) => PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id)).map((item: any) => {
          const current = item.id === company?.plan;
          return (
            <article key={item.id} className={`plan-card ${current ? 'current' : ''} ${item.popular ? 'popular' : ''}`}>
              {item.popular && <span className="plan-badge">Najpopularniji</span>}
              <header>
                <h3>{item.name}</h3>
                <p>{item.tagline}</p>
                <div className="plan-price"><strong>€{item.priceMonthly}</strong><span>/ mesec</span></div>
                <small>ili €{item.priceYearly} godišnje</small>
              </header>
              <ul>
                {item.features.map((feature: string) => (
                  <li key={feature}><CheckCircle2 size={14} /> {feature}</li>
                ))}
              </ul>
              {current ? (
                <Button variant="secondary" disabled>Trenutni paket</Button>
              ) : (
                <Button onClick={() => { setModal(item); setNote(''); }}>
                  {PLAN_ORDER.indexOf(item.id) > PLAN_ORDER.indexOf(company?.plan) ? 'Nadogradi paket' : 'Promeni paket'}
                </Button>
              )}
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={`Zahtev za paket ${modal?.name ?? ''}`}
        subtitle="Bez plaćanja karticom — naš tim potvrđuje aktivaciju."
        width={520}
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Otkaži</Button><Button loading={busy} onClick={request}>Pošalji zahtev</Button></>}
      >
        <div className="form-grid">
          <div className="span-2 plan-request-summary">
            <strong>€{modal?.priceMonthly} / mesec</strong>
            <span>{modal?.technicianLimit} tehničara · {modal?.branchLimit} poslovnica</span>
          </div>
          <Field label="Napomena (opciono)" className="span-2">
            <Textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="npr. Potrebna nam je migracija podataka i obuka tima." />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'Kreirano',
  UPDATE: 'Izmena',
  ASSIGN: 'Dodela',
  COMPLETE: 'Završeno',
  CREATE_REQUEST: 'Zahtev',
  ADD_PART: 'Deo dodat',
  REMOVE_PART: 'Deo uklonjen',
  UPLOAD_PHOTO: 'Fotografija',
  DELETE_PHOTO: 'Fotografija uklonjena',
  SIGN: 'Potpis',
  UPDATE_PROFILE: 'Profil',
  REQUEST_PLAN: 'Paket',
};

function AuditTab() {
  const { error } = useToast();
  const [data, setData] = useState<{ items: any[]; total: number; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');

  const load = () => {
    setLoading(true);
    api<any>(`/api/audit${qs({ page, limit: 25, q: search, action })}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [page, search, action]);

  const pages = data ? Math.max(1, Math.ceil(data.total / 25)) : 1;

  return (
    <Card
      title="Revizorski dnevnik"
      subtitle={data ? `${data.total} zabeleženih aktivnosti` : 'Sve izmene u sistemu'}
      padded={false}
    >
      <div className="filter-row audit-filter">
        <div className="search-field">
          <Search size={17} />
          <Input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Korisnik, entitet ili akcija…" />
        </div>
        <div className="filter-selects">
          <Select value={action} onChange={(event) => { setPage(1); setAction(event.target.value); }}>
            <option value="">Sve akcije</option>
            {Object.keys(ACTION_LABELS).map((key) => <option key={key} value={key}>{ACTION_LABELS[key]}</option>)}
          </Select>
        </div>
      </div>

      {loading && !data ? (
        <Loading text="Učitavam reviziju…" />
      ) : !data || data.items.length === 0 ? (
        <div className="inline-empty"><History size={22} /><p>Nema zapisa za izabrane filtere.</p></div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table audit-table">
              <thead><tr><th>Vreme</th><th>Korisnik</th><th>Akcija</th><th>Entitet</th><th>Detalji</th></tr></thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.id}>
                    <td className="nowrap">{dateTime(row.createdAt)}</td>
                    <td><strong>{row.actorName ?? 'Sistem'}</strong></td>
                    <td><span className="audit-action">{ACTION_LABELS[row.action] ?? row.action}</span></td>
                    <td><span className="mono">{row.entity}{row.entityId ? ` #${row.entityId}` : ''}</span></td>
                    <td className="audit-details">{formatDetails(row.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} icon={<ChevronLeft size={15} />}>Prethodna</Button>
            <span>Strana {page} od {pages}</span>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Sledeća <ChevronRight size={15} /></Button>
          </div>
        </>
      )}
    </Card>
  );
}

function formatDetails(details: any) {
  if (!details) return '—';
  let value = details;
  if (typeof details === 'string') {
    try { value = JSON.parse(details); } catch { return details; }
  }
  if (typeof value !== 'object') return String(value);
  return Object.entries(value)
    .filter(([, entry]) => entry !== null && entry !== undefined && entry !== '')
    .slice(0, 3)
    .map(([key, entry]) => `${key}: ${typeof entry === 'object' ? JSON.stringify(entry) : entry}`)
    .join(' · ') || '—';
}
