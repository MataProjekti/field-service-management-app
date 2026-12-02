import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useAuth, homeForRole } from '../lib/auth';
import { Button, Field, Input, Logo } from '../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@admin.com');
  const [password, setPassword] = useState('admin');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email.trim(), password);
      navigate(homeForRole(user.role), { replace: true });
    } catch (err: any) {
      setError(err.message ?? 'Prijava nije uspela.');
    } finally {
      setBusy(false);
    }
  };

  const fill = (role: 'admin' | 'client') => {
    if (role === 'admin') {
      setEmail('admin@admin.com');
      setPassword('admin');
    } else {
      setEmail('covek@covek.com');
      setPassword('covek');
    }
    setError('');
  };

  return (
    <div className="login-page">
      <aside className="login-aside">
        <Link to="/" className="login-back"><ArrowLeft size={16} /> Nazad na sajt</Link>
        <div className="login-aside-content">
          <Logo light />
          <h1>Vaš servisni tim,<br />konačno na istom mestu.</h1>
          <p>
            Radni nalozi, kalendar, terenski režim, oprema, fakture i izveštaji — u jednoj
            platformi napravljenoj za servisne firme.
          </p>
          <ul className="login-benefits">
            <li><BadgeCheck size={17} /> Automatska dodela po veštinama i lokaciji</li>
            <li><BadgeCheck size={17} /> Offline terenski režim sa sinhronizacijom</li>
            <li><BadgeCheck size={17} /> Potpis, fotografije i PDF izveštaj</li>
            <li><BadgeCheck size={17} /> Profitabilnost po nalogu i klijentu</li>
          </ul>
          <div className="login-aside-card">
            <Sparkles size={17} />
            <div>
              <strong>Demo okruženje je spremno</strong>
              <span>Uđite sa jednim od demo naloga ispod i istražite sve funkcije.</span>
            </div>
          </div>
        </div>
        <div className="login-aside-foot">
          <ShieldCheck size={15} /> Podaci u demo okruženju su ilustrativni.
        </div>
      </aside>

      <main className="login-main">
        <div className="login-mobile-logo"><Logo /></div>
        <div className="login-card">
          <div className="login-card-head">
            <span className="eyebrow">Dobro došli nazad</span>
            <h2>Prijavite se</h2>
            <p>Izaberite demo nalog ili unesite svoje podatke.</p>
          </div>

          <div className="demo-accounts">
            <button type="button" className={email === 'admin@admin.com' ? 'active' : ''} onClick={() => fill('admin')}>
              <span className="demo-account-icon admin"><BriefcaseBusiness size={18} /></span>
              <span>
                <strong>Administrator</strong>
                <small>admin@admin.com / admin</small>
              </span>
              <ArrowRight size={16} />
            </button>
            <button type="button" className={email === 'covek@covek.com' ? 'active' : ''} onClick={() => fill('client')}>
              <span className="demo-account-icon client"><UserRound size={18} /></span>
              <span>
                <strong>Klijent</strong>
                <small>covek@covek.com / covek</small>
              </span>
              <ArrowRight size={16} />
            </button>
          </div>

          <div className="login-divider"><span>ili unesite podatke</span></div>

          <form onSubmit={submit} className="login-form">
            <Field label="Email adresa">
              <div className="input-icon">
                <Mail size={17} />
                <Input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="vase@ime.rs"
                  required
                />
              </div>
            </Field>
            <Field label="Lozinka">
              <div className="input-icon">
                <LockKeyhole size={17} />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  className="input-icon-action"
                  onClick={() => setShowPassword((show) => !show)}
                  aria-label={showPassword ? 'Sakrij lozinku' : 'Prikaži lozinku'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Field>
            {error && <div className="login-error">{error}</div>}
            <Button type="submit" size="lg" loading={busy} className="btn-block">
              Prijavi se <ArrowRight size={17} />
            </Button>
          </form>

          <p className="login-note">
            Nemate nalog? <a href="mailto:office@planservis247.rs?subject=PlanServis24/7 pristup">Kontaktirajte prodaju</a> i
            kreiraćemo vam demo pristup.
          </p>
        </div>
        <div className="login-legal">
          <span>© {new Date().getFullYear()} PlanServis24/7</span>
          <span>Privatnost</span>
          <span>Uslovi</span>
        </div>
      </main>
    </div>
  );
}
