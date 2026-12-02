import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, Kv, Loading, Modal, PageHeader, Select, Tabs, Textarea,
} from '../components/ui';
import { date, dateTime, label, money, num } from '../lib/format';

export function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { success, error } = useToast();
  const [client, setClient] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    api<any>(`/api/clients/${id}`)
      .then(setClient)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  if (loading && !client) return <Loading text="Učitavam karton klijenta…" />;
  if (!client) {
    return (
      <EmptyState
        title="Klijent nije pronađen"
        message="Vratite se na listu klijenata."
        action={<Button onClick={() => navigate('/app/klijenti')}>Nazad na klijente</Button>}
      />
    );
  }

  const openOrders = client.orders.filter((order: any) => !['COMPLETED', 'CANCELLED'].includes(order.status));
  const paid = client.invoices.filter((invoice: any) => invoice.status === 'PAID');
  const lifetime = paid.reduce((sum: number, invoice: any) => sum + Number(invoice.total), 0);
  const outstanding = client.invoices
    .filter((invoice: any) => ['SENT', 'OVERDUE'].includes(invoice.status))
    .reduce((sum: number, invoice: any) => sum + Number(invoice.total), 0);

  return (
    <div className="page client-detail-page">
      <div className="detail-topbar">
        <button type="button" className="back-link" onClick={() => navigate('/app/klijenti')}>
          <ArrowLeft size={16} /> Klijenti
        </button>
        <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => setEditOpen(true)}>
          Izmeni karton
        </Button>
      </div>

      <header className="client-detail-head">
        <span className="client-detail-logo"><Building2 size={30} /></span>
        <div className="client-detail-title">
          <div className="order-detail-meta">
            <Badge value={client.status} />
            <Badge value={client.type} />
            {lifetime > 0 && <span className="meta-chip"><CheckCircle2 size={13} /> Klijent od {date(client.createdAt)}</span>}
          </div>
          <h1>{client.name}</h1>
          <div className="order-detail-sub">
            {client.city && <span><MapPin size={14} /> {client.address ? `${client.address}, ` : ''}{client.city}</span>}
            {client.email && <span><Mail size={14} /> {client.email}</span>}
            {client.phone && <span><Phone size={14} /> {client.phone}</span>}
            {client.taxId && <span>PIB {client.taxId}</span>}
          </div>
        </div>
        <div className="client-detail-stats">
          <div><span>Lokacije</span><strong>{client.locations.length}</strong></div>
          <div><span>Oprema</span><strong>{client.equipment.length}</strong></div>
          <div><span>Otvoreno</span><strong>{openOrders.length}</strong></div>
          <div><span>Dug</span><strong className={outstanding > 0 ? 'danger' : ''}>{money(outstanding)}</strong></div>
        </div>
      </header>

      <div className="client-detail-layout">
        <div className="client-detail-main">
          <Tabs
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'Pregled' },
              { id: 'locations', label: 'Lokacije', count: client.locations.length },
              { id: 'equipment', label: 'Oprema', count: client.equipment.length },
              { id: 'orders', label: 'Nalozi', count: client.orders.length },
              { id: 'invoices', label: 'Fakture', count: client.invoices.length },
              { id: 'contracts', label: 'Ugovori', count: client.contracts.length },
            ]}
          />

          {tab === 'overview' && (
            <div className="tab-stack">
              <div className="client-overview-grid">
                <Card title="Kontakt podaci">
                  <Kv
                    items={[
                      { label: 'Kontakt osoba', value: client.contactName ?? client.locations[0]?.contactName ?? '—' },
                      { label: 'Email', value: client.email || '—' },
                      { label: 'Telefon', value: client.phone || '—' },
                      { label: 'Adresa', value: client.address || '—' },
                      { label: 'Grad', value: client.city || '—' },
                      { label: 'PIB', value: client.taxId || '—' },
                    ]}
                  />
                </Card>
                <Card title="Poslovni pokazatelji">
                  <div className="client-metric-list">
                    <div><span>Ukupno fakturisano</span><strong>{money(lifetime)}</strong></div>
                    <div><span>Potraživanja</span><strong className={outstanding > 0 ? 'danger' : ''}>{money(outstanding)}</strong></div>
                    <div><span>Završene intervencije</span><strong>{client.orders.filter((order: any) => order.status === 'COMPLETED').length}</strong></div>
                    <div><span>Prosečan račun</span><strong>{money(paid.length ? lifetime / paid.length : 0)}</strong></div>
                  </div>
                </Card>
              </div>

              <Card title="Aktivne intervencije" subtitle={`${openOrders.length} otvorenih naloga`} padded={false}>
                {openOrders.length === 0 ? (
                  <div className="inline-empty"><CheckCircle2 size={22} /><p>Nema otvorenih intervencija.</p></div>
                ) : (
                  <div className="recent-orders">
                    {openOrders.map((order: any) => (
                      <Link key={order.id} to={`/app/nalozi/${order.id}`} className="recent-order-row">
                        <span className="recent-order-icon"><Wrench size={16} /></span>
                        <div>
                          <strong>{order.orderNumber} · {order.title}</strong>
                          <span>{order.locationName ?? 'Bez lokacije'} · {order.scheduledStart ? dateTime(order.scheduledStart) : 'Nije zakazano'}</span>
                        </div>
                        <Badge value={order.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              {client.notes && (
                <Card title="Napomene">
                  <p className="prose">{client.notes}</p>
                </Card>
              )}

              <Card title="Oprema na terenu" subtitle={`${client.equipment.length} uređaja`} padded={false}>
                {client.equipment.length === 0 ? (
                  <div className="inline-empty"><Package size={22} /><p>Klijent još nema evidentiranu opremu.</p></div>
                ) : (
                  <div className="client-equipment-list">
                    {client.equipment.slice(0, 5).map((item: any) => (
                      <div key={item.id} className="client-equipment-row">
                        <span className="equipment-dot" />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{item.brand} {item.model} · {item.serialNumber || 'bez serijskog broja'}</span>
                        </div>
                        <Badge value={item.status} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {tab === 'locations' && (
            <Card
              title="Lokacije"
              subtitle="Adrese na kojima se izvode intervencije"
              actions={<Button size="sm" icon={<Plus size={15} />} onClick={() => setLocationOpen(true)}>Nova lokacija</Button>}
              padded={false}
            >
              {client.locations.length === 0 ? (
                <div className="inline-empty">
                  <MapPin size={22} />
                  <p>Nema lokacija. Dodajte adresu da bi dodela tehničara bila preciznija.</p>
                  <Button size="sm" variant="secondary" onClick={() => setLocationOpen(true)}>Dodaj lokaciju</Button>
                </div>
              ) : (
                <div className="location-grid">
                  {client.locations.map((location: any) => (
                    <article className="location-card" key={location.id}>
                      <div className="location-card-head">
                        <span className="location-pin"><MapPin size={17} /></span>
                        <div>
                          <strong>{location.name}</strong>
                          <span>{location.address}{location.city ? `, ${location.city}` : ''}</span>
                        </div>
                      </div>
                      <Kv
                        items={[
                          { label: 'Kontakt', value: location.contactName || '—' },
                          { label: 'Telefon', value: location.contactPhone || '—' },
                          { label: 'Poštanski broj', value: location.postalCode || '—' },
                        ]}
                      />
                      {location.accessNotes && <div className="note-box"><strong>Pristup:</strong> {location.accessNotes}</div>}
                      <div className="location-card-foot">
                        <span>{client.equipment.filter((item: any) => item.locationId === location.id).length} uređaja</span>
                        <Link to={`/app/nalozi?q=${encodeURIComponent(location.name)}`} className="card-link">
                          Nalozi <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === 'equipment' && (
            <Card
              title="Oprema klijenta"
              subtitle="Servisna istorija, garancije i status"
              actions={<Button size="sm" icon={<Plus size={15} />} onClick={() => setEquipmentOpen(true)}>Nova oprema</Button>}
              padded={false}
            >
              {client.equipment.length === 0 ? (
                <div className="inline-empty"><Package size={22} /><p>Nema evidentirane opreme.</p></div>
              ) : (
                <table className="data-table compact">
                  <thead><tr><th>Oprema</th><th>Lokacija</th><th>Serijski broj</th><th>Garancija</th><th>Status</th></tr></thead>
                  <tbody>
                    {client.equipment.map((item: any) => (
                      <tr key={item.id}>
                        <td>
                          <div className="order-cell">
                            <strong>{item.name}</strong>
                            <small>{item.brand} {item.model} · {label(item.category)}</small>
                          </div>
                        </td>
                        <td>{item.locationName ?? client.locations.find((location: any) => location.id === item.locationId)?.name ?? '—'}</td>
                        <td><span className="mono">{item.serialNumber || '—'}</span></td>
                        <td>{item.warrantyUntil ? date(item.warrantyUntil) : '—'}</td>
                        <td><Badge value={item.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}

          {tab === 'orders' && (
            <Card title="Radni nalozi" subtitle={`${client.orders.length} naloga u istoriji`} padded={false}>
              {client.orders.length === 0 ? (
                <div className="inline-empty"><ClipboardList size={22} /><p>Nema radnih naloga.</p></div>
              ) : (
                <div className="recent-orders">
                  {client.orders.map((order: any) => (
                    <Link key={order.id} to={`/app/nalozi/${order.id}`} className="recent-order-row">
                      <span className="recent-order-icon"><ClipboardList size={16} /></span>
                      <div>
                        <strong>{order.orderNumber} · {order.title}</strong>
                        <span>{order.technicianName ?? 'Nedodeljen'} · {order.createdAt ? dateTime(order.createdAt) : ''}</span>
                      </div>
                      <Badge value={order.status} />
                      <Badge value={order.priority} />
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === 'invoices' && (
            <Card title="Fakture" subtitle={`${client.invoices.length} dokumenata`} padded={false}>
              {client.invoices.length === 0 ? (
                <div className="inline-empty"><CreditCard size={22} /><p>Nema izdatih faktura.</p></div>
              ) : (
                <table className="data-table compact">
                  <thead><tr><th>Broj</th><th>Nalog</th><th>Datum</th><th>Status</th><th className="right">Ukupno</th></tr></thead>
                  <tbody>
                    {client.invoices.map((invoice: any) => (
                      <tr key={invoice.id} className="clickable" onClick={() => navigate(`/app/fakture/${invoice.id}`)}>
                        <td><strong className="mono">{invoice.number}</strong></td>
                        <td>{invoice.orderNumber ?? '—'}</td>
                        <td>{date(invoice.issuedAt)}</td>
                        <td><Badge value={invoice.status} /></td>
                        <td className="right"><strong>{money(invoice.total)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}

          {tab === 'contracts' && (
            <Card title="Ugovori o održavanju" subtitle="Preventivni servisi i periodični pregledi" padded={false}>
              {client.contracts.length === 0 ? (
                <div className="inline-empty"><ShieldCheck size={22} /><p>Nema ugovora o održavanju.</p></div>
              ) : (
                <div className="contract-list">
                  {client.contracts.map((contract: any) => (
                    <div key={contract.id} className="contract-row">
                      <span className="contract-icon"><ShieldCheck size={18} /></span>
                      <div>
                        <strong>{contract.name}</strong>
                        <span>{contract.equipmentName ?? 'Sva oprema'} · svakih {contract.intervalDays} dana</span>
                      </div>
                      <div className="contract-dates">
                        <span>Sledeće: <strong>{date(contract.nextDueAt)}</strong></span>
                        <Badge value={contract.active ? 'ACTIVE' : 'INACTIVE'} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        <aside className="client-detail-side">
          <Card title="Kontakt">
            <div className="client-contact-block">
              <Avatar name={client.contactName ?? client.name} color={client.status === 'ACTIVE' ? '#0f766e' : '#94a3b8'} size={42} />
              <div>
                <strong>{client.contactName ?? 'Kontakt nije unet'}</strong>
                <span>{client.email || 'Bez emaila'}</span>
                <span>{client.phone || 'Bez telefona'}</span>
              </div>
            </div>
            <div className="quick-links">
              {client.phone && (
                <a href={`tel:${client.phone}`} className="quick-link"><Phone size={15} /> Pozovi klijenta</a>
              )}
              {client.email && (
                <a href={`mailto:${client.email}`} className="quick-link"><Mail size={15} /> Pošalji email</a>
              )}
              <Link to={`/app/nalozi?q=${encodeURIComponent(client.name)}`} className="quick-link">
                <ClipboardList size={15} /> Svi nalozi
              </Link>
            </div>
          </Card>

          <Card title="Zadnja aktivnost">
            {client.orders.slice(0, 4).map((order: any) => (
              <div key={order.id} className="mini-timeline-row">
                <span className="timeline-dot" />
                <div>
                  <strong>{order.title}</strong>
                  <span>{date(order.createdAt)} · {label(order.status)}</span>
                </div>
              </div>
            ))}
            {client.orders.length === 0 && <p className="muted">Još nema aktivnosti.</p>}
          </Card>

          <Card title="Brze akcije">
            <div className="quick-links">
              <button type="button" onClick={() => setLocationOpen(true)}><MapPin size={15} /> Dodaj lokaciju</button>
              <button type="button" onClick={() => setEquipmentOpen(true)}><Plus size={15} /> Dodaj opremu</button>
              <Link to={`/app/nalozi?q=${encodeURIComponent(client.name)}`}><Wrench size={15} /> Novi nalog</Link>
            </div>
          </Card>
        </aside>
      </div>

      <EditClientModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        client={client}
        onSaved={(updated: any) => {
          setClient(updated);
          setEditOpen(false);
          success('Karton klijenta je ažuriran.');
        }}
      />
      <LocationModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        clientId={Number(id)}
        onSaved={() => {
          setLocationOpen(false);
          success('Lokacija je dodata.');
          load();
        }}
      />
      <EquipmentModal
        open={equipmentOpen}
        onClose={() => setEquipmentOpen(false)}
        clientId={Number(id)}
        locations={client.locations}
        onSaved={() => {
          setEquipmentOpen(false);
          success('Oprema je dodata.');
          load();
        }}
      />
    </div>
  );
}

function EditClientModal({ open, onClose, client, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: client.name ?? '',
    type: client.type ?? 'COMPANY',
    taxId: client.taxId ?? '',
    email: client.email ?? '',
    phone: client.phone ?? '',
    address: client.address ?? '',
    city: client.city ?? '',
    notes: client.notes ?? '',
    status: client.status ?? 'ACTIVE',
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: client.name ?? '',
        type: client.type ?? 'COMPANY',
        taxId: client.taxId ?? '',
        email: client.email ?? '',
        phone: client.phone ?? '',
        address: client.address ?? '',
        city: client.city ?? '',
        notes: client.notes ?? '',
        status: client.status ?? 'ACTIVE',
      });
    }
  }, [open, client]);

  const submit = async () => {
    setBusy(true);
    try {
      const updated = await api(`/api/clients/${client.id}`, { method: 'PATCH', body: form });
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
      title="Izmena klijenta"
      subtitle={client.name}
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit}>Sačuvaj izmene</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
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
        <Field label="Napomene" className="span-2">
          <Textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function LocationModal({ open, onClose, clientId, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '', address: '', city: '', postalCode: '', contactName: '', contactPhone: '', accessNotes: '',
  });

  useEffect(() => {
    if (open) {
      setForm({ name: '', address: '', city: '', postalCode: '', contactName: '', contactPhone: '', accessNotes: '' });
    }
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/clients/${clientId}/locations`, { method: 'POST', body: form });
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
      title="Nova lokacija"
      subtitle="Adresa na kojoj se izvode intervencije"
      width={640}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.name.trim().length < 2}>Dodaj lokaciju</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv lokacije" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="npr. Poslovna zgrada — ulaz B" />
        </Field>
        <Field label="Adresa">
          <Input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
        </Field>
        <Field label="Grad">
          <Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
        </Field>
        <Field label="Poštanski broj">
          <Input value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} />
        </Field>
        <Field label="Kontakt osoba">
          <Input value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} />
        </Field>
        <Field label="Telefon kontakta">
          <Input value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} />
        </Field>
        <Field label="Napomena za pristup" className="span-2">
          <Textarea rows={2} value={form.accessNotes} onChange={(event) => setForm({ ...form, accessNotes: event.target.value })} placeholder="npr. Ključ kod portira, radno vreme 08–16h…" />
        </Field>
      </div>
    </Modal>
  );
}

function EquipmentModal({ open, onClose, clientId, locations, onSaved }: any) {
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    locationId: '', name: '', category: 'HVAC', brand: '', model: '', serialNumber: '',
    installDate: '', warrantyUntil: '', criticality: 'NORMAL', status: 'OPERATIONAL', notes: '',
  });

  useEffect(() => {
    if (open) {
      setForm({
        locationId: locations[0] ? String(locations[0].id) : '', name: '', category: 'HVAC', brand: '', model: '',
        serialNumber: '', installDate: '', warrantyUntil: '', criticality: 'NORMAL', status: 'OPERATIONAL', notes: '',
      });
    }
  }, [open, locations]);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/api/clients/${clientId}/equipment`, {
        method: 'POST',
        body: {
          locationId: form.locationId ? Number(form.locationId) : null,
          name: form.name,
          category: form.category,
          brand: form.brand,
          model: form.model,
          serialNumber: form.serialNumber,
          installDate: form.installDate || null,
          warrantyUntil: form.warrantyUntil || null,
          criticality: form.criticality,
          status: form.status,
          notes: form.notes,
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
      title="Nova oprema"
      subtitle="Uređaj koji se servisira na lokaciji klijenta"
      width={680}
      footer={<><Button variant="ghost" onClick={onClose}>Otkaži</Button><Button loading={busy} onClick={submit} disabled={form.name.trim().length < 2}>Dodaj opremu</Button></>}
    >
      <div className="form-grid">
        <Field label="Naziv opreme" className="span-2">
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="npr. Klima sistem — kasetna jedinica" />
        </Field>
        <Field label="Kategorija">
          <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'].map((value) => (
              <option key={value} value={value}>{label(value)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Lokacija">
          <Select value={form.locationId} onChange={(event) => setForm({ ...form, locationId: event.target.value })}>
            <option value="">Bez lokacije</option>
            {locations.map((location: any) => (
              <option key={location.id} value={location.id}>{location.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Brend">
          <Input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} placeholder="Daikin, Kone, Cisco…" />
        </Field>
        <Field label="Model">
          <Input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} />
        </Field>
        <Field label="Serijski broj">
          <Input value={form.serialNumber} onChange={(event) => setForm({ ...form, serialNumber: event.target.value })} />
        </Field>
        <Field label="Kritičnost">
          <Select value={form.criticality} onChange={(event) => setForm({ ...form, criticality: event.target.value })}>
            {['LOW', 'NORMAL', 'HIGH', 'CRITICAL'].map((value) => (
              <option key={value} value={value}>{label(value)}</option>
            ))}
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
    </Modal>
  );
}
