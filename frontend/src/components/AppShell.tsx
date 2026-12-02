import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Command,
  CreditCard,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Package,
  Search,
  Settings,
  Smartphone,
  Users,
  Wrench,
  X,
  CheckCheck,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { Avatar, Badge, IconButton, Logo, Spinner } from './ui';
import { dateTime, relative } from '../lib/format';

const NAV = [
  { section: 'Operativa', items: [
    { to: '/app', label: 'Pregled', icon: LayoutDashboard, end: true },
    { to: '/app/nalozi', label: 'Radni nalozi', icon: ClipboardList },
    { to: '/app/kalendar', label: 'Kalendar', icon: CalendarDays },
    { to: '/app/rute', label: 'Rute i mapa', icon: Map },
  ]},
  { section: 'Evidencija', items: [
    { to: '/app/klijenti', label: 'Klijenti', icon: Users },
    { to: '/app/oprema', label: 'Oprema', icon: Package },
    { to: '/app/tehnicari', label: 'Tehničari', icon: Wrench },
  ]},
  { section: 'Novac i izveštaji', items: [
    { to: '/app/fakture', label: 'Fakture', icon: CreditCard },
    { to: '/app/izvestaji', label: 'Izveštaji', icon: FileBarChart },
  ]},
  { section: 'Alati', items: [
    { to: '/app/terenski', label: 'Terenski režim', icon: Smartphone },
    { to: '/app/podesavanja', label: 'Podešavanja', icon: Settings },
  ]},
];

interface Notification {
  id: number;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link?: string | null;
  createdAt: string;
}

interface SearchResults {
  clients: any[];
  orders: any[];
  equipment: any[];
}

function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<SearchResults>({ clients: [], orders: [], equipment: [] });
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTerm('');
      setResults({ clients: [], orders: [], equipment: [] });
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (term.trim().length < 2) {
      setResults({ clients: [], orders: [], equipment: [] });
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    const timer = window.setTimeout(() => {
      api<SearchResults>(`/api/search${qs({ q: term.trim() })}`, { signal: controller.signal })
        .then(setResults)
        .catch(() => undefined)
        .finally(() => setBusy(false));
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const total = results.clients.length + results.orders.length + results.equipment.length;

  return (
    <div className="palette-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="palette">
        <div className="palette-input">
          <Search size={19} />
          <input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Pretražite klijente, naloge, opremu…"
          />
          {busy && <Spinner size={16} />}
          <kbd>ESC</kbd>
        </div>
        <div className="palette-results">
          {term.trim().length < 2 && (
            <div className="palette-hint">
              <Command size={18} />
              <span>Ukucajte najmanje 2 karaktera. Pretraga obuhvata klijente, radne naloge i opremu.</span>
            </div>
          )}
          {term.trim().length >= 2 && !busy && total === 0 && (
            <div className="palette-hint">
              <Search size={18} />
              <span>Nema rezultata za „{term}“.</span>
            </div>
          )}
          {results.orders.length > 0 && (
            <div className="palette-group">
              <span className="palette-label">Radni nalozi</span>
              {results.orders.map((order) => (
                <button key={order.id} type="button" onClick={() => go(`/app/nalozi/${order.id}`)}>
                  <span className="palette-icon"><ClipboardList size={16} /></span>
                  <span>
                    <strong>{order.orderNumber} · {order.title}</strong>
                    <small>{order.clientName} · {order.status}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          {results.clients.length > 0 && (
            <div className="palette-group">
              <span className="palette-label">Klijenti</span>
              {results.clients.map((client) => (
                <button key={client.id} type="button" onClick={() => go(`/app/klijenti/${client.id}`)}>
                  <span className="palette-icon"><Users size={16} /></span>
                  <span>
                    <strong>{client.name}</strong>
                    <small>{client.city} · {client.email}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          {results.equipment.length > 0 && (
            <div className="palette-group">
              <span className="palette-label">Oprema</span>
              {results.equipment.map((equipment) => (
                <button key={equipment.id} type="button" onClick={() => go('/app/oprema')}>
                  <span className="palette-icon"><Package size={16} /></span>
                  <span>
                    <strong>{equipment.name}</strong>
                    <small>{equipment.clientName} · {equipment.serialNumber}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NotificationsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { success } = useToast();

  const load = () => {
    setLoading(true);
    api<{ items: Notification[]; unread: number }>('/api/notifications')
      .then((data) => {
        setItems(data.items);
        setUnread(data.unread);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  if (!open) return null;

  const markAll = async () => {
    await api('/api/notifications/read-all', { method: 'POST' });
    setItems((current) => current.map((item) => ({ ...item, read: true })));
    setUnread(0);
    success('Obaveštenja su označena kao pročitana.');
  };

  const openItem = async (item: Notification) => {
    if (!item.read) {
      api(`/api/notifications/${item.id}/read`, { method: 'POST' }).catch(() => undefined);
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, read: true } : row)));
      setUnread((value) => Math.max(0, value - 1));
    }
    onClose();
    if (item.link) navigate(item.link.replace('/app/', '/app/'));
  };

  return (
    <>
      <div className="popover-backdrop" onMouseDown={onClose} />
      <aside className="notifications" aria-label="Obaveštenja">
        <header>
          <div>
            <h2>Obaveštenja</h2>
            <p>{unread > 0 ? `${unread} nepročitanih` : 'Sve je pročitano'}</p>
          </div>
          <div className="notifications-actions">
            <button type="button" onClick={markAll} title="Označi sve kao pročitano">
              <CheckCheck size={17} />
            </button>
            <button type="button" onClick={onClose} title="Zatvori">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="notifications-list">
          {loading && <Spinner />}
          {!loading && items.length === 0 && <p className="muted">Nema obaveštenja.</p>}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`notification ${item.read ? '' : 'unread'}`}
              onClick={() => openItem(item)}
            >
              <span className={`notification-dot type-${item.type?.toLowerCase()}`} />
              <span className="notification-body">
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <small title={dateTime(item.createdAt)}>{relative(item.createdAt)}</small>
              </span>
            </button>
          ))}
        </div>
      </aside>
    </>
  );
}

export function AppShell() {
  const { user, company, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    setSidebarOpen(false);
    setNotificationsOpen(false);
    setUserOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let timer: number | undefined;
    const load = () =>
      api<{ unread: number }>('/api/notifications')
        .then((data) => setUnread(data.unread))
        .catch(() => undefined);
    load();
    timer = window.setInterval(load, 90_000);
    return () => window.clearInterval(timer);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const title = useMemo(() => {
    const path = location.pathname;
    if (path === '/app') return 'Pregled poslovanja';
    if (path.startsWith('/app/nalozi')) return 'Radni nalozi';
    if (path.startsWith('/app/kalendar')) return 'Kalendar intervencija';
    if (path.startsWith('/app/rute')) return 'Rute i mapa';
    if (path.startsWith('/app/klijenti')) return 'Klijenti';
    if (path.startsWith('/app/oprema')) return 'Oprema';
    if (path.startsWith('/app/tehnicari')) return 'Tehničari';
    if (path.startsWith('/app/fakture')) return 'Fakture';
    if (path.startsWith('/app/izvestaji')) return 'Izveštaji';
    if (path.startsWith('/app/terenski')) return 'Terenski režim';
    if (path.startsWith('/app/podesavanja')) return 'Podešavanja';
    return 'PlanServis24/7';
  }, [location.pathname]);

  const onLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <Link to="/app" aria-label="PlanServis24/7 početna">
            <Logo light />
          </Link>
          <IconButton className="sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </IconButton>
        </div>
        <nav className="sidebar-nav">
          {NAV.map((group) => (
            <div key={group.section} className="nav-group">
              <span className="nav-section">{group.section}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                    {item.to === '/app/nalozi' && <span className="nav-pill">LIVE</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-plan">
            <span>Paket</span>
            <strong>{company?.plan === 'BUSINESS' ? 'Business' : company?.plan === 'STARTER' ? 'Starter' : 'Professional'}</strong>
            <small>{company?.subscriptionStatus === 'ACTIVE' ? 'Aktivan · obnavlja se mesečno' : company?.subscriptionStatus}</small>
            <Link to="/app/podesavanja?tab=pretplata">Upravljaj paketom</Link>
          </div>
          <div className="sidebar-help">
            <Wrench size={16} />
            <div>
              <strong>Podrška 24/7</strong>
              <span>office@planservis247.rs</span>
            </div>
          </div>
        </div>
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <IconButton className="mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Meni">
              <Menu size={20} />
            </IconButton>
            <div className="topbar-title">
              <span>{company?.name ?? 'PlanServis24/7'}</span>
              <strong>{title}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)}>
              <Search size={16} />
              <span>Pretraga…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <IconButton
              className={`notification-trigger ${unread > 0 ? 'has-unread' : ''}`}
              onClick={() => setNotificationsOpen((open) => !open)}
              aria-label="Obaveštenja"
            >
              <Bell size={19} />
              {unread > 0 && <span>{unread > 9 ? '9+' : unread}</span>}
            </IconButton>
            <div className="user-menu-wrap">
              <button type="button" className="user-trigger" onClick={() => setUserOpen((open) => !open)}>
                <Avatar name={user?.fullName} color={user?.avatarColor} size={34} />
                <span className="user-trigger-text">
                  <strong>{user?.fullName}</strong>
                  <small>{user?.role === 'ADMIN' ? 'Administrator' : user?.role === 'DISPATCHER' ? 'Dispečer' : user?.role === 'TECHNICIAN' ? 'Tehničar' : 'Klijent'}</small>
                </span>
                <ChevronDown size={15} />
              </button>
              {userOpen && (
                <>
                  <div className="popover-backdrop" onMouseDown={() => setUserOpen(false)} />
                  <div className="user-menu">
                    <div className="user-menu-head">
                      <Avatar name={user?.fullName} color={user?.avatarColor} size={40} />
                      <div>
                        <strong>{user?.fullName}</strong>
                        <span>{user?.email}</span>
                        <Badge value={user?.role} />
                      </div>
                    </div>
                    <Link to="/app/podesavanja"><Settings size={16} /> Podešavanja naloga</Link>
                    <Link to="/app/terenski"><Smartphone size={16} /> Terenski režim</Link>
                    <button type="button" onClick={onLogout}><LogOut size={16} /> Odjavi se</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <NotificationsPanel open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </div>
  );
}
