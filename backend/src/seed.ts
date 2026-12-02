import bcrypt from 'bcryptjs';
import { query, queryOne } from './db/index.js';

const now = new Date();
const iso = (offsetDays: number, hour = 9, minute = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const dateOnly = (offsetDays: number) => iso(offsetDays).slice(0, 10);

export async function seedDatabase(force = false): Promise<{ seeded: boolean }> {
  const existing = await queryOne<{ count: string }>('SELECT count(*)::text AS count FROM companies');
  if (existing && Number(existing.count) > 0 && !force) return { seeded: false };

  if (force) {
    await query(`TRUNCATE companies, branches, clients, locations, equipment, users, technicians, parts,
      work_orders, work_order_parts, work_order_photos, invoices, invoice_items, maintenance_contracts,
      notifications, audit_logs, demo_requests RESTART IDENTITY CASCADE`);
  }

  const adminPass = await bcrypt.hash('admin', 10);
  const clientPass = await bcrypt.hash('covek', 10);

  const company = await queryOne<{ id: number }>(
    `INSERT INTO companies (name, legal_name, slug, email, phone, address, city, tax_id, plan,
      subscription_status, billing_email, tax_rate, invoice_prefix, website, bank_name, bank_account)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'BUSINESS','ACTIVE',$9,20,'PS',$10,$11,$12) RETURNING id`,
    [
      'PlanServis24/7',
      'PlanServis24/7 d.o.o.',
      'planservis247',
      'office@planservis247.rs',
      '+381 11 2400 247',
      'Bulevar kralja Aleksandra 73',
      'Beograd',
      '113456789',
      'office@planservis247.rs',
      'planservis247.rs',
      'Banca Intesa',
      '160-0000000123456-78',
    ],
  );
  const companyId = company!.id;

  const bg = await queryOne<{ id: number }>(
    `INSERT INTO branches (company_id, name, address, city, phone, email, manager_name, lat, lng)
     VALUES ($1,'Beograd — Centar','Bulevar kralja Aleksandra 73','Beograd','+381 11 2400 247','beograd@planservis247.rs','Nikola Petrović',44.8029,20.4787) RETURNING id`,
    [companyId],
  );
  const ns = await queryOne<{ id: number }>(
    `INSERT INTO branches (company_id, name, address, city, phone, email, manager_name, lat, lng)
     VALUES ($1,'Novi Sad','Bulevar oslobođenja 92','Novi Sad','+381 21 440 247','novisad@planservis247.rs','Ana Stanković',45.2551,19.8452) RETURNING id`,
    [companyId],
  );
  const ni = await queryOne<{ id: number }>(
    `INSERT INTO branches (company_id, name, address, city, phone, email, manager_name, lat, lng)
     VALUES ($1,'Niš','Obrenovićeva 44','Niš','+381 18 240 247','nis@planservis247.rs','Stefan Marić',43.3209,21.8958) RETURNING id`,
    [companyId],
  );

  const covek = await queryOne<{ id: number }>(
    `INSERT INTO clients (company_id, name, type, tax_id, email, phone, address, city, notes, status)
     VALUES ($1,'Čovek Group d.o.o.','COMPANY','108234567','office@covek.rs','+381 64 220 1188','Bulevar Mihajla Pupina 10a','Beograd','Ključni klijent. Centrala i magacin u Beogradu.','ACTIVE') RETURNING id`,
    [companyId],
  );
  const hotel = await queryOne<{ id: number }>(
    `INSERT INTO clients (company_id, name, type, tax_id, email, phone, address, city, notes, status)
     VALUES ($1,'Hotel Park','COMPANY','101987654','tehnika@hotelpark.rs','+381 11 3600 900','Njegoševa 45','Beograd','Hotel sa 24/7 podrškom. Prioriteta: električne i liftovske instalacije.','ACTIVE') RETURNING id`,
    [companyId],
  );
  const panonija = await queryOne<{ id: number }>(
    `INSERT INTO clients (company_id, name, type, tax_id, email, phone, address, city, notes, status)
     VALUES ($1,'Panonija Logistika d.o.o.','COMPANY','104456789','servis@panonija-logistika.rs','+381 21 880 440','Industrijska zona 12','Novi Sad','Logistički centar — rashladne komore i utovarne rampe.','ACTIVE') RETURNING id`,
    [companyId],
  );
  const vita = await queryOne<{ id: number }>(
    `INSERT INTO clients (company_id, name, type, tax_id, email, phone, address, city, notes, status)
     VALUES ($1,'Klinika Vita','COMPANY','102334455','odrzavanje@klinikavita.rs','+381 18 520 330','Vizantijski bulevar 28','Niš','Medicinska oprema osetljiva na temperaturu. SLA 4h za HIGH prioritet.','ACTIVE') RETURNING id`,
    [companyId],
  );

  const covekCentar = await queryOne<{ id: number }>(
    `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name, contact_phone, access_notes, lat, lng)
     VALUES ($1,$2,'Čovek Group — Centrala','Bulevar Mihajla Pupina 10a','Beograd','11070','Marko Čovek','+381 64 220 1188','Prijava na recepciji, parking iza zgrade. Pristup tehničkom spratu karticom.',44.8178,20.4120) RETURNING id`,
    [companyId, covek!.id],
  );
  const covekMagacin = await queryOne<{ id: number }>(
    `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name, contact_phone, access_notes, lat, lng)
     VALUES ($1,$2,'Čovek Group — Magacin Dobanovci','Industrijska 5','Beograd','11272','Zoran Janković','+381 63 440 221','Ulaz sa zadnje strane, kapija 2. Javiti se portiru.',44.8283,20.2225) RETURNING id`,
    [companyId, covek!.id],
  );
  const hotelLoc = await queryOne<{ id: number }>(
    `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name, contact_phone, access_notes, lat, lng)
     VALUES ($1,$2,'Hotel Park — glavna zgrada','Njegoševa 45','Beograd','11000','Jelena Marković','+381 11 3600 901','Prijava na servisnom ulazu. Lift u desnom krilu.',44.8170,20.4650) RETURNING id`,
    [companyId, hotel!.id],
  );
  const panonijaLoc = await queryOne<{ id: number }>(
    `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name, contact_phone, access_notes, lat, lng)
     VALUES ($1,$2,'Panonija — Logistički centar','Industrijska zona 12','Novi Sad','21000','Dragan Šimić','+381 21 880 441','Prijava na glavnoj kapiji. Bezbednosna oprema obavezna.',45.2396,19.8227) RETURNING id`,
    [companyId, panonija!.id],
  );
  const vitaLoc = await queryOne<{ id: number }>(
    `INSERT INTO locations (company_id, client_id, name, address, city, postal_code, contact_name, contact_phone, access_notes, lat, lng)
     VALUES ($1,$2,'Klinika Vita — Niš','Vizantijski bulevar 28','Niš','18000','Dr Ivana Stojanović','+381 18 520 331','Prijava na dezurnom ulazu. Tišina u periodu 14–16h.',43.3165,21.9090) RETURNING id`,
    [companyId, vita!.id],
  );

  const equipment = async (
    clientId: number,
    locationId: number,
    name: string,
    category: string,
    brand: string,
    model: string,
    serial: string,
    install: string,
    warranty: string,
    criticality: string,
    status: string,
    notes: string,
  ) => {
    const row = await queryOne<{ id: number }>(
      `INSERT INTO equipment (company_id, client_id, location_id, name, category, brand, model, serial_number,
        install_date, warranty_until, criticality, status, notes, qr_token)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [
        companyId,
        clientId,
        locationId,
        name,
        category,
        brand,
        model,
        serial,
        install,
        warranty,
        criticality,
        status,
        notes,
        `PS-EQ-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
      ],
    );
    return row!.id;
  };

  const vrf = await equipment(
    covek!.id, covekCentar!.id, 'Fujitsu Airstage VRF sistem', 'HVAC', 'Fujitsu', 'AJY 144 LALH',
    'FJ-2022-88410', '2022-04-15', '2027-04-15', 'HIGH', 'OPERATIONAL',
    'Centralni VRF sistem — 8 unutrašnjih jedinica, servisna knjiga u tehničkoj sobi.',
  );
  const cityMulti = await equipment(
    covek!.id, covekCentar!.id, 'Mitsubishi City Multi — server sala', 'HVAC', 'Mitsubishi Electric', 'PUHY-P200YKA2',
    'ME-2020-11876', '2020-12-01', '2026-12-20', 'CRITICAL', 'NEEDS_SERVICE',
    'Hlađenje server sale. Poslednji pregled pre 5 meseci.',
  );
  const lift = await equipment(
    covek!.id, covekCentar!.id, 'Schindler 5500 putnički lift', 'ELEVATOR', 'Schindler', '5500',
    'SCH-5500-4412', '2021-06-10', '2028-01-10', 'HIGH', 'OPERATIONAL',
    'Nosivost 1000 kg. Godišnji atest važi do januara.',
  );
  const server = await equipment(
    covek!.id, covekMagacin!.id, 'Vertiv Liebert PDX server klima', 'IT', 'Vertiv', 'PDX-11',
    'VT-2021-77201', '2021-09-01', '2026-09-01', 'CRITICAL', 'OPERATIONAL',
    'Precizna klima u IT ormaru magacina.',
  );
  const hotelHvac = await equipment(
    hotel!.id, hotelLoc!.id, 'Daikin VRV IV — krovna jedinica', 'HVAC', 'Daikin', 'REYQ18T',
    'DK-2019-33210', '2019-05-20', '2027-05-20', 'HIGH', 'OPERATIONAL',
    'Opslužuje 42 hotelske sobe i restoran.',
  );
  const hotelLift = await equipment(
    hotel!.id, hotelLoc!.id, 'KONE MonoSpace lift', 'ELEVATOR', 'KONE', 'MonoSpace 500',
    'KN-2018-99012', '2018-03-15', '2027-03-15', 'HIGH', 'NEEDS_SERVICE',
    'Povremeno se zadržava na 3. spratu.',
  );
  const panonijaCooler = await equipment(
    panonija!.id, panonijaLoc!.id, 'Rashladna komora 120 m³', 'INDUSTRIAL', 'Bitzer', '4FE-25',
    'BZ-2020-55820', '2020-08-12', '2028-08-12', 'CRITICAL', 'OPERATIONAL',
    'Temperaturni režim 2–8°C. Alarmni sistem povezan sa dispečerom.',
  );
  const panonijaPanel = await equipment(
    panonija!.id, panonijaLoc!.id, 'Trafostanica 630 kVA', 'ELECTRICAL', 'Schneider Electric', 'RM6',
    'SE-2017-10044', '2017-11-05', '2027-11-05', 'HIGH', 'OPERATIONAL',
    'Godišnji pregled obavezan po pravilniku.',
  );
  const vitaHvac = await equipment(
    vita!.id, vitaLoc!.id, 'Carrier AquaSnap klinika', 'HVAC', 'Carrier', '30RB-162',
    'CR-2019-44012', '2019-02-20', '2026-12-05', 'CRITICAL', 'NEEDS_SERVICE',
    'Hlađenje operacionih sala i laboratorije.',
  );

  const admin = await queryOne<{ id: number }>(
    `INSERT INTO users (company_id, email, password_hash, full_name, phone, role, avatar_color)
     VALUES ($1,'admin@admin.com',$2,'Nikola Petrović','+381 60 247 247','ADMIN','#0f766e') RETURNING id`,
    [companyId, adminPass],
  );
  const clientUser = await queryOne<{ id: number }>(
    `INSERT INTO users (company_id, client_id, email, password_hash, full_name, phone, role, avatar_color)
     VALUES ($1,$2,'covek@covek.com',$3,'Marko Čovek','+381 64 220 1188','CLIENT','#c2410c') RETURNING id`,
    [companyId, covek!.id, clientPass],
  );

  const tech = async (
    fullName: string,
    email: string,
    phone: string,
    skills: string[],
    city: string,
    branchId: number,
    lat: number,
    lng: number,
    available: boolean,
    hourlyRate: number,
    color: string,
  ) => {
    const row = await queryOne<{ id: number }>(
      `INSERT INTO technicians (company_id, branch_id, full_name, email, phone, skills, home_city, lat, lng,
        available, hourly_rate, color)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [companyId, branchId, fullName, email, phone, skills, city, lat, lng, available, hourlyRate, color],
    );
    return row!.id;
  };

  const milan = await tech('Milan Đorđević', 'milan@planservis247.rs', '+381 63 111 220', ['HVAC', 'ELECTRICAL'], 'Beograd', bg!.id, 44.8125, 20.4612, true, 2800, '#0891b2');
  const nenad = await tech('Nenad Ilić', 'nenad@planservis247.rs', '+381 63 222 331', ['ELEVATOR', 'ELECTRICAL'], 'Beograd', bg!.id, 44.8050, 20.4930, true, 3200, '#d97706');
  const ana = await tech('Ana Stanković', 'ana@planservis247.rs', '+381 63 333 442', ['IT', 'ELECTRICAL'], 'Novi Sad', ns!.id, 45.2671, 19.8335, true, 2600, '#7c3aed');
  const stefan = await tech('Stefan Marić', 'stefan@planservis247.rs', '+381 63 444 553', ['HVAC', 'INDUSTRIAL'], 'Niš', ni!.id, 43.3209, 21.8958, true, 2500, '#059669');
  await tech('Jelena Pavlović', 'jelena@planservis247.rs', '+381 63 555 664', ['HVAC', 'IT'], 'Beograd', bg!.id, 44.8200, 20.4800, false, 2700, '#be185d');

  const part = async (name: string, sku: string, category: string, stock: number, minStock: number, unitPrice: number, costPrice: number) => {
    const row = await queryOne<{ id: number }>(
      `INSERT INTO parts (company_id, name, sku, category, stock, min_stock, unit_price, cost_price)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [companyId, name, sku, category, stock, minStock, unitPrice, costPrice],
    );
    return row!.id;
  };
  const pContactor = await part('Kompresorski kontaktor 40A', 'EL-KON-40', 'ELECTRICAL', 4, 2, 4200, 2600);
  const pGas = await part('R410A rashladni gas (1 kg)', 'HV-GAS-410', 'HVAC', 12, 4, 1800, 1100);
  const pMotor = await part('Motor ventilatora — unutrašnja jedinica', 'HV-VEN-220', 'HVAC', 3, 2, 9800, 6200);
  const pRoller = await part('Roletna lifta — set', 'LI-ROL-08', 'ELEVATOR', 8, 3, 3400, 2100);
  const pBattery = await part('UPS baterija 12V 9Ah', 'IT-BAT-129', 'IT', 6, 2, 5600, 3900);
  const pBreaker = await part('Automatski osigurač 3P 25A', 'EL-OSI-253', 'ELECTRICAL', 10, 3, 2900, 1800);

  const order = async (data: {
    number: string;
    clientId: number;
    locationId: number;
    equipmentId: number | null;
    branchId: number;
    technicianId: number | null;
    title: string;
    description: string;
    category: string;
    priority: string;
    status: string;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    slaDueAt: string | null;
    createdOffset: number;
    startedAt?: string | null;
    completedAt?: string | null;
    laborHours?: number;
    laborRate?: number;
    reportNotes?: string | null;
    resolutionSummary?: string | null;
    signatureName?: string | null;
    source?: string;
  }) => {
    const row = await queryOne<{ id: number }>(
      `INSERT INTO work_orders (company_id, client_id, location_id, equipment_id, branch_id, technician_id,
        order_number, title, description, category, priority, status, source, scheduled_start, scheduled_end,
        sla_due_at, created_by, assigned_at, started_at, completed_at, labor_hours, labor_rate, report_notes,
        resolution_summary, signature_name, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
       RETURNING id`,
      [
        companyId, data.clientId, data.locationId, data.equipmentId, data.branchId, data.technicianId,
        data.number, data.title, data.description, data.category, data.priority, data.status, data.source ?? 'ADMIN',
        data.scheduledStart, data.scheduledEnd, data.slaDueAt, admin!.id,
        data.technicianId ? data.scheduledStart : null, data.startedAt ?? null, data.completedAt ?? null,
        data.laborHours ?? 0, data.laborRate ?? 0, data.reportNotes ?? null, data.resolutionSummary ?? null,
        data.signatureName ?? null, iso(data.createdOffset, 8), iso(data.createdOffset, 8),
      ],
    );
    return row!.id;
  };

  const wo0137 = await order({
    number: 'PS-2026-0137', clientId: panonija!.id, locationId: panonijaLoc!.id, equipmentId: panonijaPanel,
    branchId: ns!.id, technicianId: nenad, title: 'Zamena osigurača u trafo stanici',
    description: 'Prijavljeno pregorevanje osigurača i kratkotrajni prekid napajanja u hladnjači.',
    category: 'ELECTRICAL', priority: 'URGENT', status: 'COMPLETED', scheduledStart: iso(-25, 8), scheduledEnd: iso(-25, 12),
    slaDueAt: iso(-25, 12), createdOffset: -26, startedAt: iso(-25, 8, 15), completedAt: iso(-25, 11, 30),
    laborHours: 3.25, laborRate: 3200, reportNotes: 'Zamenjena dva osigurača i proverena cela trafo stanica. Napon stabilan.',
    resolutionSummary: 'Kvar otklonjen, napajanje stabilno.', signatureName: 'Dragan Šimić',
  });
  const wo0138 = await order({
    number: 'PS-2026-0138', clientId: vita!.id, locationId: vitaLoc!.id, equipmentId: vitaHvac,
    branchId: ni!.id, technicianId: stefan, title: 'Kalibracija medicinske klima komore',
    description: 'Preventivna kalibracija i zamena ventilatora na jedinici za operacione sale.',
    category: 'HVAC', priority: 'HIGH', status: 'COMPLETED', scheduledStart: iso(-16, 9), scheduledEnd: iso(-16, 14),
    slaDueAt: iso(-16, 15), createdOffset: -18, startedAt: iso(-16, 9, 10), completedAt: iso(-16, 13, 40),
    laborHours: 4.5, laborRate: 2500,
    reportNotes: 'Zamenjen motor ventilatora, sistem dopunjen sa 1 kg R410A. Temperatura stabilna na 21°C.',
    resolutionSummary: 'Sistem vraćen u projektovane parametre.', signatureName: 'Dr Ivana Stojanović',
  });
  const wo0139 = await order({
    number: 'PS-2026-0139', clientId: hotel!.id, locationId: hotelLoc!.id, equipmentId: hotelHvac,
    branchId: bg!.id, technicianId: milan, title: 'Godišnji servis krovne klime',
    description: 'Godišnji servis Daikin VRV sistema, čišćenje izmenjivača i provera pritisaka.',
    category: 'HVAC', priority: 'NORMAL', status: 'COMPLETED', scheduledStart: iso(-9, 8), scheduledEnd: iso(-9, 16),
    slaDueAt: iso(-8, 12), createdOffset: -12, startedAt: iso(-9, 8, 20), completedAt: iso(-9, 15, 10),
    laborHours: 6.8, laborRate: 2800,
    reportNotes: 'Očišćeni svi izmenjivači, zamenjen kontaktor, dopunjen gas. Sistem radi u granicama.',
    resolutionSummary: 'Servisiran i testiran kompletan sistem.', signatureName: 'Jelena Marković',
  });
  const wo0140 = await order({
    number: 'PS-2026-0140', clientId: covek!.id, locationId: covekCentar!.id, equipmentId: cityMulti,
    branchId: bg!.id, technicianId: milan, title: 'Zamena kompresorskog kontakora',
    description: 'Server sala prijavljuje povremene padove hlađenja. Provera kompresorskog kruga.',
    category: 'HVAC', priority: 'HIGH', status: 'COMPLETED', scheduledStart: iso(-4, 10), scheduledEnd: iso(-4, 14),
    slaDueAt: iso(-4, 18), createdOffset: -5, startedAt: iso(-4, 10, 5), completedAt: iso(-4, 13, 20),
    laborHours: 3.25, laborRate: 2800,
    reportNotes: 'Zamenjen kontaktor, očišćen kondenzator i dopunjeno 2 kg gasa. Nema više padova hlađenja.',
    resolutionSummary: 'Kvar otklonjen, server sala stabilna.', signatureName: 'Marko Čovek',
  });

  await query(
    `INSERT INTO work_order_parts (work_order_id, part_id, name, sku, quantity, unit_price, cost_price) VALUES
     ($1,$2,'Automatski osigurač 3P 25A','EL-OSI-253',2,2900,1800),
     ($3,$4,'R410A rashladni gas (1 kg)','HV-GAS-410',1,1800,1100),
     ($5,$6,'Motor ventilatora — unutrašnja jedinica','HV-VEN-220',1,9800,6200),
     ($7,$8,'Kompresorski kontaktor 40A','EL-KON-40',1,4200,2600),
     ($7,$4,'R410A rashladni gas (1 kg)','HV-GAS-410',2,1800,1100)`,
    [wo0137, pBreaker, wo0138, pGas, wo0138, pMotor, wo0140, pContactor],
  );

  const w1 = await order({
    number: 'PS-2026-0141', clientId: covek!.id, locationId: covekCentar!.id, equipmentId: vrf,
    branchId: bg!.id, technicianId: milan, title: 'Redovno održavanje VRF sistema',
    description: 'Kvartalni preventivni pregled, čišćenje filtera i provera pritisaka na 8 unutrašnjih jedinica.',
    category: 'HVAC', priority: 'NORMAL', status: 'IN_PROGRESS', scheduledStart: iso(0, 9), scheduledEnd: iso(0, 12),
    slaDueAt: iso(0, 17), createdOffset: -7, startedAt: iso(0, 9, 12),
  });
  const w2 = await order({
    number: 'PS-2026-0142', clientId: hotel!.id, locationId: hotelLoc!.id, equipmentId: hotelLift,
    branchId: bg!.id, technicianId: nenad, title: 'Kvar lifta — zadržava se na 3. spratu',
    description: 'Lift povremeno ne otvara vrata na trećem spratu. Neophodna hitna dijagnostika.',
    category: 'ELEVATOR', priority: 'URGENT', status: 'ASSIGNED', scheduledStart: iso(0, 14), scheduledEnd: iso(0, 16),
    slaDueAt: iso(0, 15), createdOffset: -1,
  });
  const w3 = await order({
    number: 'PS-2026-0143', clientId: covek!.id, locationId: covekMagacin!.id, equipmentId: server,
    branchId: ns!.id, technicianId: ana, title: 'Preventivni pregled server klime',
    description: 'Provera rada precizne klime, filtera i alarmnog sistema u IT ormaru.',
    category: 'IT', priority: 'HIGH', status: 'SCHEDULED', scheduledStart: iso(1, 10), scheduledEnd: iso(1, 12),
    slaDueAt: iso(1, 16), createdOffset: -2,
  });
  const w4 = await order({
    number: 'PS-2026-0144', clientId: panonija!.id, locationId: panonijaLoc!.id, equipmentId: panonijaCooler,
    branchId: ns!.id, technicianId: null, title: 'Servis rashladne komore 120 m³',
    description: 'Temperatura varira između 4 i 9°C. Potrebna provera kompresora i termostata.',
    category: 'INDUSTRIAL', priority: 'HIGH', status: 'NEW', scheduledStart: iso(2, 8), scheduledEnd: iso(2, 12),
    slaDueAt: iso(1, 12), createdOffset: -1,
  });
  const w5 = await order({
    number: 'PS-2026-0145', clientId: vita!.id, locationId: vitaLoc!.id, equipmentId: vitaHvac,
    branchId: ni!.id, technicianId: null, title: 'Nedovoljno hlađenje u laboratoriji',
    description: 'Laboratorija prijavljuje temperaturu 26°C umesto 21°C. Moguć gubitak gasa.',
    category: 'HVAC', priority: 'HIGH', status: 'NEW', scheduledStart: iso(1, 14), scheduledEnd: iso(1, 17),
    slaDueAt: iso(1, 18), createdOffset: 0, source: 'CLIENT_PORTAL',
  });
  const w6 = await order({
    number: 'PS-2026-0146', clientId: covek!.id, locationId: covekCentar!.id, equipmentId: lift,
    branchId: bg!.id, technicianId: nenad, title: 'Redovni godišnji pregled lifta',
    description: 'Obavezan godišnji pregled i izdavanje atesta za putnički lift.',
    category: 'ELEVATOR', priority: 'NORMAL', status: 'SCHEDULED', scheduledStart: iso(6, 9), scheduledEnd: iso(6, 12),
    slaDueAt: iso(7, 17), createdOffset: -3,
  });
  const w7 = await order({
    number: 'PS-2026-0147', clientId: hotel!.id, locationId: hotelLoc!.id, equipmentId: null,
    branchId: bg!.id, technicianId: null, title: 'Pregled sistema rezervnog napajanja',
    description: 'Kvartalna provera dizel agregata i ATS prekidača.',
    category: 'ELECTRICAL', priority: 'NORMAL', status: 'NEW', scheduledStart: iso(8, 9), scheduledEnd: iso(8, 13),
    slaDueAt: iso(9, 17), createdOffset: -2,
  });
  const w8 = await order({
    number: 'PS-2026-0148', clientId: panonija!.id, locationId: panonijaLoc!.id, equipmentId: panonijaPanel,
    branchId: ns!.id, technicianId: ana, title: 'Godišnji pregled trafostanice',
    description: 'Termovizijski pregled, provera spojeva i izolacije.',
    category: 'ELECTRICAL', priority: 'NORMAL', status: 'ASSIGNED', scheduledStart: iso(3, 9), scheduledEnd: iso(3, 13),
    slaDueAt: iso(4, 17), createdOffset: -4,
  });

  const inv = async (
    clientId: number,
    workOrderId: number | null,
    number: string,
    status: string,
    issuedOffset: number,
    dueOffset: number,
    items: { description: string; qty: number; price: number; cost: number }[],
    paidOffset?: number,
  ) => {
    const subtotal = items.reduce((sum, i) => sum + i.qty * i.price, 0);
    const taxTotal = Math.round(subtotal * 0.2 * 100) / 100;
    const total = subtotal + taxTotal;
    const row = await queryOne<{ id: number }>(
      `INSERT INTO invoices (company_id, client_id, work_order_id, number, status, issued_at, due_at, paid_at,
        subtotal, tax_rate, tax_total, total, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,20,$10,$11,$12) RETURNING id`,
      [
        companyId, clientId, workOrderId, number, status, iso(issuedOffset, 10), iso(dueOffset, 17),
        paidOffset !== undefined ? iso(paidOffset, 12) : null, subtotal, taxTotal, total,
        workOrderId ? 'Hvala na poverenju. Za reklamacije kontaktirajte office@planservis247.rs.' : 'Mesečno održavanje prema ugovoru.',
      ],
    );
    for (const item of items) {
      await query(
        `INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, cost_price)
         VALUES ($1,$2,$3,$4,$5)`,
        [row!.id, item.description, item.qty, item.price, item.cost],
      );
    }
    return row!.id;
  };

  await inv(panonija!.id, wo0137, 'PS-2026-0104', 'OVERDUE', -25, -11, [
    { description: 'Rad tehničara — hitna intervencija (3.25 h)', qty: 3.25, price: 3200, cost: 1400 },
    { description: 'Automatski osigurač 3P 25A', qty: 2, price: 2900, cost: 1800 },
  ]);
  await inv(vita!.id, wo0138, 'PS-2026-0108', 'SENT', -16, 2, [
    { description: 'Rad tehničara — kalibracija (4.5 h)', qty: 4.5, price: 2500, cost: 1200 },
    { description: 'Motor ventilatora — unutrašnja jedinica', qty: 1, price: 9800, cost: 6200 },
    { description: 'R410A rashladni gas (1 kg)', qty: 1, price: 1800, cost: 1100 },
  ]);
  await inv(hotel!.id, wo0139, 'PS-2026-0112', 'PAID', -9, 5, [
    { description: 'Godišnji servis Daikin VRV sistema (6.8 h)', qty: 6.8, price: 2800, cost: 1250 },
    { description: 'Kompresorski kontaktor 40A', qty: 1, price: 4200, cost: 2600 },
    { description: 'R410A rashladni gas (1 kg)', qty: 3, price: 1800, cost: 1100 },
  ], -7);
  await inv(covek!.id, wo0140, 'PS-2026-0117', 'SENT', -4, 11, [
    { description: 'Rad tehničara — dijagnostika i popravka (3.25 h)', qty: 3.25, price: 2800, cost: 1300 },
    { description: 'Kompresorski kontaktor 40A', qty: 1, price: 4200, cost: 2600 },
    { description: 'R410A rashladni gas (1 kg)', qty: 2, price: 1800, cost: 1100 },
  ]);

  await inv(covek!.id, null, 'PS-2026-0091', 'PAID', -58, -44, [
    { description: 'Mesečno održavanje — Čovek Group (oktobar)', qty: 1, price: 48000, cost: 21000 },
  ], -50);
  await inv(covek!.id, null, 'PS-2026-0119', 'SENT', -6, 24, [
    { description: 'Mesečno održavanje — Čovek Group (novembar)', qty: 1, price: 48000, cost: 21000 },
  ]);
  await inv(hotel!.id, null, 'PS-2026-0093', 'PAID', -52, -38, [
    { description: 'Mesečni ugovor o održavanju — Hotel Park', qty: 1, price: 72000, cost: 31000 },
  ], -45);
  await inv(panonija!.id, null, 'PS-2026-0096', 'PAID', -46, -32, [
    { description: 'Kvartalno održavanje — rashladne komore', qty: 1, price: 84000, cost: 36000 },
  ], -35);
  await inv(vita!.id, null, 'PS-2026-0100', 'PAID', -40, -26, [
    { description: 'Mesečni ugovor — Klinika Vita', qty: 1, price: 66000, cost: 28000 },
  ], -30);
  await inv(hotel!.id, null, 'PS-2026-0107', 'PAID', -18, -4, [
    { description: 'Mesečni ugovor o održavanju — Hotel Park', qty: 1, price: 72000, cost: 31000 },
  ], -8);

  // ---------------------------------------------------------------------------
  // Istorija završenih intervencija (poslednjih 30 dana) — realan obim posla
  // ---------------------------------------------------------------------------
  const historyPlaces = [
    { clientId: covek!.id, locationId: covekCentar!.id, equipmentId: vrf, branchId: bg!.id },
    { clientId: covek!.id, locationId: covekCentar!.id, equipmentId: lift, branchId: bg!.id },
    { clientId: covek!.id, locationId: covekMagacin!.id, equipmentId: server, branchId: ns!.id },
    { clientId: hotel!.id, locationId: hotelLoc!.id, equipmentId: hotelHvac, branchId: bg!.id },
    { clientId: hotel!.id, locationId: hotelLoc!.id, equipmentId: hotelLift, branchId: bg!.id },
    { clientId: panonija!.id, locationId: panonijaLoc!.id, equipmentId: panonijaCooler, branchId: ns!.id },
    { clientId: panonija!.id, locationId: panonijaLoc!.id, equipmentId: panonijaPanel, branchId: ns!.id },
    { clientId: vita!.id, locationId: vitaLoc!.id, equipmentId: vitaHvac, branchId: ni!.id },
  ];
  const historyTechs = [milan, nenad, ana, stefan];
  const historyTasks = [
    {
      title: 'Redovno održavanje klima sistema',
      description: 'Preventivni pregled, čišćenje filtera i provera pritisaka na unutrašnjim jedinicama.',
      category: 'HVAC', hours: 4.5, rate: 2800,
      notes: 'Filteri očišćeni, pritisci u granicama, nema curenja gasa.',
      part: { name: 'R410A rashladni gas (1 kg)', qty: 1, price: 1800, cost: 1100 },
    },
    {
      title: 'Servis lifta i provera sigurnosnih sistema',
      description: 'Redovni pregled kočnica, vrata i sigurnosnih kontakata prema atestu.',
      category: 'ELEVATOR', hours: 3.5, rate: 3200,
      notes: 'Podešena vrata kabine, svi sigurnosni kontakti ispravni.',
      part: { name: 'Roletna lifta — set', qty: 1, price: 3400, cost: 2100 },
    },
    {
      title: 'Provera precizne klime u IT ormaru',
      description: 'Kontrola rada precizne klime, filtera i alarmnog sistema u server sali.',
      category: 'IT', hours: 4, rate: 2600,
      notes: 'Zamenjen filter, proveren alarm i stabilnost temperature.',
      part: { name: 'UPS baterija 12V 9Ah', qty: 1, price: 5600, cost: 3900 },
    },
    {
      title: 'Godišnji servis VRF sistema',
      description: 'Kompletno čišćenje izmenjivača, provera kompresora i dopuna rashladnog gasa.',
      category: 'HVAC', hours: 7.5, rate: 2800,
      notes: 'Očišćeni izmenjivači, dopunjeno 2 kg gasa, sistem stabilan.',
      part: { name: 'R410A rashladni gas (1 kg)', qty: 2, price: 1800, cost: 1100 },
    },
    {
      title: 'Intervencija na elektro instalacijama',
      description: 'Pregled razvodne table, zamena istrošenih osigurača i merenje opterećenja.',
      category: 'ELECTRICAL', hours: 3, rate: 3000,
      notes: 'Zamenjena dva osigurača, opterećenje uravnoteženo po fazama.',
      part: { name: 'Automatski osigurač 3P 25A', qty: 2, price: 2900, cost: 1800 },
    },
    {
      title: 'Servis rashladne komore',
      description: 'Provera kompresora, termostata i zaptivanja vrata hladnjače.',
      category: 'INDUSTRIAL', hours: 6, rate: 3100,
      notes: 'Podešen termostat, zaptivke vrata zamenjene, temperatura stabilna na 4°C.',
      part: null,
    },
    {
      title: 'Zamena ventilatora na klimi',
      description: 'Zamena motora ventilatora i balansiranje protoka vazduha u operacionoj sali.',
      category: 'HVAC', hours: 5, rate: 2500,
      notes: 'Ugrađen novi motor ventilatora, protok izmeren i podešen.',
      part: { name: 'Motor ventilatora — unutrašnja jedinica', qty: 1, price: 9800, cost: 6200 },
    },
    {
      title: 'Termovizijski pregled trafostanice',
      description: 'Snimanje spojeva i provera izolacije pod opterećenjem.',
      category: 'ELECTRICAL', hours: 4.5, rate: 3100,
      notes: 'Nema kritičnih toplotnih tačaka, svi spojevi u granicama.',
      part: null,
    },
    {
      title: 'Popravka kvara na krovnoj jedinici',
      description: 'Dijagnostika kvara, zamena kontakora i testiranje rada pod punim opterećenjem.',
      category: 'HVAC', hours: 5.5, rate: 2800,
      notes: 'Zamenjen kontaktor, sistem testiran 60 minuta bez zastoja.',
      part: { name: 'Kompresorski kontaktor 40A', qty: 1, price: 4200, cost: 2600 },
    },
    {
      title: 'Preventivni pregled lifta',
      description: 'Mesečni pregled prema ugovoru o održavanju i provera nužnog poziva.',
      category: 'ELEVATOR', hours: 2.5, rate: 3200,
      notes: 'Svi sistemi ispravni, nužni poziv testiran.',
      part: null,
    },
  ];

  for (let i = 0; i < 72; i += 1) {
    const task = historyTasks[i % historyTasks.length];
    const place = historyPlaces[i % historyPlaces.length];
    const technicianId = historyTechs[i % historyTechs.length];
    const offset = -(1 + (i % 29));
    const startHour = 8 + (i % 4) * 2;
    const startMinute = (i * 7) % 60;
    const endTotal = startHour * 60 + startMinute + Math.round(task.hours * 60);
    const endHour = Math.floor(endTotal / 60);
    const endMinute = endTotal % 60;
    const late = i % 11 === 0;
    const workOrderId = await order({
      number: `PS-2026-${String(200 + i).padStart(4, '0')}`,
      clientId: place.clientId,
      locationId: place.locationId,
      equipmentId: place.equipmentId,
      branchId: place.branchId,
      technicianId,
      title: task.title,
      description: task.description,
      category: task.category,
      priority: i % 9 === 0 ? 'HIGH' : 'NORMAL',
      status: 'COMPLETED',
      scheduledStart: iso(offset, startHour, startMinute),
      scheduledEnd: iso(offset, Math.min(20, endHour), endMinute),
      slaDueAt: iso(offset, 19, 0),
      createdOffset: offset - 2,
      startedAt: iso(offset, startHour, startMinute + 5),
      completedAt: iso(offset, Math.min(21, endHour), endMinute),
      laborHours: task.hours,
      laborRate: task.rate,
      reportNotes: task.notes,
      resolutionSummary: late ? 'Otklonjeno uz manje kašnjenje zbog obezbeđenja pristupa.' : 'Intervencija završena prema planu.',
      signatureName: ['Jelena Marković', 'Marko Čovek', 'Dragan Šimić', 'Dr Ivana Stojanović'][i % 4],
    });

    if (i % 3 !== 2) {
      const items: { description: string; qty: number; price: number; cost: number }[] = [
        { description: `Rad tehničara — ${task.title.toLowerCase()} (${task.hours} h)`, qty: task.hours, price: task.rate, cost: Math.round(task.rate * 0.45) },
      ];
      if (task.part) items.push({ description: task.part.name, qty: task.part.qty, price: task.part.price, cost: task.part.cost });
      const paid = offset <= -8;
      await inv(
        place.clientId,
        workOrderId,
        `PS-2026-${String(400 + i).padStart(4, '0')}`,
        paid ? 'PAID' : 'SENT',
        offset,
        offset + 14,
        items,
        paid ? offset + 3 : undefined,
      );
    }
  }

  // Ovomesеčni ugovorni računi — dashboard prikazuje aktuelan prihod
  await inv(covek!.id, null, 'PS-2026-0310', 'SENT', 0, 20, [
    { description: 'Mesečno održavanje — Čovek Group (decembar)', qty: 1, price: 48000, cost: 21000 },
  ]);
  await inv(hotel!.id, null, 'PS-2026-0311', 'PAID', 0, 20, [
    { description: 'Mesečni ugovor o održavanju — Hotel Park (decembar)', qty: 1, price: 72000, cost: 31000 },
  ], 0);
  await inv(vita!.id, null, 'PS-2026-0312', 'SENT', 0, 20, [
    { description: 'Mesečni ugovor — Klinika Vita (decembar)', qty: 1, price: 66000, cost: 28000 },
  ]);

  await query(
    `INSERT INTO maintenance_contracts (company_id, client_id, equipment_id, name, interval_days, next_due_at, price, active, notes) VALUES
     ($1,$2,$3,'Kvartalni servis VRF sistema',90,$4,18000,true,'Uključeno čišćenje filtera i provera pritisaka.'),
     ($1,$2,$5,'Godišnji pregled lifta',365,$6,24000,true,'Atest i godišnji servis.'),
     ($1,$7,$8,'Polugodišnji servis krovne klime',180,$9,36000,true,'Pre sezone hlađenja i grejanja.'),
     ($1,$10,$11,'Kvartalni servis rashladne komore',90,$12,28000,true,'Kritična oprema, 24/7 prioritet.')`,
    [
      companyId, covek!.id, vrf, dateOnly(76), lift, dateOnly(12), hotel!.id, hotelHvac, dateOnly(120),
      panonija!.id, panonijaCooler, dateOnly(5),
    ],
  );

  await query(
    `INSERT INTO notifications (company_id, user_id, type, title, message, link, read) VALUES
     ($1,$2,'WARNING','SLA ističe danas','Radni nalog PS-2026-0142 (Hotel Park) ima URGENT prioritet i rok do 15:00.',$3,false),
     ($1,$2,'INFO','Nova intervencija završena','Milan Đorđević je završio nalog PS-2026-0140 za Čovek Group.',$4,false),
     ($1,$5,'SUCCESS','Intervencija zakazana','Vaš zahtev za servis je prihvaćen. Termin: sutra u 14:00.','/portal/intervencije',false),
     ($1,$5,'INFO','Nova faktura','Faktura PS-2026-0119 je izdata i dospeva za 24 dana.','/portal/fakture',false),
     ($1,$2,'INFO','Garancija ističe','Oprema „Mitsubishi City Multi — server sala“ ima garanciju do 20.12.2026.','/app/oprema',false)`,
    [companyId, admin!.id, `/app/nalozi/${w2}`, `/app/nalozi/${wo0140}`, clientUser!.id],
  );

  await query(
    `INSERT INTO audit_logs (company_id, actor_id, actor_name, action, entity, entity_id, details, ip) VALUES
     ($1,$2,'Nikola Petrović','CREATE','work_order',$3,$4,'127.0.0.1'),
     ($1,$2,'Nikola Petrović','ASSIGN','work_order',$5,$6,'127.0.0.1'),
     ($1,$2,'Nikola Petrović','COMPLETE','work_order',$7,$8,'127.0.0.1'),
     ($1,$2,'Nikola Petrović','CREATE_INVOICE','invoice',$9,$10,'127.0.0.1')`,
    [
      companyId, admin!.id, w4, JSON.stringify({ title: 'Servis rashladne komore 120 m³' }),
      w2, JSON.stringify({ technician: 'Nenad Ilić' }), wo0140, JSON.stringify({ laborHours: 3.25 }),
      'PS-2026-0117', JSON.stringify({ total: 22800 }),
    ],
  );

  return { seeded: true };
}
