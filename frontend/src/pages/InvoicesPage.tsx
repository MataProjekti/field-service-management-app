import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Plus,
  Receipt,
  Search,
  Send,
  TrendingUp,
} from 'lucide-react';
import { api, openPdf, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Select } from '../components/ui';
import { date, dateTime, label, money, num } from '../lib/format';

const STATUS_TABS = [
  { id: 'all', label: 'Sve' },
  { id: 'SENT', label: 'Poslate' },
  { id: 'PAID', label: 'Plaćene' },
  { id: 'OVERDUE', label: 'Dospele' },
  { id: 'DRAFT', label: 'Nacrti' },
];

export function InvoicesPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { success, error } = useToast();
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const status = params.get('status') ?? 'all';
  const search = params.get('q') ?? '';

  const load = () => {
    setLoading(true);
    api<{ items: any[]; total: number }>(`/api/invoices${qs({ status, q: search, limit: 200 })}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [status, search]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || (key === 'status' && value === 'all')) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const stats = useMemo(() => {
    const items = data?.items ?? [];
    const sum = (filter: (invoice: any) => boolean) =>
      items.filter(filter).reduce((total, invoice) => total + Number(invoice.total ?? 0), 0);
    return {
      total: data?.total ?? 0,
      outstanding: sum((invoice) => ['SENT', 'OVERDUE'].includes(invoice.status)),
      overdue: sum((invoice) => invoice.status === 'OVERDUE' || invoice.isOverdue),
      paid: sum((invoice) => invoice.status === 'PAID'),
      overdueCount: items.filter((invoice) => invoice.status === 'OVERDUE' || invoice.isOverdue).length,
    };
  }, [data]);

  const setStatus = async (invoice: any, next: string) => {
    setBusyId(invoice.id);
    try {
      await api(`/api/invoices/${invoice.id}/status`, { method: 'PATCH', body: { status: next } });
      success(`Faktura ${invoice.number} je sada ${label(next).toLowerCase()}.`);
      load();
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Novac"
        title="Fakture"
        description={`${stats.total} faktura · ${money(stats.outstanding)} potraživanja · ${stats.overdueCount} dospele`}
        actions={
          <Button variant="secondary" icon={<FileText size={16} />} onClick={() => navigate('/app/izvestaji')}>
            Finansijski izveštaj
          </Button>
        }
      />

      <div className="invoice-kpis">
        <Card className="invoice-kpi">
          <span className="team-kpi-icon teal"><TrendingUp size={19} /></span>
          <div><span>Naplaćeno</span><strong>{money(stats.paid)}</strong></div>
        </Card>
        <Card className="invoice-kpi">
          <span className="team-kpi-icon blue"><Clock3 size={19} /></span>
          <div><span>Potraživanja</span><strong>{money(stats.outstanding)}</strong></div>
        </Card>
        <Card className="invoice-kpi">
          <span className="team-kpi-icon rose"><AlertTriangle size={19} /></span>
          <div><span>Dospele</span><strong>{money(stats.overdue)}</strong></div>
        </Card>
        <Card className="invoice-kpi">
          <span className="team-kpi-icon amber"><Receipt size={19} /></span>
          <div><span>Prosečan račun</span><strong>{money(data?.items.length ? stats.paid / Math.max(1, data.items.filter((invoice) => invoice.status === 'PAID').length) : 0)}</strong></div>
        </Card>
      </div>

      <Card padded={false} className="filter-card">
        <div className="filter-tabs">
          {STATUS_TABS.map((tab) => (
            <button key={tab.id} type="button" className={status === tab.id ? 'active' : ''} onClick={() => update('status', tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <Input value={search} onChange={(event) => update('q', event.target.value)} placeholder="Broj fakture, klijent ili nalog…" />
          </div>
          <div className="filter-selects">
            <Select value={status} onChange={(event) => update('status', event.target.value)}>
              <option value="all">Svi statusi</option>
              <option value="DRAFT">Nacrt</option>
              <option value="SENT">Poslata</option>
              <option value="PAID">Plaćena</option>
              <option value="OVERDUE">Dospela</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <Loading text="Učitavam fakture…" />
      ) : !data ? (
        <ErrorState message="Fakture nisu dostupne." onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<CreditCard size={24} />}
          title="Nema faktura za izabrane filtere"
          message="Fakture se izdaju iz završenih radnih naloga."
        />
      ) : (
        <Card padded={false} className="table-card">
          <div className="table-wrap">
            <table className="data-table invoice-table">
              <thead>
                <tr>
                  <th>Faktura</th>
                  <th>Klijent</th>
                  <th>Nalog</th>
                  <th>Datum</th>
                  <th>Dospeva</th>
                  <th>Status</th>
                  <th className="right">Osnovica</th>
                  <th className="right">PDV</th>
                  <th className="right">Ukupno</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((invoice) => (
                  <tr key={invoice.id} onClick={() => navigate(`/app/fakture/${invoice.id}`)}>
                    <td><strong className="mono">{invoice.number}</strong></td>
                    <td><strong>{invoice.clientName}</strong></td>
                    <td>{invoice.orderNumber ? <span className="mono">{invoice.orderNumber}</span> : '—'}</td>
                    <td>{date(invoice.issuedAt)}</td>
                    <td>
                      <span className={invoice.status !== 'PAID' && Number(invoice.daysToDue) < 0 ? 'danger-text' : ''}>
                        {date(invoice.dueAt)}
                      </span>
                      {invoice.status !== 'PAID' && invoice.daysToDue != null && Number(invoice.daysToDue) < 0 && (
                        <small className="overdue-note">{Math.abs(Number(invoice.daysToDue))} d prekoračeno</small>
                      )}
                    </td>
                    <td><Badge value={invoice.status} /></td>
                    <td className="right">{money(invoice.subtotal)}</td>
                    <td className="right muted">{money(invoice.taxTotal)}</td>
                    <td className="right"><strong>{money(invoice.total)}</strong></td>
                    <td className="invoice-row-actions" onClick={(event) => event.stopPropagation()}>
                      {invoice.status === 'DRAFT' && (
                        <button type="button" title="Pošalji" disabled={busyId === invoice.id} onClick={() => setStatus(invoice, 'SENT')}><Send size={15} /></button>
                      )}
                      {['SENT', 'OVERDUE'].includes(invoice.status) && (
                        <button type="button" title="Označi kao plaćeno" disabled={busyId === invoice.id} onClick={() => setStatus(invoice, 'PAID')}><CheckCircle2 size={15} /></button>
                      )}
                      <button type="button" title="PDF" onClick={() => openPdf(`/api/invoices/${invoice.id}/pdf`)}><Download size={15} /></button>
                      <button type="button" title="Otvori" onClick={() => navigate(`/app/fakture/${invoice.id}`)}><ArrowUpRight size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span>Prikazano {data.items.length} od {data.total} faktura</span>
            <span className="table-hint">Kliknite na fakturu za detalje</span>
          </div>
        </Card>
      )}
    </div>
  );
}
