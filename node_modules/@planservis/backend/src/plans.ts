export interface Plan {
  id: 'STARTER' | 'PROFESSIONAL' | 'BUSINESS';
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

export const PLANS: Plan[] = [
  {
    id: 'STARTER',
    name: 'Starter',
    tagline: 'Za manje servisne timove koje tek digitalizuju poslovanje.',
    priceMonthly: 29,
    priceYearly: 290,
    currency: 'EUR',
    technicianLimit: 3,
    branchLimit: 1,
    features: [
      'Do 3 tehničara',
      '1 poslovnica',
      'Klijenti, lokacije i oprema',
      'Radni nalozi i kalendar',
      'Digitalni potpis i PDF izveštaji',
      'Fakture i osnovni izveštaji',
      'Email podrška',
    ],
  },
  {
    id: 'PROFESSIONAL',
    name: 'Professional',
    tagline: 'Kompletna operativa za servisne firme koje rastu.',
    priceMonthly: 69,
    priceYearly: 690,
    currency: 'EUR',
    technicianLimit: 15,
    branchLimit: 3,
    popular: true,
    features: [
      'Do 15 tehničara',
      'Do 3 poslovnice',
      'Automatsko dodeljivanje tehničara',
      'Kalendar, rute i mapa intervencija',
      'Terenski režim i rad offline',
      'Foto dokumentacija pre/posle',
      'Magacin i evidencija delova',
      'Garancije i ugovori o održavanju',
      'Profitabilnost i napredni izveštaji',
      'Prioritetna podrška',
    ],
  },
  {
    id: 'BUSINESS',
    name: 'Business',
    tagline: 'Za firme sa više poslovnica i većim timovima.',
    priceMonthly: 149,
    priceYearly: 1490,
    currency: 'EUR',
    technicianLimit: 999,
    branchLimit: 999,
    features: [
      'Neograničen broj tehničara',
      'Neograničen broj poslovnica',
      'Sve iz Professional paketa',
      'Korisničke role i napredne dozvole',
      'Audit log i istorija promena',
      'Integracije (API, webhooks, S3)',
      'Prilagođeni brending dokumenata',
      'Uvoz podataka i onboarding',
      'Namenski account manager',
      'SLA podrška 24/7',
    ],
  },
];

export function planById(id: string): Plan {
  return PLANS.find((plan) => plan.id === id) ?? PLANS[1];
}
