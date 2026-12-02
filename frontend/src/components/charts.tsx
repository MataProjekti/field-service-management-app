import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { money, num } from '../lib/format';

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 12px 32px rgba(15, 34, 57, 0.12)',
  fontSize: 12,
  fontFamily: 'Manrope, sans-serif',
};

const STATUS_COLORS: Record<string, string> = {
  NEW: '#64748b',
  ASSIGNED: '#0ea5e9',
  SCHEDULED: '#8b5cf6',
  IN_PROGRESS: '#f59e0b',
  ON_HOLD: '#f97316',
  COMPLETED: '#10b981',
  CANCELLED: '#ef4444',
};

export function RevenueAreaChart({
  data,
  height = 260,
}: {
  data: { label: string; revenue: number; invoices?: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f766e" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#0f766e" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="4 5" stroke="#e8eef5" vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: '#94a3b8' }}
          tickFormatter={(value: number) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value))}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: any) => [money(Number(value)), 'Prihod']}
          labelStyle={{ fontWeight: 700, color: '#0b2239' }}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="#0f766e"
          strokeWidth={2.5}
          fill="url(#revenueFill)"
          dot={{ r: 3, fill: '#0f766e', strokeWidth: 2, stroke: '#fff' }}
          activeDot={{ r: 5 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function StatusDonut({
  data,
  height = 230,
}: {
  data: { status: string; count: number }[];
  height?: number;
}) {
  const labels: Record<string, string> = {
    NEW: 'Novo',
    ASSIGNED: 'Dodeljeno',
    SCHEDULED: 'Zakazano',
    IN_PROGRESS: 'U toku',
    ON_HOLD: 'Na čekanju',
    COMPLETED: 'Završeno',
    CANCELLED: 'Otkazano',
  };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="status"
          innerRadius="58%"
          outerRadius="86%"
          paddingAngle={2}
          strokeWidth={0}
        >
          {data.map((entry) => (
            <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? '#94a3b8'} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: any, name: any) => [Number(value), labels[String(name)] ?? String(name)]}
        />
        <Legend
          verticalAlign="bottom"
          iconType="circle"
          iconSize={8}
          formatter={(value: string) => (
            <span style={{ fontSize: 11.5, color: '#475569' }}>{labels[value] ?? value}</span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MonthlyBars({
  data,
  height = 280,
}: {
  data: { label: string; net: number; gross: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="4 5" stroke="#e8eef5" vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: '#94a3b8' }}
          tickFormatter={(value: number) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value))}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: any, name: any) => [money(Number(value)), name === 'net' ? 'Neto' : 'Bruto']}
        />
        <Legend
          verticalAlign="top"
          align="right"
          iconType="circle"
          iconSize={8}
          formatter={(value: string) => (
            <span style={{ fontSize: 12, color: '#475569' }}>{value === 'net' ? 'Neto' : 'Bruto'}</span>
          )}
        />
        <Bar dataKey="net" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={28} />
        <Bar dataKey="gross" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TechnicianBars({
  data,
}: {
  data: { fullName?: string; completed: number; hours: number }[];
}) {
  const mapped = data.map((row) => {
    const parts = (row.fullName ?? 'Tehničar').trim().split(/\s+/);
    return {
      name: `${parts[0] ?? 'Tehničar'} ${parts[1]?.[0] ? `${parts[1][0]}.` : ''}`.trim(),
      completed: Number(row.completed),
      hours: Number(row.hours),
    };
  });
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={mapped} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="4 5" stroke="#e8eef5" vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: any, name: any) => [num(Number(value)), name === 'completed' ? 'Završeno' : 'Sati']}
        />
        <Bar dataKey="completed" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={34} />
      </BarChart>
    </ResponsiveContainer>
  );
}
