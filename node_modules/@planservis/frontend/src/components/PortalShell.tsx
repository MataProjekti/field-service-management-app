import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Avatar, Badge, IconButton, Logo } from './ui';
import { relative } from '../lib/format';

const PORTAL_NAV = [
  { to: '/portal', label: 'Pregled', icon: LayoutDashboard, end: true },
  { to: '/portal/zahtev', label: 'Novi zahtev', icon: PlusCircle },
  { to: '/portal/intervencije', label: 'Intervencije', icon: ClipboardList },
  { to: '/portal/oprema', label: 'Moja oprema', icon: Package },
  { to: '/portal/fakture', label: 'Fakture', icon: CreditCard },
  { to: '/portal/profil', label: 'Profil', icon: Settings },
];

export function PortalShell() {
  const { user, company, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    api<{ items: any[] }>('/api/portal/notifications')
      .then((data) => setItems(data.items))
      .catch(() => undefined);
  }, [location.pathname]);

  const unread = items.filter((item) => !item.read).length;

  const markAll = async () => {
    await api('/api/portal/notifications/read-all', { method: 'POST' });
    setItems((current) => current.map((item) => ({ ...item, read: true })));
  };

  const onLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app-shell portal-shell">
      <aside className={`sidebar portal-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <Link to="/portal"><Logo light /></Link>
          <IconButton className="sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="portal-client-card">
          <span className="portal-client-icon"><ShieldCheck size={19} /></span>
          <div>
            <span>Klijentski portal</span>
            <strong>{user?.clientName ?? user?.fullName}</strong>
            <small>{company?.name}</small>
          </div>
        </div>
        <nav className="sidebar-nav">
          <div className="nav-group">
            <span className="nav-section">Moj servis</span>
            {PORTAL_NAV.map((item) => {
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
                </NavLink>
              );
            })}
          </div>
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-help">
            <CalendarClock size={16} />
            <div>
              <strong>Servisna podrška</strong>
              <span>{company?.phone ?? '+381 11 2400 247'}</span>
            </div>
          </div>
        </div>
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <div className="app-main">
        <header className="topbar portal-topbar">
          <div className="topbar-left">
            <IconButton className="mobile-menu" onClick={() => setSidebarOpen(true)}>
              <Menu size={20} />
            </IconButton>
            <div className="topbar-title">
              <span>{company?.name}</span>
              <strong>Klijentski portal</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <Link to="/portal/zahtev" className="btn btn-primary btn-sm portal-cta">
              <PlusCircle size={16} /> Novi zahtev
            </Link>
            <IconButton
              className={`notification-trigger ${unread > 0 ? 'has-unread' : ''}`}
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={19} />
              {unread > 0 && <span>{unread > 9 ? '9+' : unread}</span>}
            </IconButton>
            <div className="user-menu-wrap">
              <button type="button" className="user-trigger" onClick={() => setUserOpen((open) => !open)}>
                <Avatar name={user?.fullName} color={user?.avatarColor} size={34} />
                <span className="user-trigger-text">
                  <strong>{user?.fullName}</strong>
                  <small>{user?.clientName}</small>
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
                        <Badge value="CLIENT" />
                      </div>
                    </div>
                    <Link to="/portal/profil"><Settings size={16} /> Moj profil</Link>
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

      {notificationsOpen && (
        <>
          <div className="popover-backdrop" onMouseDown={() => setNotificationsOpen(false)} />
          <aside className="notifications">
            <header>
              <div>
                <h2>Obaveštenja</h2>
                <p>{unread > 0 ? `${unread} nepročitanih` : 'Sve je pročitano'}</p>
              </div>
              <div className="notifications-actions">
                <button type="button" onClick={markAll} title="Označi sve kao pročitano">
                  <ShieldCheck size={17} />
                </button>
                <button type="button" onClick={() => setNotificationsOpen(false)}>
                  <X size={18} />
                </button>
              </div>
            </header>
            <div className="notifications-list">
              {items.length === 0 && <p className="muted">Nema obaveštenja.</p>}
              {items.map((item) => (
                <div key={item.id} className={`notification ${item.read ? '' : 'unread'}`}>
                  <span className={`notification-dot type-${item.type?.toLowerCase()}`} />
                  <span className="notification-body">
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <small>{relative(item.createdAt)}</small>
                  </span>
                </div>
              ))}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
