import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  KeyRound,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Star,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import {
  Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Kv, Loading, Modal, PageHeader, Progress, Select,
} from '../components/ui';
import { dateTime, label, money, num } from '../lib/format';

const SKILLS = ['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'];
const COLORS = ['#0f766e', '#0891b2', '#7c3aed', '#d97706', '#be123c', '#2563eb', '#4d7c0f'];

export function TechniciansPage() {
  const { success, error } = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      api<{ items: any[] }>('/api/technicians'),
      api<{ items: any[] }>('/api/branches'),
    ])
      .then(([techData, branchData]) => {
        setItems(techData.items);
        setBranches(branchData.items);
      })
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !items) return <Loading text="Učitavam tehničare…" />;
  if (!items) return <ErrorState message="Tehničari nisu dostupni." onRetry={load} />;

  const active = items.filter((tech) => tech.active);
  const available = items.filter((tech) => tech.available && tech.active);
  const avgCompleted = active.length
    ? Math.round(active.reduce((sum, tech) => sum + Number(tech.completed30d ?? 0), 0) / active.length)
    : 0;
  const busy = items.reduce((sum, tech) => sum + Number(tech.openOrders ?? 0), 0);

  return (
    <div className="page technicians-page">
      <PageHeader
        eyebrow="Evidencija"
        title="Tehničari"
        description={`${active.length} aktivnih · ${available.length} dostupno · ${busy} otvorenih naloga u timu`}
        actions={<Button icon={<UserPlus size={17} />} onClick={() => setCreateOpen(true)}>Novi tehničar</Button>}
      />

      <div className="team-kpis">
        <Card><span className="team-kpi-icon teal"><Users size={19} /></span><div><span>Aktivni tim</span><strong>{active.length}</strong></div></Card>
        <Card><span className="team-kpi-icon green"><BadgeCheck size={19} /></span><div><span>Dostupni danas</span><strong>{available.length}</strong></div></Card>
        <Card><span className="team-kpi-icon blue"><CheckCircle2 size={19} /></span><div><span>Završeno / 30 dana</span><strong>{active.reduce((sum, tech) => sum + Number(tech.completed30d ?? 0), 0)}</strong></div></Card>
        <Card><span className="team-kpi-icon amber"><Clock3 size={19} /></span><div><span>Prosečno po tehničaru</span><strong>{avgCompleted}</strong></div></Card>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Wrench size={24} />}
          title="Nema tehničara"
          message="Dodajte prvog tehničara i dodelite mu veštine i poslovnicu."
          action={<Button size="sm" icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>Dodaj tehničara</Button>}
        />
      ) : (
        <div className="technician-grid">
          {items.map((tech) => {
            const utilization = Math.min(100, Math.round((Number(tech.openOrders ?? 0) / 5) * 100));
            return (
              <article key={tech.id} className={`technician-card ${tech.active ? '' : 'inactive'}`}>
                <div className="technician-card-top">
                  <Avatar name={tech.fullName} color={tech.color} size={52} />
                  <div className="technician-card-name">
                    <strong>{tech.fullName}</strong>
                    <span>{tech.branchName ?? 'Bez poslovnice'} · {tech.homeCity ?? 'Grad nije unet'}</span>
                    <div className="technician-badges">
                      <span className={`availability ${tech.available ? 'on' : 'off'}`}>{tech.available ? 'Dostupan' : 'Odsutan'}</span>
                      {!tech.active && <Badge value="INACTIVE" />}
                    </div>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setEdit(tech)} title="Izmeni"><Pencil size={16} /></button>
                </div>

                <div className="technician-contact">
                  {tech.email && <span><Mail size={13} /> {tech.email}</span>}
                  {tech.phone && <span><Phone size={13} /> {tech.phone}</span>}
                </div>

                <div className="skill-chips">
                  {(tech.skills ?? []).map((skill: string) => (
                    <span key={skill} className="skill-chip">{label(skill)}</span>
                  ))}
                  {(tech.skills ?? []).length === 0 && <span className="muted small">Bez unetih veština</span>}
                </div>

                <div className="technician-metrics">
                  <div><span>Otvoreno</span><strong>{tech.openOrders}</strong></div>
                  <div><span>Danas</span><strong>{tech.todayOrders}</strong></div>
                  <div><span>30 dana</span><strong>{tech.completed30d}</strong></div>
                  <div><span>Sati</span><strong>{num(tech.hours30d, 0)}</strong></div>
                </div>

                <div className="technician-util">
                  <div className="technician-util-head"><span>Opterećenje</span><strong>{utilization}%</strong></div>
                  <Progress value={utilization} tone={tech.color} />
                </div>

                <div className="technician-card-foot">
                  <span className="technician-rate">{tech.hourlyRate ? `${money(tech.hourlyRate)}/h` : 'Satnica nije uneta'}</span>
                  <Button size="sm" variant="secondary" onClick={() => setDetailId(tech.id)}>Karton</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <TechnicianForm
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        branches={branches}
        onSaved={() => {
          setCreateOpen(false);
          success('Tehničar je dodat u tim.');
          load();
        }}
      />
      <TechnicianForm
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        tech={edit}
        branches={branches}
        onSaved={() => {
          setEdit(null);
          success('Podaci tehničara su ažurirani.');
          load();
        }}
      />
      <TechnicianDetail
        id={detailId}
        onClose={() => setDetailId(null)}
        onRefresh={load}
        onEdit={(tech: any) => { setDetailId(null); setEdit(tech); }}
      />
    </div>
  );
}

function TechnicianForm({ open, onClose, tech, branches, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', skills: [] as string[], homeCity: '', branchId: '',
    available: true, hourlyRate: '', color: COLORS[0], active: true,
  });

  useEffect(() => {
    if (!open) return;
    if (tech) {
      setForm({
        fullName: tech.fullName ?? '',
        email: tech.email ?? '',
        phone: tech.phone ?? '',
        skills: tech.skills ?? [],
        homeCity: tech.homeCity ?? '',
        branchId: tech.branchId ? String(tech.branchId) : '',
        available: Boolean(tech.available),
        hourlyRate: String(tech.hourlyRate ?? ''),
        color: tech.color ?? COLORS[0],
        active: Boolean(tech.active),
      });
    } else {
      setForm({
        fullName: '', email: '', phone: '', skills: [], homeCity: '', branchId: '',
        available: true, hourlyRate: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], active: true,
      });
    }
  }, [open, tech]);

  const toggleSkill = (skill: string) => {
    setForm((current) => ({
      ...current,
      skills: current.skills.includes(skill)
        ? current.skills.filter((value) => value !== skill)
        : [...current.skills, skill],
    }));
  };

  const submit = async () => {
    setBusy(true);
    try {
      const body = {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        skills: form.skills,
        homeCity: form.homeCity,
        branchId: form.branchId ? Number(form.branchId) : null,
        available: form.available,
        hourlyRate: Number(form.hourlyRate) || 0,
        color: form.color,
        active: form.active,
      };
      if (tech) await api(`/api/technicians/${tech.id}`, { method: 'PATCH', body });
      else await api('/api/technicians', { method: 'POST', body });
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
      title={tech ? 'Izmena tehničara' : 'Novi tehničar'}
      subtitle="Veštine i lokacija se koriste za automatsku dodelu naloga."
      width={680}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.fullName.trim().length < 2}>{tech ? 'Sačuvaj izmene' : 'Dodaj tehničara'}</Button></>}
    >
      <div className="form-grid">
        <Field label="Ime i prezime" className="span-2">
          <Input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="npr. Milan Đorđević" />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="Telefon">
          <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Grad">
          <Input value={form.homeCity} onChange={(event) => setForm({ ...form, homeCity: event.target.value })} />
        </Field>
        <Field label="Poslovnica">
          <Select value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })}>
            <option value="">Bez poslovnice</option>
            {branches.map((branch: any) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </Select>
        </Field>
        <Field label="Satnica (RSD)" hint="Koristi se za obračun rada i profitabilnost.">
          <Input type="number" min="0" step="100" value={form.hourlyRate} onChange={(event) => setForm({ ...form, hourlyRate: event.target.value })} />
        </Field>
        <Field label="Boja u kalendaru">
          <div className="color-picker">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={form.color === color ? 'active' : ''}
                style={{ background: color }}
                onClick={() => setForm({ ...form, color })}
                aria-label={`Boja ${color}`}
              />
            ))}
          </div>
        </Field>
        <div className="span-2">
          <span className="field-label">Veštine</span>
          <div className="skill-select">
            {SKILLS.map((skill) => (
              <button
                key={skill}
                type="button"
                className={form.skills.includes(skill) ? 'active' : ''}
                onClick={() => toggleSkill(skill)}
              >
                {form.skills.includes(skill) && <CheckCircle2 size={14} />} {label(skill)}
              </button>
            ))}
          </div>
        </div>
        <div className="span-2 check-row">
          <label className="check">
            <input type="checkbox" checked={form.available} onChange={(event) => setForm({ ...form, available: event.target.checked })} />
            <span><strong>Dostupan za dodelu</strong><small>Odsutni tehničari se preskaču pri automatskoj dodeli.</small></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
            <span><strong>Aktivan član tima</strong><small>Neaktivni tehničari ne ulaze u obračun paketa.</small></span>
          </label>
        </div>
      </div>
    </Modal>
  );
}

function TechnicianDetail({ id, onClose, onRefresh, onEdit }: any) {
  const { success, error } = useToast();
  const [tech, setTech] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    if (!id) {
      setTech(null);
      return;
    }
    setLoading(true);
    api<any>(`/api/technicians/${id}`)
      .then(setTech)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <>
      <Modal
        open={Boolean(id)}
        onClose={onClose}
        title={tech?.fullName ?? 'Karton tehničara'}
        subtitle={tech ? `${tech.branchName ?? 'Bez poslovnice'} · ${tech.homeCity ?? ''}` : undefined}
        width={760}
        footer={
          tech && (
            <>
              <Button variant="ghost" onClick={onClose}>Zatvori</Button>
              <Button variant="secondary" icon={<KeyRound size={15} />} onClick={() => setAccountOpen(true)}>Pristup nalogu</Button>
              <Button icon={<Pencil size={15} />} onClick={() => onEdit(tech)}>Izmeni</Button>
            </>
          )
        }
      >
        {loading || !tech ? (
          <Loading text="Učitavam karton…" />
        ) : (
          <div className="technician-detail">
            <div className="technician-detail-top">
              <Avatar name={tech.fullName} color={tech.color} size={58} />
              <div className="technician-detail-info">
                <div className="technician-badges">
                  <span className={`availability ${tech.available ? 'on' : 'off'}`}>{tech.available ? 'Dostupan' : 'Odsutan'}</span>
                  <Badge value={tech.active ? 'ACTIVE' : 'INACTIVE'} />
                  {tech.loginEmail && <span className="meta-chip"><KeyRound size={12} /> Nalog aktivan</span>}
                </div>
                <div className="technician-detail-contact">
                  {tech.email && <span><Mail size={13} /> {tech.email}</span>}
                  {tech.phone && <span><Phone size={13} /> {tech.phone}</span>}
                  {tech.homeCity && <span><MapPin size={13} /> {tech.homeCity}</span>}
                </div>
              </div>
            </div>

            <Kv
              items={[
                { label: 'Veštine', value: (tech.skills ?? []).map((skill: string) => label(skill)).join(', ') || '—' },
                { label: 'Satnica', value: tech.hourlyRate ? `${money(tech.hourlyRate)}/h` : '—' },
                { label: 'Nalog za prijavu', value: tech.loginEmail || 'Nije kreiran' },
              ]}
            />

            <div className="technician-detail-orders">
              <h3>Radni nalozi <span>{tech.orders?.length ?? 0}</span></h3>
              {(tech.orders ?? []).slice(0, 12).map((order: any) => (
                <div key={order.id} className="technician-order-row">
                  <span className="order-number">{order.orderNumber}</span>
                  <div>
                    <strong>{order.title}</strong>
                    <span>{order.clientName} · {order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano'}</span>
                  </div>
                  <Badge value={order.status} />
                </div>
              ))}
              {(tech.orders ?? []).length === 0 && <p className="muted">Tehničar još nema dodeljenih naloga.</p>}
            </div>
          </div>
        )}
      </Modal>

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        tech={tech}
        onCreated={() => {
          setAccountOpen(false);
          success('Pristup je kreiran. Tehničar se može prijaviti na terenski režim.');
          if (id) api<any>(`/api/technicians/${id}`).then(setTech).catch(() => undefined);
          onRefresh();
        }}
      />
    </>
  );
}

function AccountModal({ open, onClose, tech, onCreated }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });

  useEffect(() => {
    if (open && tech) {
      setForm({ email: tech.email ?? '', password: '' });
    }
  }, [open, tech]);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/technicians/${tech.id}/account`, { method: 'POST', body: form });
      onCreated();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!tech) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pristup terenskom režimu"
      subtitle={tech.loginEmail ? 'Tehničar već ima kreiran nalog.' : 'Kreirajte login za mobilni terenski režim.'}
      width={520}
      footer={
        tech.loginEmail ? (
          <Button onClick={onClose}>Zatvori</Button>
        ) : (
          <><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.password.length < 6}>Kreiraj pristup</Button></>
        )
      }
    >
      {tech.loginEmail ? (
        <div className="inline-empty">
          <KeyRound size={24} />
          <p>Nalog je aktivan: <strong>{tech.loginEmail}</strong></p>
          <span className="muted">Tehničar se prijavljuje na istoj adresi i automatski otvara terenski režim.</span>
        </div>
      ) : (
        <div className="form-grid">
          <Field label="Email za prijavu" className="span-2">
            <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </Field>
          <Field label="Početna lozinka" className="span-2" hint="Minimalno 6 karaktera. Tehničar može promeniti kasnije.">
            <Input type="text" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="npr. Teren2026!" />
          </Field>
          <div className="span-2 note-box">
            <strong>Savet:</strong> koristite lični email tehničara. Lozinku prenesite bezbednim kanalom.
          </div>
        </div>
      )}
    </Modal>
  );
}
