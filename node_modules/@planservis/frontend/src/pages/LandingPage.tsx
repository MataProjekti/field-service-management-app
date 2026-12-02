import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  CloudOff,
  CreditCard,
  FileCheck2,
  Gauge,
  Layers,
  MapPinned,
  Menu,
  Package,
  PenLine,
  Route,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Users,
  Wand2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { Logo, Spinner } from '../components/ui';
import { money } from '../lib/format';

interface Plan {
  id: string;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  technicianLimit: number;
  branchLimit: number;
  popular?: boolean;
  features: string[];
}

const FEATURES = [
  {
    icon: Wand2,
    title: 'Automatska dodela naloga',
    text: 'Sistem bira tehničara po veštini, gradu, udaljenosti i opterećenju — vi samo potvrdite.',
    tone: 'teal',
  },
  {
    icon: CalendarDays,
    title: 'Kalendar i dnevne rute',
    text: 'Nedeljni pregled po tehničarima, optimizovane rute i mapa svih intervencija za taj dan.',
    tone: 'blue',
  },
  {
    icon: CloudOff,
    title: 'Rad offline, bez izgovora',
    text: 'Terenski režim radi i bez signala. Izveštaji, fotografije i potpisi se sinhronizuju kasnije.',
    tone: 'amber',
  },
  {
    icon: FileCheck2,
    title: 'Foto, potpis i PDF',
    text: 'Pre/posle fotografije, digitalni potpis klijenta i profesionalan servisni izveštaj u jednom kliku.',
    tone: 'violet',
  },
  {
    icon: Package,
    title: 'Magacin i fakture',
    text: 'Evidencija delova, automatsko skidanje sa stanja i faktura sa PDV-om direktno iz naloga.',
    tone: 'rose',
  },
  {
    icon: BarChart3,
    title: 'Profitabilnost po nalogu',
    text: 'Prihod, troškovi delova, radni sati i marža — jasno, bez Excel tabela i nagađanja.',
    tone: 'green',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Uvezite klijente i opremu',
    text: 'Lokacije, kontakt osobe, oprema, garancije i ugovori o održavanju — sve na jednom mestu.',
    icon: Layers,
  },
  {
    number: '02',
    title: 'Kreirajte nalog i pustite sistem',
    text: 'Izaberite klijenta i prioritet. PlanServis predlaže tehničara i zakazuje termin.',
    icon: ClipboardCheck,
  },
  {
    number: '03',
    title: 'Završite na terenu, fakturišite odmah',
    text: 'Tehničar popuni izveštaj, klijent potpiše, a faktura i PDF izveštaj su spremni za minut.',
    icon: Banknote,
  },
];

const FAQ = [
  {
    q: 'Koliko traje uvođenje sistema?',
    a: 'Za tim do 10 tehničara uvođenje traje jedan radni dan. Uvozimo klijente, opremu i otvorene naloge, a vaš tim dobija obuku od 45 minuta. Za veće timove pravimo plan uvođenja po fazama.',
  },
  {
    q: 'Da li tehničari mogu da rade bez interneta?',
    a: 'Da. Terenski režim je PWA aplikacija koja čuva izmene lokalno kada nema signala. Kada se veza vrati, nalog, fotografije i potpis se automatski sinhronizuju.',
  },
  {
    q: 'Kako se obračunava pretplata?',
    a: 'Pretplata je mesečna ili godišnja, po paketu — ne po nalogu. Starter pokriva 3 tehničara, Professional 15, a Business neograničen broj uz napredne izveštaje i integracije.',
  },
  {
    q: 'Da li su podaci bezbedni?',
    a: 'Podaci se čuvaju u PostgreSQL bazi sa šifrovanim pristupom, a svaka promena se beleži u audit logu. Pristup je razdvojen po rolama: administrator, dispečer, tehničar i klijent.',
  },
  {
    q: 'Može li klijent sam da prijavi kvar?',
    a: 'Da. Klijentski portal omogućava prijavu kvara, praćenje statusa, pregled opreme, garancija, istorije servisa i faktura — bez poziva i emailova.',
  },
];

function Sparkline() {
  return (
    <svg viewBox="0 0 120 40" className="sparkline" aria-hidden>
      <path d="M2 32 L18 27 L34 29 L50 20 L66 22 L82 12 L98 15 L118 4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function HeroMock() {
  return (
    <div className="hero-visual" aria-hidden>
      <div className="hero-glow" />
      <div className="mock-window">
        <div className="mock-topbar">
          <div className="mock-dots"><i /><i /><i /></div>
          <span>PlanServis24/7 · Pregled</span>
          <span className="mock-live"><i /> Uživo</span>
        </div>
        <div className="mock-body">
          <div className="mock-side">
            <span className="mock-logo">P</span>
            {[0, 1, 2, 3, 4, 5].map((item) => <i key={item} className={item === 0 ? 'active' : ''} />)}
          </div>
          <div className="mock-main">
            <div className="mock-head">
              <div>
                <small>Ponedeljak, 02. decembar</small>
                <strong>Danas imate 8 intervencija</strong>
              </div>
              <span className="mock-btn">+ Novi nalog</span>
            </div>
            <div className="mock-kpis">
              <div><span>Prihod ovog meseca</span><strong>324.000 RSD</strong><small className="up"><Sparkline /></small></div>
              <div><span>SLA ispunjenost</span><strong>98,4%</strong><small className="up">▲ 2,1%</small></div>
              <div><span>Prosečno trajanje</span><strong>2h 48m</strong><small className="down">▼ 12 min</small></div>
            </div>
            <div className="mock-chart">
              <div className="mock-chart-head"><span>Prihod po mesecima</span><small>2026</small></div>
              <div className="mock-bars">
                {[44, 58, 51, 72, 63, 88, 76, 96, 84, 100, 91, 74].map((height, index) => (
                  <i key={index} style={{ height: `${height}%` }} className={index === 9 ? 'peak' : ''} />
                ))}
              </div>
            </div>
            <div className="mock-today">
              <div className="mock-today-head"><span>Današnja trasa</span><small>3 tehničara</small></div>
              {[
                { time: '09:00', name: 'Hotel Park — Lift B', tech: 'Nenad I.', color: '#d97706' },
                { time: '11:30', name: 'Klinika Vita — HVAC', tech: 'Milan Đ.', color: '#0891b2' },
                { time: '14:00', name: 'Čovek Group — Server', tech: 'Ana S.', color: '#7c3aed' },
              ].map((row) => (
                <div className="mock-row" key={row.time}>
                  <span className="mock-time">{row.time}</span>
                  <span className="mock-line" style={{ background: row.color }} />
                  <span className="mock-row-text"><strong>{row.name}</strong><small>{row.tech}</small></span>
                  <span className="mock-check"><Check size={11} /></span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="float-card float-assign">
        <span className="float-icon"><Wand2 size={16} /></span>
        <div>
          <small>Automatska dodela</small>
          <strong>Milan Đorđević</strong>
          <span>HVAC · 2,4 km · bez naloga</span>
        </div>
      </div>
      <div className="float-card float-sla">
        <span className="float-ring"><b>98%</b></span>
        <div><small>SLA ispunjenost</small><strong>Iznad cilja</strong></div>
      </div>
      <div className="float-card float-sync">
        <span className="float-icon amber"><CloudOff size={16} /></span>
        <div><small>Offline režim</small><strong>3 izmene sačuvane</strong><span>Sinhronizacija čim se vrati signal</span></div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [yearly, setYearly] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', company: '', phone: '', teamSize: '4-10', plan: 'PROFESSIONAL', message: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    api<{ plans: Plan[] }>('/api/public/plans')
      .then((data) => setPlans(data.plans))
      .catch(() => setPlans([]));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!form.name || !form.email || !form.company) {
      setFormError('Popunite ime, email i naziv firme.');
      return;
    }
    setSending(true);
    try {
      await api('/api/public/demo-requests', { method: 'POST', body: form });
      setSent(true);
    } catch (err: any) {
      setFormError(err.message ?? 'Zahtev nije moguće poslati.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-container header-inner">
          <Link to="/" className="landing-logo"><Logo /></Link>
          <nav className={`landing-nav ${mobileNav ? 'open' : ''}`}>
            <a href="#funkcionalnosti" onClick={() => setMobileNav(false)}>Funkcionalnosti</a>
            <a href="#kako-radi" onClick={() => setMobileNav(false)}>Kako radi</a>
            <a href="#paketi" onClick={() => setMobileNav(false)}>Paketi</a>
            <a href="#pitanja" onClick={() => setMobileNav(false)}>Pitanja</a>
            <Link to="/prijava" className="nav-login" onClick={() => setMobileNav(false)}>Prijava</Link>
            <a href="#demo" className="btn btn-primary btn-sm" onClick={() => setMobileNav(false)}>Zatraži demo</a>
          </nav>
          <button type="button" className="mobile-nav-toggle" onClick={() => setMobileNav((open) => !open)}>
            {mobileNav ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="landing-container hero-grid">
          <div className="hero-copy">
            <span className="hero-badge"><Sparkles size={14} /> Automatska dodela tehničara je tu</span>
            <h1>
              Terenski servis koji se<br />
              <span>sam organizuje.</span>
            </h1>
            <p>
              PlanServis24/7 povezuje klijente, tehničare, opremu i fakture u jedan sistem.
              Manje telefoniranja, manje papira — više završenih intervencija.
            </p>
            <div className="hero-actions">
              <a href="#demo" className="btn btn-primary btn-lg">Zatraži besplatan demo <ArrowRight size={18} /></a>
              <Link to="/prijava" className="btn btn-secondary btn-lg">Uđi u demo nalog</Link>
            </div>
            <div className="hero-trust">
              <span><BadgeCheck size={16} /> Bez podataka o kartici</span>
              <span><Clock3 size={16} /> Uvođenje za 1 dan</span>
              <span><ShieldCheck size={16} /> Podaci u EU</span>
            </div>
          </div>
          <HeroMock />
        </div>
      </section>

      <section className="logo-strip">
        <div className="landing-container">
          <p>Poverenje servisnih timova koji svakog dana rešavaju kvarove</p>
          <div className="logo-row">
            <span>ČOVEK GROUP</span>
            <span>HOTEL PARK</span>
            <span>PANONIJA LOGISTIKA</span>
            <span>KLINIKA VITA</span>
            <span>TERMO NOVA</span>
          </div>
        </div>
      </section>

      <section className="metrics-band">
        <div className="landing-container metrics-grid">
          {[
            ['12.400+', 'završenih intervencija'],
            ['98,4%', 'ispunjenih SLA rokova'],
            ['2h 48m', 'prosečno trajanje naloga'],
            ['24/7', 'podrška za terenske timove'],
          ].map(([value, text]) => (
            <div key={text}><strong>{value}</strong><span>{text}</span></div>
          ))}
        </div>
      </section>

      <section className="landing-section" id="funkcionalnosti">
        <div className="landing-container">
          <div className="section-heading">
            <span className="eyebrow">Sve što servisna firma traži</span>
            <h2>Od prijave kvara do naplaćene fakture.</h2>
            <p>Bez pet alata i tri Excel tabele. Jedan sistem vodi ceo životni ciklus intervencije.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article className={`feature-card tone-${feature.tone}`} key={feature.title}>
                  <span className="feature-icon"><Icon size={22} /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="landing-section alt" id="kako-radi">
        <div className="landing-container">
          <div className="section-heading">
            <span className="eyebrow">Kako radi</span>
            <h2>Uvedite red u servis u tri koraka.</h2>
            <p>Ne menjate način na koji vaš tim radi — samo uklanjate haos oko njega.</p>
          </div>
          <div className="steps-grid">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div className="step-card" key={step.number}>
                  <div className="step-top">
                    <span className="step-number">{step.number}</span>
                    <span className="step-icon"><Icon size={20} /></span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                  {index < STEPS.length - 1 && <span className="step-arrow"><ArrowRight size={18} /></span>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-container split-feature">
          <div className="split-visual">
            <div className="field-phone">
              <div className="field-phone-head">
                <span>09:41</span>
                <span>PlanServis · Teren</span>
              </div>
              <div className="field-phone-body">
                <div className="field-alert"><Clock3 size={15} /><span><strong>Nalog PS-2026-0146</strong> počinje za 20 min</span></div>
                <div className="field-order">
                  <span className="field-order-tag">LIFT · URGENTNO</span>
                  <strong>Kvar lifta — zadržava se na 3. spratu</strong>
                  <span>Hotel Park · Bulevar oslobođenja 12</span>
                  <div className="field-order-actions">
                    <span className="field-start">Započni</span>
                    <span className="field-call">Pozovi</span>
                  </div>
                </div>
                <div className="field-section">
                  <span className="field-label">Fotografije pre intervencije</span>
                  <div className="field-photos"><i /><i /><i className="add">+</i></div>
                </div>
                <div className="field-section">
                  <span className="field-label">Izveštaj tehničara</span>
                  <div className="field-textarea">Zamenjen senzor pozicije, lift testiran kroz 12 vožnji…</div>
                </div>
                <div className="field-offline"><CloudOff size={14} /> Sačuvano lokalno · biće sinhronizovano</div>
              </div>
            </div>
            <div className="split-badge"><Smartphone size={18} /><span>Radi i bez signala<br /><strong>PWA terenski režim</strong></span></div>
          </div>
          <div className="split-copy">
            <span className="eyebrow">Terenski režim</span>
            <h2>Tehničar radi. Sistem beleži.</h2>
            <p>
              Tehničari dobijaju dnevni raspored, navigaciju, istoriju opreme i obrasce na telefonu.
              Svaki korak se beleži — od dolaska do potpisa klijenta.
            </p>
            <ul className="check-list">
              {[
                'Dnevna ruta sa vremenima i kontaktima',
                'Foto dokumentacija pre i posle intervencije',
                'Digitalni potpis klijenta na ekranu',
                'Automatski PDF servisni izveštaj',
                'Offline rad sa kasnijom sinhronizacijom',
                'Skeniranje QR koda opreme',
              ].map((item) => <li key={item}><Check size={16} /> {item}</li>)}
            </ul>
            <a href="#demo" className="text-link">Pogledajte terenski režim uživo <ArrowRight size={16} /></a>
          </div>
        </div>
      </section>

      <section className="landing-section alt">
        <div className="landing-container split-feature reverse">
          <div className="split-copy">
            <span className="eyebrow">Za vlasnike i menadžere</span>
            <h2>Znate tačno gde vam odlazi novac.</h2>
            <p>
              Svaki nalog nosi svoju cenu: radni sati, delovi, put, PDV. Izveštaji pokazuju maržu
              po klijentu, tehničaru i vrsti opreme — ne samo promet.
            </p>
            <ul className="check-list">
              {[
                'Profitabilnost po nalogu, klijentu i tehničaru',
                'Naplata, potraživanja i dospela dugovanja',
                'Iskorišćenost tima i SLA po prioritetu',
                'Garancije i ugovori o održavanju',
                'Izvoz u CSV i PDF za računovodstvo',
              ].map((item) => <li key={item}><Check size={16} /> {item}</li>)}
            </ul>
          </div>
          <div className="report-visual">
            <div className="report-card">
              <div className="report-head"><span>Profitabilnost · novembar</span><small>Izvoz</small></div>
              <div className="report-big"><strong>245.508 RSD</strong><span className="up">+18,2%</span></div>
              <div className="report-bars">
                {[
                  ['Prihod', 100, '#0f766e'],
                  ['Troškovi delova', 38, '#f59e0b'],
                  ['Rad tehničara', 31, '#8b5cf6'],
                  ['Marža', 42, '#10b981'],
                ].map(([name, width, color]) => (
                  <div key={name as string}>
                    <span>{name}</span>
                    <i><b style={{ width: `${width}%`, background: color as string }} /></i>
                  </div>
                ))}
              </div>
              <div className="report-rows">
                {[
                  ['Hotel Park', '207.168', '61%'],
                  ['Čovek Group', '135.480', '48%'],
                  ['Klinika Vita', '106.620', '52%'],
                ].map(([name, value, margin]) => (
                  <div key={name}><span>{name}</span><strong>{value} RSD</strong><small>{margin}</small></div>
                ))}
              </div>
            </div>
            <div className="report-float"><Gauge size={18} /><div><small>Iskorišćenost tima</small><strong>84%</strong></div></div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="paketi">
        <div className="landing-container">
          <div className="section-heading">
            <span className="eyebrow">Paketi</span>
            <h2>Transparentno, bez skrivenih troškova.</h2>
            <p>Izaberite paket prema veličini tima. Promena paketa je moguća u svakom trenutku.</p>
            <div className="billing-toggle">
              <button type="button" className={!yearly ? 'active' : ''} onClick={() => setYearly(false)}>Mesečno</button>
              <button type="button" className={yearly ? 'active' : ''} onClick={() => setYearly(true)}>
                Godišnje <span>−2 meseca</span>
              </button>
            </div>
          </div>
          {!plans ? (
            <div className="pricing-loading"><Spinner /> Učitavanje paketa…</div>
          ) : (
            <div className="pricing-grid">
              {plans.map((plan) => {
                const price = yearly ? plan.priceYearly : plan.priceMonthly;
                return (
                  <article key={plan.id} className={`pricing-card ${plan.popular ? 'popular' : ''}`}>
                    {plan.popular && <span className="pricing-ribbon">Najpopularniji</span>}
                    <div className="pricing-head">
                      <h3>{plan.name}</h3>
                      <p>{plan.tagline}</p>
                    </div>
                    <div className="pricing-price">
                      <strong>{money(price, true).replace(' RSD', '')}<small> €</small></strong>
                      <span>/{yearly ? 'godina' : 'mesec'}</span>
                    </div>
                    <small className="pricing-note">
                      {plan.technicianLimit >= 999 ? 'Neograničen broj tehničara' : `Do ${plan.technicianLimit} tehničara`}
                      {' · '}
                      {plan.branchLimit >= 999 ? 'neograničeno poslovnica' : `${plan.branchLimit} poslovnica`}
                    </small>
                    <ul>
                      {plan.features.map((feature) => <li key={feature}><Check size={15} /> {feature}</li>)}
                    </ul>
                    <a href={`#demo`} className={`btn ${plan.popular ? 'btn-primary' : 'btn-secondary'} btn-block`}>
                      {plan.id === 'BUSINESS' ? 'Kontaktirajte nas' : 'Započni sa ' + plan.name}
                    </a>
                  </article>
                );
              })}
            </div>
          )}
          <p className="pricing-foot">Sve cene su bez PDV-a. Bez naplate kartice u demo periodu. Otkazivanje u svakom trenutku.</p>
        </div>
      </section>

      <section className="landing-section alt">
        <div className="landing-container">
          <div className="section-heading">
            <span className="eyebrow">Iskustva</span>
            <h2>Manje administracije. Više završenih poslova.</h2>
          </div>
          <div className="quote-grid">
            <blockquote className="quote-card">
              <div className="stars">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={15} fill="currentColor" />)}</div>
              <p>„Pre smo dnevni raspored pravili u Viber grupi. Sada dispečer ujutru vidi sve rute, a ja tačno znam koliko je svaki nalog zaradio.“</p>
              <footer><span className="quote-avatar">NP</span><div><strong>Nikola Petrović</strong><span>Direktor, PlanServis24/7</span></div></footer>
            </blockquote>
            <blockquote className="quote-card">
              <div className="stars">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={15} fill="currentColor" />)}</div>
              <p>„Na terenu nemam signal u pola podruma. Popunim izveštaj, uslikam, klijent potpiše — i sve se samo pošalje kad izađem.“</p>
              <footer><span className="quote-avatar">MD</span><div><strong>Milan Đorđević</strong><span>Servisni tehničar, HVAC</span></div></footer>
            </blockquote>
          </div>
        </div>
      </section>

      <section className="landing-section" id="pitanja">
        <div className="landing-container faq-layout">
          <div className="section-heading left">
            <span className="eyebrow">Česta pitanja</span>
            <h2>Imate pitanje? Imamo odgovor.</h2>
            <p>Ako nešto nije jasno, javite se — odgovaramo istog radnog dana.</p>
            <a href="#demo" className="text-link">Razgovarajte sa nama <ArrowRight size={16} /></a>
          </div>
          <div className="faq-list">
            {FAQ.map((item, index) => (
              <div key={item.q} className={`faq-item ${openFaq === index ? 'open' : ''}`}>
                <button type="button" onClick={() => setOpenFaq(openFaq === index ? null : index)}>
                  <span>{item.q}</span>
                  <ChevronDown size={18} />
                </button>
                {openFaq === index && <p>{item.a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="demo-section" id="demo">
        <div className="landing-container demo-grid">
          <div className="demo-copy">
            <span className="hero-badge light"><Zap size={14} /> Demo u 30 minuta</span>
            <h2>Vidite PlanServis24/7 na vašim podacima.</h2>
            <p>
              Pokažemo vam ceo tok: prijava kvara, dodela tehničara, terenski izveštaj, potpis i faktura.
              Bez prezentacije od 40 slajdova.
            </p>
            <ul className="check-list light">
              <li><Check size={16} /> Demo prilagođen vašoj vrsti servisa</li>
              <li><Check size={16} /> Odgovori na pitanja o migraciji podataka</li>
              <li><Check size={16} /> Procena cene za vaš tim</li>
            </ul>
            <div className="demo-contact">
              <span><strong>office@planservis247.rs</strong></span>
              <span><strong>+381 11 2400 247</strong></span>
            </div>
          </div>
          <div className="demo-form-card">
            {sent ? (
              <div className="demo-success">
                <span><BadgeCheck size={28} /></span>
                <h3>Zahtev je poslat!</h3>
                <p>Hvala, {form.name.split(' ')[0]}. Kontaktiraćemo vas u roku od jednog radnog dana na <strong>{form.email}</strong>.</p>
                <button type="button" className="btn btn-secondary" onClick={() => { setSent(false); setForm({ ...form, message: '' }); }}>
                  Pošalji još jedan zahtev
                </button>
              </div>
            ) : (
              <form onSubmit={submit}>
                <h3>Zatražite demo</h3>
                <div className="form-grid two">
                  <label className="field">
                    <span className="field-label">Ime i prezime *</span>
                    <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Petar Petrović" required />
                  </label>
                  <label className="field">
                    <span className="field-label">Poslovni email *</span>
                    <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="petar@firma.rs" required />
                  </label>
                  <label className="field">
                    <span className="field-label">Naziv firme *</span>
                    <input className="input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Vaša firma d.o.o." required />
                  </label>
                  <label className="field">
                    <span className="field-label">Telefon</span>
                    <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+381 60 123 4567" />
                  </label>
                  <label className="field">
                    <span className="field-label">Broj tehničara</span>
                    <select className="input select" value={form.teamSize} onChange={(e) => setForm({ ...form, teamSize: e.target.value })}>
                      <option value="1-3">1–3</option>
                      <option value="4-10">4–10</option>
                      <option value="11-25">11–25</option>
                      <option value="25+">25+</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Paket</span>
                    <select className="input select" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                      <option value="STARTER">Starter</option>
                      <option value="PROFESSIONAL">Professional</option>
                      <option value="BUSINESS">Business</option>
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span className="field-label">Šta vas najviše zanima?</span>
                  <textarea className="input textarea" rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="npr. trenutno koristimo Excel i Viber grupu…" />
                </label>
                {formError && <p className="form-error">{formError}</p>}
                <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={sending}>
                  {sending ? 'Šaljem…' : 'Prijavite se za demo'}
                </button>
                <small className="form-note">Slanjem zahteva prihvatate da vas kontaktiramo u vezi sa demo prezentacijom.</small>
              </form>
            )}
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-container">
          <div className="footer-grid">
            <div className="footer-brand">
              <Logo light />
              <p>Kompletna platforma za upravljanje terenskim servisom, tehničarima i odnosima sa klijentima.</p>
              <div className="footer-contact">
                <span>Bulevar kralja Aleksandra 73, Beograd</span>
                <span>office@planservis247.rs · +381 11 2400 247</span>
              </div>
            </div>
            <div>
              <h4>Proizvod</h4>
              <a href="#funkcionalnosti">Funkcionalnosti</a>
              <a href="#paketi">Paketi</a>
              <a href="#kako-radi">Kako radi</a>
              <a href="#demo">Zatraži demo</a>
            </div>
            <div>
              <h4>Za koga</h4>
              <span>HVAC i klimatizacija</span>
              <span>Liftovi i dizalice</span>
              <span>Elektro i industrija</span>
              <span>IT i mreže</span>
            </div>
            <div>
              <h4>Kompanija</h4>
              <span>O nama</span>
              <span>Uslovi korišćenja</span>
              <span>Politika privatnosti</span>
              <span>Kontakt</span>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} PlanServis24/7 d.o.o. Sva prava zadržana.</span>
            <span>Napravljeno za servisne timove koji ne staju.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
