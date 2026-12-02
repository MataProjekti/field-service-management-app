import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarRange,
  Clock3,
  Download,
  FileBarChart,
  Gauge,
  Percent,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { api, downloadFile, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ErrorState, Input, Loading, PageHeader, Progress, Select } from '../components/ui';
import { MonthlyBars, TechnicianBars } from '../components/charts';
import { date, label, money, num, pct, today } from '../lib/format';

function isoDaysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function startOfYear() {
  return `${new Date().getFullYear()}-01-01`;
}

export function ReportsPage() {
  const { error } = useToast();
  const [from, setFrom] = useState(isoDaysAgo(180));
  const [to, setTo] = useState(today());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exportType, setExportType] = useState('orders');

  const load = () => {
    setLoading(true);
    api<any>(`/api/reports/overview${qs({ from, to })}`)
      .then(setData)
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(load, 200);
    return () => window.clearTimeout(timer);
  }, [from, to]);

  const preset = (presetName: string) => {
    if (presetName === '30') {
      setFrom(isoDaysAgo(30));
      setTo(today());
    } else if (presetName === '90') {
      setFrom(isoDaysAgo(90));
      setTo(today());
    } else if (presetName === 'year') {
      setFrom(startOfYear());
      setTo(today());
    } else {
      setFrom(isoDaysAgo(365));
      setTo(today());
    }
  };

  const exportCsv = async () => {
    try {
      await downloadFile(`/api/reports/export.csv${qs({ from, to, type: exportType })}`, `izvestaj-${exportType}-${to}.csv`);
    } catch (err: any) {
      error(err.message);
    }
  };

  const totalRevenue = useMemo(
    () => (data?.monthly ?? []).reduce((sum: number, row: any) => sum + Number(row.net ?? 0), 0),
    [data],
  );

  if (loading && !data) return <Loading text="Pripremam izveštaje…" />;
  if (!data) return <ErrorState message="Izveštaji nisu dostupni." onRetry={load} />;

  const finance = data.finance;
  const operations = data.operations;

  return (
    <div className="page reports-page">
      <PageHeader
        eyebrow="Analitika"
        title="Izveštaji i profitabilnost"
        description={`Period ${date(data.period.from)} – ${date(data.period.to)} · ${money(totalRevenue)} neto prihoda`}
        actions={
          <>
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="date-input" />
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="date-input" />
          </>
        }
      />

      <Card padded={false} className="report-toolbar">
        <div className="report-presets">
          <span><CalendarRange size={15} /> Period:</span>
          <button type="button" onClick={() => preset('30')}>30 dana</button>
          <button type="button" onClick={() => preset('90')}>90 dana</button>
          <button type="button" onClick={() => preset('year')}>Ova godina</button>
          <button type="button" onClick={() => preset('365')}>12 meseci</button>
        </div>
        <div className="report-export">
          <Select value={exportType} onChange={(event) => setExportType(event.target.value)}>
            <option value="orders">Radni nalozi</option>
            <option value="invoices">Fakture</option>
            <option value="technicians">Tehničari</option>
          </Select>
          <Button variant="secondary" icon={<Download size={15} />} onClick={exportCsv}>Izvezi CSV</Button>
        </div>
      </Card>

      <div className="report-kpis">
        <Card className="report-kpi">
          <div className="report-kpi-top"><span className="team-kpi-icon teal"><Banknote size={18} /></span><Badge value="PAID">Neto prihod</Badge></div>
          <strong>{money(finance.netRevenue)}</strong>
          <span className="report-kpi-sub">Bruto {money(finance.grossRevenue)} · PDV {money(finance.tax)}</span>
        </Card>
        <Card className="report-kpi">
          <div className="report-kpi-top"><span className="team-kpi-icon green"><TrendingUp size={18} /></span><Badge value="ACTIVE">Profit</Badge></div>
          <strong>{money(finance.profit)}</strong>
          <span className="report-kpi-sub">Troškovi delova {money(finance.cost)}</span>
        </Card>
        <Card className="report-kpi">
          <div className="report-kpi-top"><span className="team-kpi-icon blue"><Percent size={18} /></span><Badge value="SENT">Marža</Badge></div>
          <strong>{num(finance.margin, 1)}%</strong>
          <span className="report-kpi-sub">Prosečan račun {money(finance.avgTicket)}</span>
        </Card>
        <Card className="report-kpi">
          <div className="report-kpi-top"><span className="team-kpi-icon amber"><Gauge size={18} /></span><Badge value="PAID">SLA</Badge></div>
          <strong>{pct(operations.slaCompliance)}</strong>
          <span className="report-kpi-sub">Prosečno {num(operations.avgCompletionHours, 1)} h po nalogu</span>
        </Card>
      </div>

      <div className="report-charts">
        <Card title="Prihod po mesecima" subtitle="Neto i bruto fakturisanje">
          <MonthlyBars data={data.monthly.map((row: any) => ({ label: row.label, net: Number(row.net), gross: Number(row.gross) }))} height={300} />
        </Card>
        <Card title="Operativni pokazatelji">
          <div className="operations-list">
            <div><span><Wrench size={15} /> Kreirano naloga</span><strong>{operations.created}</strong></div>
            <div><span><Wrench size={15} /> Završeno</span><strong>{operations.completed}</strong></div>
            <div><span><Clock3 size={15} /> Radni sati</span><strong>{num(operations.laborHours, 0)} h</strong></div>
            <div><span><Gauge size={15} /> SLA ispunjenost</span><strong>{pct(operations.slaCompliance)}</strong></div>
            <div className="operations-progress">
              <Progress value={operations.slaCompliance} tone="#10b981" />
            </div>
            <div><span>Otkazano</span><strong className={operations.cancelled ? 'danger-text' : ''}>{operations.cancelled}</strong></div>
            <div><span>Nenaplaćeno</span><strong>{money(finance.outstanding)}</strong></div>
            <div><span>Broj dužnika</span><strong>{finance.outstandingCount}</strong></div>
          </div>
        </Card>
      </div>

      <div className="report-middle">
        <Card title="Prihod po kategoriji" subtitle="Koja vrsta servisa nosi poslovanje" padded={false}>
          <table className="data-table compact">
            <thead><tr><th>Kategorija</th><th className="right">Naloga</th><th className="right">Sati</th><th className="right">Prihod</th><th className="right">Udeo</th></tr></thead>
            <tbody>
              {data.byCategory.map((row: any) => {
                const share = finance.netRevenue > 0 ? (Number(row.revenue) / finance.netRevenue) * 100 : 0;
                return (
                  <tr key={row.category}>
                    <td><strong>{label(row.category)}</strong></td>
                    <td className="right">{row.orders}</td>
                    <td className="right">{num(row.hours, 1)}</td>
                    <td className="right"><strong>{money(row.revenue)}</strong></td>
                    <td className="right">
                      <div className="share-cell"><Progress value={share} tone="#0f766e" /><span>{pct(share)}</span></div>
                    </td>
                  </tr>
                );
              })}
              {data.byCategory.length === 0 && <tr><td colSpan={5} className="muted pad">Nema podataka za period.</td></tr>}
            </tbody>
          </table>
        </Card>

        <Card title="Najbolji klijenti" subtitle="Po neto prihodu u periodu" padded={false}>
          <div className="report-top-clients">
            {data.topClients.map((client: any, index: number) => (
              <div key={client.id} className="report-client-row">
                <span className="top-client-rank">{index + 1}</span>
                <div>
                  <strong>{client.name}</strong>
                  <span>{client.invoices} {client.invoices === 1 ? 'faktura' : 'fakture'}</span>
                </div>
                <strong>{money(client.revenue)}</strong>
              </div>
            ))}
            {data.topClients.length === 0 && <p className="muted pad">Nema fakturisanih klijenata u periodu.</p>}
          </div>
        </Card>
      </div>

      <Card title="Učinak tehničara" subtitle="Završeni nalozi, sati i poštovanje SLA" padded={false}>
        <div className="technician-report-grid">
          <TechnicianBars data={data.byTechnician.map((row: any) => ({ fullName: row.fullName, completed: row.completed, hours: row.hours }))} />
          <div className="technician-report-table">
            {data.byTechnician.map((tech: any) => {
              const slaRate = Number(tech.completed) > 0 ? (Number(tech.onTime) / Number(tech.completed)) * 100 : 100;
              return (
                <div key={tech.id} className="technician-report-row">
                  <span className="tech-dot" style={{ background: tech.color }} />
                  <div>
                    <strong>{tech.fullName}</strong>
                    <span>{tech.completed} završenih · {num(tech.hours, 1)} h · {money(tech.laborValue)}</span>
                  </div>
                  <div className="technician-report-sla">
                    <span className={slaRate >= 90 ? 'up' : slaRate >= 70 ? 'warn' : 'down'}>
                      {slaRate >= 90 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} {pct(slaRate)}
                    </span>
                    <small>SLA</small>
                  </div>
                </div>
              );
            })}
            {data.byTechnician.length === 0 && <p className="muted pad">Nema aktivnih tehničara.</p>}
          </div>
        </div>
      </Card>

      <p className="report-note">
        <FileBarChart size={14} /> Izveštaj obuhvata fakture koje nisu otkazane. Troškovi se računaju iz nabavne cene delova na fakturama.
      </p>
    </div>
  );
}
