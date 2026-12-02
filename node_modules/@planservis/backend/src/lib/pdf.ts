import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FONT_REGULAR = path.resolve(CURRENT_DIR, '../../assets/fonts/Lato-Regular.ttf');
const FONT_BOLD = path.resolve(CURRENT_DIR, '../../assets/fonts/Lato-Bold.ttf');

const TEAL = '#0f766e';
const NAVY = '#0b2239';
const MUTED = '#64748b';
const LIGHT = '#f1f5f9';
const BORDER = '#e2e8f0';

function money(value: number): string {
  return `${Number(value || 0).toLocaleString('sr-RS', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RSD`;
}

function date(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('sr-RS', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function dateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('sr-RS', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS: Record<string, string> = {
  DRAFT: 'Nacrt',
  SENT: 'Poslata',
  PAID: 'Plaćena',
  OVERDUE: 'Dospela',
  CANCELLED: 'Otkazana',
  NEW: 'Novo',
  ASSIGNED: 'Dodeljeno',
  SCHEDULED: 'Zakazano',
  IN_PROGRESS: 'U toku',
  ON_HOLD: 'Na čekanju',
  COMPLETED: 'Završeno',
};

function createDoc(): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Producer: 'PlanServis24/7' } });
  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);
  doc.font('Regular');
  return doc;
}

function header(doc: PDFKit.PDFDocument, company: Record<string, any>, title: string, subtitle: string) {
  const width = doc.page.width;
  doc.rect(0, 0, width, 122).fill(NAVY);
  doc.rect(0, 118, width, 4).fill(TEAL);
  doc
    .roundedRect(48, 38, 34, 34, 9)
    .fill(TEAL);
  doc.fillColor('#ffffff').font('Bold').fontSize(17).text('P', 59, 47, { width: 14, align: 'center' });
  doc.fillColor('#ffffff').font('Bold').fontSize(19).text(company.name ?? 'PlanServis24/7', 94, 40);
  doc
    .font('Regular')
    .fontSize(8.5)
    .fillColor('#cbd5e1')
    .text(
      [company.legal_name, company.address, company.city, company.website].filter(Boolean).join(' · '),
      94,
      68,
      { width: 300 },
    );
  doc
    .fontSize(8.5)
    .text(
      [company.email, company.phone, company.tax_id ? `PIB ${company.tax_id}` : ''].filter(Boolean).join(' · '),
      94,
      85,
      { width: 330 },
    );
  doc
    .fillColor('#e2e8f0')
    .font('Bold')
    .fontSize(16)
    .text(title.toUpperCase(), width - 260, 42, { width: 212, align: 'right' });
  doc
    .font('Regular')
    .fontSize(9)
    .fillColor('#94a3b8')
    .text(subtitle, width - 260, 68, { width: 212, align: 'right' });
}

function footer(doc: PDFKit.PDFDocument, company: Record<string, any>) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const y = doc.page.height - 55;
    doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor(BORDER).lineWidth(0.8).stroke();
    doc
      .font('Regular')
      .fontSize(7.5)
      .fillColor(MUTED)
      .text(
        `${company.name ?? 'PlanServis24/7'} · ${company.email ?? ''} · ${company.phone ?? ''} · Generisano u PlanServis24/7`,
        48,
        y + 9,
        { width: doc.page.width - 150 },
      );
    doc.text(`Strana ${i + 1} / ${range.count}`, doc.page.width - 150, y + 9, { width: 102, align: 'right' });
  }
}

function infoBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  title: string,
  lines: (string | null | undefined)[],
) {
  doc.font('Bold').fontSize(8).fillColor(TEAL).text(title.toUpperCase(), x, y, { width, characterSpacing: 0.8 });
  doc.font('Regular').fontSize(9.2).fillColor(NAVY);
  doc.text(lines.filter(Boolean).join('\n'), x, y + 16, { width, lineGap: 3 });
}

export function renderInvoicePdf(
  invoice: Record<string, any>,
  items: Record<string, any>[],
  company: Record<string, any>,
  client: Record<string, any>,
  workOrder?: Record<string, any> | null,
): Promise<Buffer> {
  const doc = createDoc();
  header(doc, company, 'Faktura', invoice.number);
  const contentW = doc.page.width - 96;

  doc
    .font('Bold')
    .fontSize(9)
    .fillColor(MUTED)
    .text('BROJ FAKTURE', 48, 148);
  doc.font('Bold').fontSize(15).fillColor(NAVY).text(invoice.number, 48, 162);
  doc.font('Regular').fontSize(9).fillColor(MUTED).text(`Datum izdavanja: ${date(invoice.issued_at)}`, 48, 185);
  doc.text(`Rok plaćanja: ${date(invoice.due_at)}`, 48, 199);
  if (workOrder?.order_number) doc.text(`Radni nalog: ${workOrder.order_number}`, 48, 213);

  doc
    .roundedRect(315, 148, doc.page.width - 363, 78, 8)
    .fill('#ecfdf5')
    .strokeColor('#a7f3d0')
    .lineWidth(0.8)
    .stroke();
  doc.font('Bold').fontSize(8).fillColor('#047857').text('STATUS FAKTURE', 331, 160);
  doc.font('Bold').fontSize(18).fillColor('#065f46').text(STATUS[invoice.status] ?? invoice.status, 331, 176);
  doc
    .font('Regular')
    .fontSize(10)
    .fillColor('#065f46')
    .text(money(Number(invoice.total)), 331, 202, { width: doc.page.width - 395, align: 'right' });

  doc.moveTo(48, 246).lineTo(doc.page.width - 48, 246).strokeColor(BORDER).stroke();

  infoBlock(doc, 48, 266, 245, 'Kupac', [
    client.name,
    client.address,
    client.city,
    client.tax_id ? `PIB: ${client.tax_id}` : null,
    client.email,
    client.phone,
  ]);
  infoBlock(doc, 322, 266, doc.page.width - 370, 'Podaci za plaćanje', [
    `Poziv na broj: ${invoice.number}`,
    `Iznos: ${money(Number(invoice.total))}`,
    'Plaćanje: virmanski, u roku od 15 dana',
    company.bank_name ? `Banka: ${company.bank_name}` : null,
    company.bank_account ? `Račun: ${company.bank_account}` : null,
  ]);

  const tableY = 380;
  doc.roundedRect(48, tableY, contentW, 26, 4).fill(NAVY);
  doc.font('Bold').fontSize(8).fillColor('#ffffff');
  doc.text('OPIS', 60, tableY + 9, { width: contentW - 245 });
  doc.text('KOL.', tableY + 9, 48 + contentW - 235, { width: 34, align: 'right' });
  doc.text('CENA', tableY + 9, 48 + contentW - 190, { width: 74, align: 'right' });
  doc.text('UKUPNO', tableY + 9, 48 + contentW - 105, { width: 90, align: 'right' });

  let y = tableY + 36;
  items.forEach((item, index) => {
    if (y > doc.page.height - 190) {
      doc.addPage();
      y = 60;
    }
    doc.font('Regular').fontSize(9).fillColor(NAVY);
    const height = Math.max(
      24,
      doc.heightOfString(item.description, { width: contentW - 245 }) + 12,
    );
    if (index % 2 === 0) doc.rect(48, y - 5, contentW, height).fill(LIGHT);
    doc.fillColor(NAVY).text(item.description, 60, y, { width: contentW - 245 });
    doc.text(String(Number(item.quantity)), 48 + contentW - 235, y, { width: 34, align: 'right' });
    doc.text(money(Number(item.unit_price)), 48 + contentW - 190, y, { width: 74, align: 'right' });
    doc.text(money(Number(item.quantity) * Number(item.unit_price)), 48 + contentW - 105, y, {
      width: 90,
      align: 'right',
    });
    y += height;
  });

  y += 10;
  if (y > doc.page.height - 180) {
    doc.addPage();
    y = 60;
  }
  const totalsX = doc.page.width - 250;
  doc.font('Regular').fontSize(9.5).fillColor(MUTED).text('Osnovica', totalsX, y, { width: 100 });
  doc.fillColor(NAVY).text(money(Number(invoice.subtotal)), totalsX + 100, y, { width: 100, align: 'right' });
  y += 21;
  doc.fillColor(MUTED).text(`PDV (${Number(invoice.tax_rate)}%)`, totalsX, y, { width: 100 });
  doc.fillColor(NAVY).text(money(Number(invoice.tax_total)), totalsX + 100, y, { width: 100, align: 'right' });
  y += 14;
  doc.moveTo(totalsX, y + 4).lineTo(doc.page.width - 48, y + 4).strokeColor(BORDER).stroke();
  y += 14;
  doc.font('Bold').fontSize(11).fillColor(NAVY).text('UKUPNO ZA PLAĆANJE', totalsX, y, { width: 155 });
  doc.fontSize(13).fillColor(TEAL).text(money(Number(invoice.total)), totalsX + 70, y - 1, {
    width: 130,
    align: 'right',
  });

  if (invoice.notes) {
    y += 52;
    doc.font('Regular').fontSize(8.5).fillColor(MUTED).text(invoice.notes, 48, y, { width: contentW - 120 });
  }

  footer(doc, company);
  return finalize(doc);
}

export function renderServiceReportPdf(order: Record<string, any>, company: Record<string, any>): Promise<Buffer> {
  const doc = createDoc();
  header(doc, company, 'Servisni izveštaj', order.order_number);
  const contentW = doc.page.width - 96;

  doc.font('Bold').fontSize(9).fillColor(MUTED).text('RADNI NALOG', 48, 148);
  doc.font('Bold').fontSize(18).fillColor(NAVY).text(order.order_number, 48, 162);
  doc.font('Regular').fontSize(8.5).fillColor(MUTED).text(`Kreirano: ${dateTime(order.created_at)}`, 48, 188);
  doc.text(`Status: ${STATUS[order.status] ?? order.status}`, 48, 202);
  doc.text(`Prioritet: ${order.priority}`, 48, 216);

  doc.roundedRect(315, 148, doc.page.width - 363, 78, 8).fill('#f0fdfa').strokeColor('#99f6e4').stroke();
  doc.font('Bold').fontSize(8).fillColor(TEAL).text('TERMIN INTERVENCIJE', 331, 160);
  doc.font('Bold').fontSize(12).fillColor(NAVY).text(dateTime(order.scheduled_start), 331, 177, {
    width: doc.page.width - 395,
  });
  doc.font('Regular').fontSize(9).fillColor(MUTED).text(
    order.scheduled_end ? `Planirani završetak: ${dateTime(order.scheduled_end)}` : 'Bez planiranog završetka',
    331,
    198,
    { width: doc.page.width - 395 },
  );

  doc.moveTo(48, 246).lineTo(doc.page.width - 48, 246).strokeColor(BORDER).stroke();

  // The report uses a clean three-column information strip.
  const colW = (contentW - 30) / 3;
  const blocks: [string, (string | null | undefined)[]][] = [
    ['Klijent', [
      order.client_name, order.location_name, order.location_address, order.location_city,
      order.contact_name ? `Kontakt: ${order.contact_name}` : null, order.contact_phone,
    ]],
    ['Tehničar', [
      order.technician_name ?? 'Nije dodeljen', order.technician_phone, order.branch_name,
      order.started_at ? `Početak: ${dateTime(order.started_at)}` : null,
      order.completed_at ? `Završetak: ${dateTime(order.completed_at)}` : null,
    ]],
    ['Oprema', [
      order.equipment_name ?? 'Bez opreme',
      order.equipment_brand ? `${order.equipment_brand} ${order.equipment_model ?? ''}` : null,
      order.equipment_serial ? `S/N: ${order.equipment_serial}` : null,
      order.equipment_warranty ? `Garancija do: ${date(order.equipment_warranty)}` : null,
    ]],
  ];
  blocks.forEach(([title, lines], index) => {
    const x = 48 + index * (colW + 15);
    infoBlock(doc, x, 264, colW, title, lines);
  });

  let y = 372;
  const section = (title: string, body: string) => {
    if (y > doc.page.height - 170) {
      doc.addPage();
      y = 60;
    }
    doc.font('Bold').fontSize(8.5).fillColor(TEAL).text(title.toUpperCase(), 48, y, { characterSpacing: 0.6 });
    y += 16;
    doc.font('Regular').fontSize(9.2).fillColor(NAVY).text(body || '—', 48, y, { width: contentW, lineGap: 3 });
    y = doc.y + 20;
  };

  section('Opis prijave', order.description || '—');
  section('Izveštaj tehničara', order.report_notes || '—');
  if (order.resolution_summary) section('Rezultat intervencije', order.resolution_summary);

  if (order.parts?.length) {
    if (y > doc.page.height - 160) {
      doc.addPage();
      y = 60;
    }
    doc.font('Bold').fontSize(8.5).fillColor(TEAL).text('UTROŠENI DELOVI', 48, y, { characterSpacing: 0.6 });
    y += 18;
    doc.roundedRect(48, y, contentW, 22, 3).fill(NAVY);
    doc.font('Bold').fontSize(7.5).fillColor('#ffffff').text('DEO', 58, y + 7);
    doc.text('KOLIČINA', doc.page.width - 160, y + 7, { width: 100, align: 'right' });
    y += 28;
    for (const part of order.parts) {
      if (y > doc.page.height - 120) {
        doc.addPage();
        y = 60;
      }
      doc.font('Regular').fontSize(8.8).fillColor(NAVY).text(part.name, 58, y, { width: contentW - 150 });
      doc.text(String(part.quantity), doc.page.width - 160, y, { width: 100, align: 'right' });
      y += 18;
    }
    y += 8;
  }

  if (y > doc.page.height - 210) {
    doc.addPage();
    y = 60;
  }
  doc.roundedRect(48, y, contentW, 52, 6).fill(LIGHT);
  doc.font('Bold').fontSize(8).fillColor(MUTED).text('RADNI SATI', 64, y + 12);
  doc.font('Bold').fontSize(14).fillColor(NAVY).text(`${Number(order.labor_hours || 0).toFixed(2)} h`, 64, y + 26);
  doc.font('Bold').fontSize(8).fillColor(MUTED).text('ZAVRŠENO', 230, y + 12);
  doc.font('Bold').fontSize(11).fillColor(NAVY).text(dateTime(order.completed_at), 230, y + 28);
  doc.font('Bold').fontSize(8).fillColor(MUTED).text('POTPIS KLIJENTA', doc.page.width - 290, y + 12);
  doc
    .font('Bold')
    .fontSize(11)
    .fillColor(NAVY)
    .text(order.signature_name ?? '—', doc.page.width - 290, y + 28, { width: 220 });
  y += 70;

  if (order.photos?.length) {
    if (y > doc.page.height - 230) {
      doc.addPage();
      y = 60;
    }
    doc.font('Bold').fontSize(8.5).fillColor(TEAL).text('FOTOGRAFIJE SA INTERVENCIJE', 48, y, {
      characterSpacing: 0.6,
    });
    y += 18;
    let x = 48;
    for (const photo of order.photos) {
      const filename = path.basename(String(photo.file_path));
      const full = path.join(path.resolve(process.cwd(), 'uploads'), filename);
      if (!fs.existsSync(full)) continue;
      if (y > doc.page.height - 180) {
        doc.addPage();
        y = 60;
        x = 48;
      }
      try {
        doc.image(full, x, y, { fit: [235, 150], align: 'center', valign: 'center' });
        doc.font('Regular').fontSize(7).fillColor(MUTED).text(
          `${photo.kind === 'BEFORE' ? 'Pre' : 'Posle'}${photo.caption ? ` — ${photo.caption}` : ''}`,
          x,
          y + 155,
          { width: 235 },
        );
      } catch {
        // Ignore photos in unsupported formats.
      }
      x += 252;
      if (x > doc.page.width - 280) {
        x = 48;
        y += 188;
      }
    }
    y += 120;
  }

  const sig = order.signature_data as string | null;
  if (sig?.match(/^data:image\/(png|jpe?g);base64,/)) {
    if (y > doc.page.height - 120) {
      doc.addPage();
      y = 60;
    }
    doc.font('Bold').fontSize(8.5).fillColor(TEAL).text('DIGITALNI POTPIS', 48, y);
    y += 14;
    const buffer = Buffer.from(sig.split(',')[1], 'base64');
    try {
      doc.image(buffer, 48, y, { fit: [180, 60] });
      doc.moveTo(48, y + 64).lineTo(240, y + 64).strokeColor(BORDER).stroke();
      doc.font('Regular').fontSize(8).fillColor(MUTED).text(order.signature_name ?? '', 48, y + 70);
    } catch {
      // Ignore invalid signature image.
    }
  }

  footer(doc, company);
  return finalize(doc);
}

function finalize(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
