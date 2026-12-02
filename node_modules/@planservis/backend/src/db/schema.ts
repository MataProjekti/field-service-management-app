export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS companies (
  id serial PRIMARY KEY,
  name text NOT NULL,
  legal_name text,
  slug text UNIQUE NOT NULL,
  email text,
  phone text,
  address text,
  city text,
  tax_id text,
  plan text NOT NULL DEFAULT 'PROFESSIONAL' CHECK (plan IN ('STARTER','PROFESSIONAL','BUSINESS')),
  subscription_status text NOT NULL DEFAULT 'ACTIVE' CHECK (subscription_status IN ('TRIAL','ACTIVE','PAST_DUE','CANCELLED')),
  trial_ends_at timestamptz,
  billing_email text,
  tax_rate double precision NOT NULL DEFAULT 20,
  invoice_prefix text NOT NULL DEFAULT 'PS',
  logo_url text,
  primary_color text DEFAULT '#0f766e',
  website text,
  bank_name text,
  bank_account text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS branches (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  city text,
  phone text,
  email text,
  manager_name text,
  lat double precision,
  lng double precision,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'COMPANY' CHECK (type IN ('COMPANY','INDIVIDUAL')),
  tax_id text,
  email text,
  phone text,
  address text,
  city text,
  notes text,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PROSPECT','INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS locations (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  city text,
  postal_code text,
  contact_name text,
  contact_phone text,
  access_notes text,
  lat double precision,
  lng double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS equipment (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  location_id integer REFERENCES locations(id) ON DELETE SET NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'OTHER' CHECK (category IN ('HVAC','ELEVATOR','IT','ELECTRICAL','INDUSTRIAL','OTHER')),
  brand text,
  model text,
  serial_number text,
  install_date date,
  warranty_until date,
  criticality text NOT NULL DEFAULT 'NORMAL' CHECK (criticality IN ('LOW','NORMAL','HIGH','CRITICAL')),
  notes text,
  qr_token text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'OPERATIONAL' CHECK (status IN ('OPERATIONAL','NEEDS_SERVICE','OUT_OF_SERVICE')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer REFERENCES clients(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'CLIENT' CHECK (role IN ('ADMIN','DISPATCHER','TECHNICIAN','CLIENT')),
  active boolean NOT NULL DEFAULT true,
  avatar_color text DEFAULT '#0f766e',
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS technicians (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  branch_id integer REFERENCES branches(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text,
  phone text,
  skills text[] NOT NULL DEFAULT '{}',
  home_city text,
  lat double precision,
  lng double precision,
  available boolean NOT NULL DEFAULT true,
  hourly_rate double precision NOT NULL DEFAULT 0,
  color text DEFAULT '#0f766e',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS parts (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text,
  category text DEFAULT 'OTHER',
  stock double precision NOT NULL DEFAULT 0,
  min_stock double precision NOT NULL DEFAULT 0,
  unit_price double precision NOT NULL DEFAULT 0,
  cost_price double precision NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS work_orders (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  location_id integer REFERENCES locations(id) ON DELETE SET NULL,
  equipment_id integer REFERENCES equipment(id) ON DELETE SET NULL,
  branch_id integer REFERENCES branches(id) ON DELETE SET NULL,
  technician_id integer REFERENCES technicians(id) ON DELETE SET NULL,
  order_number text NOT NULL,
  title text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'OTHER' CHECK (category IN ('HVAC','ELEVATOR','IT','ELECTRICAL','INDUSTRIAL','OTHER')),
  priority text NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT')),
  status text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ASSIGNED','SCHEDULED','IN_PROGRESS','ON_HOLD','COMPLETED','CANCELLED')),
  source text NOT NULL DEFAULT 'ADMIN' CHECK (source IN ('ADMIN','CLIENT_PORTAL','CONTRACT')),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  sla_due_at timestamptz,
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  assigned_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  labor_hours double precision NOT NULL DEFAULT 0,
  labor_rate double precision NOT NULL DEFAULT 0,
  report_notes text,
  resolution_summary text,
  signature_name text,
  signature_data text,
  follow_up_needed boolean NOT NULL DEFAULT false,
  warranty_claim boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, order_number)
);

CREATE TABLE IF NOT EXISTS work_order_parts (
  id serial PRIMARY KEY,
  work_order_id integer NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  part_id integer REFERENCES parts(id) ON DELETE SET NULL,
  name text NOT NULL,
  sku text,
  quantity double precision NOT NULL DEFAULT 1,
  unit_price double precision NOT NULL DEFAULT 0,
  cost_price double precision NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS work_order_photos (
  id serial PRIMARY KEY,
  work_order_id integer NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'AFTER' CHECK (kind IN ('BEFORE','AFTER')),
  file_path text NOT NULL,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  work_order_id integer REFERENCES work_orders(id) ON DELETE SET NULL,
  number text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SENT','PAID','OVERDUE','CANCELLED')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz,
  paid_at timestamptz,
  subtotal double precision NOT NULL DEFAULT 0,
  tax_rate double precision NOT NULL DEFAULT 20,
  tax_total double precision NOT NULL DEFAULT 0,
  total double precision NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, number)
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id serial PRIMARY KEY,
  invoice_id integer NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity double precision NOT NULL DEFAULT 1,
  unit_price double precision NOT NULL DEFAULT 0,
  cost_price double precision NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS maintenance_contracts (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  equipment_id integer REFERENCES equipment(id) ON DELETE SET NULL,
  name text NOT NULL,
  interval_days integer NOT NULL DEFAULT 90,
  next_due_at date,
  price double precision NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  company_id integer NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id integer REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'INFO',
  title text NOT NULL,
  message text,
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id serial PRIMARY KEY,
  company_id integer REFERENCES companies(id) ON DELETE CASCADE,
  actor_id integer REFERENCES users(id) ON DELETE SET NULL,
  actor_name text,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS demo_requests (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  company text,
  phone text,
  team_size text,
  plan text,
  message text,
  status text NOT NULL DEFAULT 'NEW',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_company ON clients(company_id);
CREATE INDEX IF NOT EXISTS idx_locations_client ON locations(client_id);
CREATE INDEX IF NOT EXISTS idx_equipment_client ON equipment(client_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_company ON work_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_tech ON work_orders(technician_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);
CREATE INDEX IF NOT EXISTS idx_work_orders_schedule ON work_orders(scheduled_start);
CREATE INDEX IF NOT EXISTS idx_invoices_company ON invoices(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_company ON audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
`;
