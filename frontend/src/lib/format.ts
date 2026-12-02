export const money = (value: number | string | null | undefined, compact = false) => {
  const amount = Number(value ?? 0);
  if (compact && Math.abs(amount) >= 1000) {
    return `${(amount / 1000).toLocaleString('sr-RS', { maximumFractionDigits: 1 })}k RSD`;
  }
  return `${amount.toLocaleString('sr-RS', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })} RSD`;
};

export const money2 = (value: number | string | null | undefined) =>
  `${Number(value ?? 0).toLocaleString('sr-RS', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RSD`;

export const num = (value: number | string | null | undefined, digits = 0) =>
  Number(value ?? 0).toLocaleString('sr-RS', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const pct = (value: number | string | null | undefined) => `${Math.round(Number(value ?? 0))}%`;

export const date = (value: string | Date | null | undefined) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('sr-RS', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const dateShort = (value: string | Date | null | undefined) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('sr-RS', { day: '2-digit', month: 'short' });
};

export const dateTime = (value: string | Date | null | undefined) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('sr-RS', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${d.toLocaleTimeString(
    'sr-RS',
    { hour: '2-digit', minute: '2-digit' },
  )}`;
};

export const time = (value: string | Date | null | undefined) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' });
};

export const relative = (value: string | Date | null | undefined) => {
  if (!value) return '—';
  const d = new Date(value).getTime();
  if (Number.isNaN(d)) return '—';
  const diff = Date.now() - d;
  const minutes = Math.round(diff / 60_000);
  if (Math.abs(minutes) < 1) return 'upravo sada';
  if (minutes > 0) {
    if (minutes < 60) return `pre ${minutes} min`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `pre ${hours} h`;
    const days = Math.round(hours / 24);
    if (days < 30) return `pre ${days} d`;
    return date(value);
  }
  const ahead = Math.abs(minutes);
  if (ahead < 60) return `za ${ahead} min`;
  const hours = Math.round(ahead / 60);
  if (hours < 24) return `za ${hours} h`;
  return date(value);
};

export const STATUS_LABELS: Record<string, string> = {
  NEW: 'Novo',
  ASSIGNED: 'Dodeljeno',
  SCHEDULED: 'Zakazano',
  IN_PROGRESS: 'U toku',
  ON_HOLD: 'Na čekanju',
  COMPLETED: 'Završeno',
  CANCELLED: 'Otkazano',
  DRAFT: 'Nacrt',
  SENT: 'Poslata',
  PAID: 'Plaćena',
  OVERDUE: 'Dospela',
  ACTIVE: 'Aktivan',
  PROSPECT: 'Potencijal',
  INACTIVE: 'Neaktivan',
  OPERATIONAL: 'U funkciji',
  NEEDS_SERVICE: 'Potreban servis',
  OUT_OF_SERVICE: 'Van funkcije',
  LOW: 'Nizak',
  NORMAL: 'Normalan',
  HIGH: 'Visok',
  URGENT: 'Urgentno',
  CRITICAL: 'Kritično',
  HVAC: 'Klimatizacija',
  ELEVATOR: 'Liftovi',
  IT: 'IT oprema',
  ELECTRICAL: 'Elektro',
  INDUSTRIAL: 'Industrija',
  OTHER: 'Ostalo',
  BEFORE: 'Pre',
  AFTER: 'Posle',
  ADMIN: 'Administrator',
  DISPATCHER: 'Dispečer',
  TECHNICIAN: 'Tehničar',
  CLIENT: 'Klijent',
};

export const label = (value: string | null | undefined) =>
  value ? STATUS_LABELS[value] ?? value : '—';

export const initials = (name: string | null | undefined) =>
  (name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

export const categoryIcon: Record<string, string> = {
  HVAC: '❄️',
  ELEVATOR: '🛗',
  IT: '🖥️',
  ELECTRICAL: '⚡',
  INDUSTRIAL: '🏭',
  OTHER: '🔧',
};

export const toLocalInput = (value: string | null | undefined) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
};

export const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const addDays = (value: string | Date, days: number) => {
  const d = new Date(value);
  d.setDate(d.getDate() + days);
  return d;
};
