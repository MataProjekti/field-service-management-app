import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Wand2 } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { label, toLocalInput } from '../lib/format';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated?: (order: any) => void;
  presetClientId?: number | null;
}

export function WorkOrderForm({ open, onClose, onCreated, presetClientId }: Props) {
  const { success, error } = useToast();
  const [clients, setClients] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    clientId: presetClientId ? String(presetClientId) : '',
    locationId: '',
    equipmentId: '',
    title: '',
    description: '',
    category: 'OTHER',
    priority: 'NORMAL',
    scheduledStart: '',
    scheduledEnd: '',
    technicianId: '',
    branchId: '',
    autoAssign: true,
    warrantyClaim: false,
  });

  useEffect(() => {
    if (!open) return;
    Promise.all([
      api<{ items: any[] }>('/api/clients?limit=200'),
      api<{ items: any[] }>('/api/technicians'),
      api<{ items: any[] }>('/api/branches'),
    ]).then(([clientData, techData, branchData]) => {
      setClients(clientData.items);
      setTechnicians(techData.items.filter((tech) => tech.active && tech.available));
      setBranches(branchData.items);
    }).catch(() => undefined);
    setForm((current) => ({
      ...current,
      clientId: presetClientId ? String(presetClientId) : current.clientId,
      title: '',
      description: '',
      scheduledStart: '',
      scheduledEnd: '',
      technicianId: '',
      autoAssign: true,
    }));
  }, [open, presetClientId]);

  useEffect(() => {
    if (!form.clientId) {
      setLocations([]);
      setEquipment([]);
      return;
    }
    api<{ locations: any[]; equipment: any[] }>(`/api/clients/${form.clientId}`)
      .then((data) => {
        setLocations(data.locations ?? []);
        setEquipment(data.equipment ?? []);
        if (data.locations?.length === 1) {
          setForm((current) => ({ ...current, locationId: String(data.locations[0].id) }));
        }
      })
      .catch(() => undefined);
  }, [form.clientId]);

  const filteredEquipment = useMemo(
    () => equipment.filter((item) => !form.locationId || String(item.locationId) === form.locationId || !item.locationId),
    [equipment, form.locationId],
  );

  const selectedEquipment = equipment.find((item) => String(item.id) === form.equipmentId);

  useEffect(() => {
    if (selectedEquipment && form.category === 'OTHER') {
      setForm((current) => ({ ...current, category: selectedEquipment.category }));
    }
  }, [selectedEquipment]);

  const set = (key: string, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.clientId) return error('Izaberite klijenta.');
    if (form.title.trim().length < 3) return error('Unesite naziv radnog naloga.');
    setBusy(true);
    try {
      const order = await api<any>('/api/work-orders', {
        method: 'POST',
        body: {
          clientId: Number(form.clientId),
          locationId: form.locationId ? Number(form.locationId) : null,
          equipmentId: form.equipmentId ? Number(form.equipmentId) : null,
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category,
          priority: form.priority,
          scheduledStart: form.scheduledStart || null,
          scheduledEnd: form.scheduledEnd || null,
          technicianId: form.technicianId ? Number(form.technicianId) : null,
          branchId: form.branchId ? Number(form.branchId) : null,
          autoAssign: form.autoAssign && !form.technicianId,
          warrantyClaim: form.warrantyClaim,
        },
      });
      success(
        `Nalog ${order.orderNumber} je kreiran.`,
        order.technicianName ? `Dodeljen tehničaru ${order.technicianName}.` : 'Nalog čeka dodelu tehničara.',
      );
      onClose();
      onCreated?.(order);
    } catch (err: any) {
      error(err.message ?? 'Nalog nije moguće kreirati.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novi radni nalog"
      subtitle="Kreirajte intervenciju i prepustite sistemu da predloži pravog tehničara."
      width={720}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Otkaži</Button>
          <Button onClick={submit} loading={busy} icon={<Sparkles size={16} />}>Kreiraj nalog</Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit}>
        <Field label="Klijent" className="span-2">
          <Select value={form.clientId} onChange={(event) => set('clientId', event.target.value)} required>
            <option value="">Izaberite klijenta…</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>{client.name} · {client.city}</option>
            ))}
          </Select>
        </Field>
        <Field label="Lokacija">
          <Select value={form.locationId} onChange={(event) => set('locationId', event.target.value)}>
            <option value="">Bez lokacije</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>{location.name} · {location.city}</option>
            ))}
          </Select>
        </Field>
        <Field label="Oprema">
          <Select value={form.equipmentId} onChange={(event) => set('equipmentId', event.target.value)}>
            <option value="">Bez opreme</option>
            {filteredEquipment.map((item) => (
              <option key={item.id} value={item.id}>{item.name} · {item.serialNumber}</option>
            ))}
          </Select>
        </Field>
        <Field label="Naslov naloga" className="span-2">
          <Input
            value={form.title}
            onChange={(event) => set('title', event.target.value)}
            placeholder="npr. Kvar klime u poslovnoj zgradi"
            required
          />
        </Field>
        <Field label="Opis problema" className="span-2">
          <Textarea
            rows={3}
            value={form.description}
            onChange={(event) => set('description', event.target.value)}
            placeholder="Opišite simptome, kada je problem nastao i šta je klijent prijavio…"
          />
        </Field>
        <Field label="Kategorija">
          <Select value={form.category} onChange={(event) => set('category', event.target.value)}>
            {['HVAC', 'ELEVATOR', 'IT', 'ELECTRICAL', 'INDUSTRIAL', 'OTHER'].map((category) => (
              <option key={category} value={category}>{label(category)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Prioritet">
          <Select value={form.priority} onChange={(event) => set('priority', event.target.value)}>
            {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((priority) => (
              <option key={priority} value={priority}>{label(priority)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Početak intervencije">
          <Input
            type="datetime-local"
            value={form.scheduledStart}
            onChange={(event) => set('scheduledStart', event.target.value)}
          />
        </Field>
        <Field label="Planirani završetak">
          <Input
            type="datetime-local"
            value={form.scheduledEnd}
            onChange={(event) => set('scheduledEnd', event.target.value)}
          />
        </Field>
        <Field label="Tehničar">
          <Select
            value={form.technicianId}
            onChange={(event) => {
              set('technicianId', event.target.value);
              if (event.target.value) set('autoAssign', false);
            }}
          >
            <option value="">Automatska dodela</option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.fullName} · {tech.openOrders} otvorenih
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Poslovnica">
          <Select value={form.branchId} onChange={(event) => set('branchId', event.target.value)}>
            <option value="">Prema tehničaru</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </Select>
        </Field>
        <div className="span-2 auto-assign-box">
          <label className="check">
            <input
              type="checkbox"
              checked={form.autoAssign}
              onChange={(event) => set('autoAssign', event.target.checked)}
            />
            <span>
              <strong><Wand2 size={14} /> Automatski dodeli najboljeg tehničara</strong>
              <small>Na osnovu veština, grada, udaljenosti i trenutnog broja naloga.</small>
            </span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={form.warrantyClaim}
              onChange={(event) => set('warrantyClaim', event.target.checked)}
            />
            <span>
              <strong>Garancijski zahtev</strong>
              <small>Intervencija se obračunava kroz garanciju.</small>
            </span>
          </label>
        </div>
      </form>
    </Modal>
  );
}
