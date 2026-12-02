import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Download,
  Mail,
  Printer,
  Receipt,
  Send,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, Loading, PageHeader } from '../components/ui';
import { date, dateTime, label, money } from '../lib/format';

export function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { company } = useAuth();
  const { success, error } = useToast();
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    api<any>(`/api/invoices/${id}`)
      .then(setInvoice)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  if (loading && !invoice) return <Loading text="Učitavam fakturu…" />;
  if (!invoice) {
    return (
      <EmptyState
        title="Faktura nije pronađena"
        action={<Button onClick={() => navigate('/app/fakture')}>Nazad na fakture</Button>}
      />
    );
  }

  const setStatus = async (status: string) => {
    setBusy(true);
    try {
      const updated = await api(`/api/invoices/${invoice.id}/status`, { method: 'PATCH', body: { status } });
      setInvoice(updated);
      success(`Faktura je sada ${label(status).toLowerCase()}.`);
    } catch (err: any) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const overdue = invoice.status !== 'PAID' && new Date(invoice.dueAt).getTime() < Date.now();
  const itemsTotal = invoice.items.reduce((sum: number, item: any) => sum + Number(item.quantity) * Number(item.unitPrice), 0);

  return (
    <div className="page invoice-detail-page">
      <div className="detail-topbar">
        <button type="button" className="back-link" onClick={() => navigate('/app/fakture')}>
          <ArrowLeft size={16} /> Fakture
        </button>
        <div className="detail-top-actions">
          <Button variant="secondary" icon={<Download size={16} />} onClick={() => openPdf(`/api/invoices/${invoice.id}/pdf`)}>
            Preuzmi PDF
          </Button>
          {invoice.status === 'DRAFT' && (
            <Button icon={<Send size={16} />} loading={busy} onClick={() => setStatus('SENT')}>
              Pošalji klijentu
            </Button>
          )}
          {['SENT', 'OVERDUE'].includes(invoice.status) && (
            <Button icon={<CheckCircle2 size={16} />} loading={busy} onClick={() => setStatus('PAID')}>
              Označi kao plaćeno
            </Button>
          )}
          {invoice.status === 'PAID' && (
            <Button variant="secondary" icon={<ShieldCheck size={16} />} disabled>
              Plaćeno {invoice.paidAt ? date(invoice.paidAt) : ''}
            </Button>
          )}
        </div>
      </div>

      <div className="invoice-layout">
        <div className="invoice-paper">
          <header className="invoice-paper-head">
            <div className="invoice-issuer">
              <span className="invoice-logo"><Building2 size={22} /></span>
              <div>
                <strong>{company?.legalName ?? company?.name}</strong>
                <span>{company?.address ?? '—'}, {company?.city ?? ''}</span>
                <span>PIB: {company?.taxId ?? '—'}</span>
                <span>{company?.email} · {company?.phone}</span>
              </div>
            </div>
            <div className="invoice-title">
              <span>FAKTURA</span>
              <strong>{invoice.number}</strong>
              <Badge value={invoice.status} />
              {overdue && invoice.status !== 'PAID' && <span className="invoice-overdue"><TriangleAlert size={13} /> Dospela</span>}
            </div>
          </header>

          <div className="invoice-parties">
            <div>
              <span className="invoice-section-label">Kupac</span>
              <strong>{invoice.clientName}</strong>
              {invoice.clientAddress && <span>{invoice.clientAddress}</span>}
              {invoice.clientCity && <span>{invoice.clientCity}</span>}
              {invoice.clientTaxId && <span>PIB: {invoice.clientTaxId}</span>}
              {invoice.clientEmail && <span>{invoice.clientEmail}</span>}
            </div>
            <div className="invoice-dates">
              <div><span>Datum izdavanja</span><strong>{date(invoice.issuedAt)}</strong></div>
              <div><span>Datum prometa</span><strong>{date(invoice.serviceDate ?? invoice.issuedAt)}</strong></div>
              <div><span>Rok plaćanja</span><strong className={overdue ? 'danger-text' : ''}>{date(invoice.dueAt)}</strong></div>
              {invoice.orderNumber && <div><span>Radni nalog</span><strong className="mono">{invoice.orderNumber}</strong></div>}
            </div>
          </div>

          <table className="invoice-items-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Opis</th>
                <th className="right">Količina</th>
                <th className="right">Cena</th>
                <th className="right">Ukupno</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item: any, index: number) => (
                <tr key={item.id}>
                  <td>{index + 1}.</td>
                  <td>{item.description}</td>
                  <td className="right">{Number(item.quantity).toLocaleString('sr-RS')}</td>
                  <td className="right">{money(item.unitPrice)}</td>
                  <td className="right"><strong>{money(Number(item.quantity) * Number(item.unitPrice))}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="invoice-totals">
            <div><span>Osnovica</span><strong>{money(invoice.subtotal ?? itemsTotal)}</strong></div>
            <div><span>PDV ({company?.taxRate ?? 20}%)</span><strong>{money(invoice.taxTotal)}</strong></div>
            <div className="invoice-grand"><span>Ukupno za naplatu</span><strong>{money(invoice.total)}</strong></div>
          </div>

          <footer className="invoice-paper-foot">
            <div>
              <span className="invoice-section-label">Podaci za plaćanje</span>
              <span>{company?.bankName ?? 'Banka nije uneta'}</span>
              <span>Račun: <strong>{company?.bankAccount ?? '—'}</strong></span>
              <span>Poziv na broj: <strong>{invoice.number}</strong></span>
            </div>
            <div className="invoice-note">
              <span>Faktura je izdata elektronski i važeća je bez pečata i potpisa.</span>
              <span>{company?.website ?? 'planservis247.rs'}</span>
            </div>
          </footer>
        </div>

        <aside className="invoice-side">
          <Card title="Status i naplata">
            <div className="invoice-side-status">
              <Badge value={invoice.status} />
              <strong>{money(invoice.total)}</strong>
            </div>
            <div className="invoice-status-actions">
              {invoice.status === 'DRAFT' && (
                <Button className="btn-block" icon={<Send size={15} />} loading={busy} onClick={() => setStatus('SENT')}>Pošalji fakturu</Button>
              )}
              {['SENT', 'OVERDUE'].includes(invoice.status) && (
                <>
                  <Button className="btn-block" icon={<Banknote size={15} />} loading={busy} onClick={() => setStatus('PAID')}>Evidentiraj uplatu</Button>
                  <Button variant="secondary" className="btn-block" icon={<Mail size={15} />} onClick={() => openPdf(`/api/invoices/${invoice.id}/pdf`)}>Pošalji PDF</Button>
                </>
              )}
              {invoice.status === 'PAID' && (
                <div className="invoice-paid-box">
                  <CheckCircle2 size={22} />
                  <div>
                    <strong>Faktura je plaćena</strong>
                    <span>{invoice.paidAt ? dateTime(invoice.paidAt) : ''}</span>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card title="Povezani dokumenti">
            <div className="quick-links">
              {invoice.workOrderId && (
                <button type="button" onClick={() => navigate(`/app/nalozi/${invoice.workOrderId}`)}>
                  <Receipt size={15} /> Radni nalog {invoice.orderNumber} <ArrowUpRight size={14} />
                </button>
              )}
              <button type="button" onClick={() => openPdf(`/api/invoices/${invoice.id}/pdf`)}>
                <Printer size={15} /> Štampaj / sačuvaj PDF
              </button>
              <button type="button" onClick={() => navigate('/app/fakture')}>
                <ArrowLeft size={15} /> Sve fakture
              </button>
            </div>
          </Card>

          <Card title="Podaci klijenta">
            <div className="invoice-client-side">
              <strong>{invoice.clientName}</strong>
              {invoice.clientEmail && <span><Mail size={13} /> {invoice.clientEmail}</span>}
              {invoice.clientPhone && <span>{invoice.clientPhone}</span>}
              {invoice.clientTaxId && <span>PIB {invoice.clientTaxId}</span>}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
