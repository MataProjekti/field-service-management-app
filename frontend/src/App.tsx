import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, homeForRole } from './lib/auth';
import { ToastProvider } from './lib/toast';
import { AppShell } from './components/AppShell';
import { PortalShell } from './components/PortalShell';
import { Loading } from './components/ui';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkOrdersPage } from './pages/WorkOrdersPage';
import { WorkOrderDetailPage } from './pages/WorkOrderDetailPage';
import { CalendarPage } from './pages/CalendarPage';
import { RoutesPage } from './pages/RoutesPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientDetailPage } from './pages/ClientDetailPage';
import { EquipmentPage } from './pages/EquipmentPage';
import { TechniciansPage } from './pages/TechniciansPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { InvoiceDetailPage } from './pages/InvoiceDetailPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { FieldModePage } from './pages/FieldModePage';
import {
  PortalDashboardPage,
  PortalEquipmentPage,
  PortalInvoicesPage,
  PortalOrderDetailPage,
  PortalOrdersPage,
  PortalProfilePage,
  PortalRequestPage,
} from './pages/PortalPages';
import { NotFoundPage } from './pages/NotFoundPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function RequireStaff() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Proveravam pristup…" />;
  if (!user) return <Navigate to="/prijava" replace />;
  if (user.role === 'CLIENT') return <Navigate to="/portal" replace />;
  return <AppShell />;
}

function RequireClient() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Proveravam pristup…" />;
  if (!user) return <Navigate to="/prijava" replace />;
  if (user.role !== 'CLIENT') return <Navigate to={homeForRole(user.role)} replace />;
  return <PortalShell />;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Proveravam sesiju…" />;
  if (user) return <Navigate to={homeForRole(user.role)} replace />;
  return <LoginPage />;
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/prijava" element={<LoginRoute />} />

            <Route path="/app" element={<RequireStaff />}>
              <Route index element={<DashboardPage />} />
              <Route path="nalozi" element={<WorkOrdersPage />} />
              <Route path="nalozi/:id" element={<WorkOrderDetailPage />} />
              <Route path="kalendar" element={<CalendarPage />} />
              <Route path="rute" element={<RoutesPage />} />
              <Route path="klijenti" element={<ClientsPage />} />
              <Route path="klijenti/:id" element={<ClientDetailPage />} />
              <Route path="oprema" element={<EquipmentPage />} />
              <Route path="tehnicari" element={<TechniciansPage />} />
              <Route path="fakture" element={<InvoicesPage />} />
              <Route path="fakture/:id" element={<InvoiceDetailPage />} />
              <Route path="izvestaji" element={<ReportsPage />} />
              <Route path="terenski" element={<FieldModePage />} />
              <Route path="podesavanja" element={<SettingsPage />} />
            </Route>

            <Route path="/portal" element={<RequireClient />}>
              <Route index element={<PortalDashboardPage />} />
              <Route path="zahtev" element={<PortalRequestPage />} />
              <Route path="intervencije" element={<PortalOrdersPage />} />
              <Route path="intervencije/:id" element={<PortalOrderDetailPage />} />
              <Route path="oprema" element={<PortalEquipmentPage />} />
              <Route path="fakture" element={<PortalInvoicesPage />} />
              <Route path="profil" element={<PortalProfilePage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
