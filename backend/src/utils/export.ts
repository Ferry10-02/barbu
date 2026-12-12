import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { EvidenceItem } from '../types/domain';
import { formatDateId, formatDateTimeId } from './date';

/**
 * Menghasilkan token QR acak tanpa menyematkan informasi sensitif apa pun.
 */
export function generateOpaqueQrToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Menghindari CSV injection (=, +, -, @) dan melakukan escaping standar RFC 4180.
 */
function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildEvidenceCsv(
  items: EvidenceItem[],
  filtersDescription: string,
  generatedBy: string,
): string {
  const lines: string[] = [];
  lines.push(escapeCsvCell('LAPORAN DATA BARANG BUKTI - SI-BARBU'));
  lines.push(`${escapeCsvCell('Waktu Pembuatan')},${escapeCsvCell(formatDateTimeId(new Date()))}`);
  lines.push(`${escapeCsvCell('Dibuat Oleh')},${escapeCsvCell(generatedBy)}`);
  lines.push(`${escapeCsvCell('Filter')},${escapeCsvCell(filtersDescription)}`);
  lines.push('');

  const headers = [
    'No',
    'Kode Registrasi Internal',
    'Nama Barang',
    'Kategori',
    'Referensi Perkara',
    'Tanggal Penerimaan',
    'Kondisi Saat Ini',
    'Status Pengelolaan',
    'Lokasi Penyimpanan',
    'Petugas Pencatat',
    'Waktu Pembaruan',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  items.forEach((item, idx) => {
    lines.push(
      [
        idx + 1,
        item.registration_code,
        item.name,
        item.category,
        item.case_reference_number ?? '-',
        formatDateId(item.received_date),
        item.current_condition,
        item.management_status,
        item.location_name ?? '-',
        item.recorder_name ?? item.recorded_by,
        formatDateTimeId(item.updated_at),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  });

  return '\uFEFF' + lines.join('\r\n');
}

export function buildEvidencePdfBuffer(
  items: EvidenceItem[],
  filtersDescription: string,
  generatedBy: string,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 36,
      info: {
        Title: 'Laporan Data Barang Bukti - SI-BARBU',
        Author: generatedBy,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header resmi bergaya profesional
    doc.rect(36, 32, 770, 56).fill('#142D4E');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text('SI-BARBU — LAPORAN PENDATAAN DAN PENGELOLAAN BARANG BUKTI', 50, 44);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#CBD5E1')
      .text(
        `Dibuat pada: ${formatDateTimeId(new Date())}  |  Pembuat: ${generatedBy}  |  Filter: ${filtersDescription}`,
        50,
        66,
      );

    doc.moveDown(2.5);
    doc.fillColor('#172B4D').font('Helvetica-Bold').fontSize(10);
    doc.text(`Total Data Tercakup: ${items.length} barang bukti`, 36, 102);

    const startY = 122;
    const cols = [
      { label: 'No', x: 36, width: 28 },
      { label: 'Kode Registrasi', x: 64, width: 105 },
      { label: 'Nama Barang', x: 169, width: 155 },
      { label: 'Kategori', x: 324, width: 90 },
      { label: 'Ref. Perkara', x: 414, width: 105 },
      { label: 'Tgl Terima', x: 519, width: 68 },
      { label: 'Kondisi', x: 587, width: 75 },
      { label: 'Status', x: 662, width: 144 },
    ];

    const drawTableHeader = (y: number) => {
      doc.rect(36, y, 770, 22).fill('#E2E8F0');
      doc.fillColor('#172B4D').font('Helvetica-Bold').fontSize(8.5);
      for (const col of cols) {
        doc.text(col.label, col.x + 4, y + 7, { width: col.width - 8, ellipsis: true });
      }
      return y + 22;
    };

    let y = drawTableHeader(startY);
    doc.font('Helvetica').fontSize(8.5);

    if (items.length === 0) {
      doc
        .fillColor('#64748B')
        .text('Tidak ada data barang bukti yang sesuai dengan filter yang dipilih.', 40, y + 12);
    } else {
      items.forEach((item, index) => {
        if (y > 530) {
          doc.addPage();
          y = drawTableHeader(40);
          doc.font('Helvetica').fontSize(8.5);
        }

        if (index % 2 === 1) {
          doc.rect(36, y, 770, 22).fill('#F8FAFC');
        }

        doc.fillColor('#172B4D');
        const values = [
          String(index + 1),
          item.registration_code,
          item.name,
          item.category,
          item.case_reference_number ?? '-',
          formatDateId(item.received_date),
          item.current_condition,
          item.management_status,
        ];

        values.forEach((val, idx) => {
          doc.text(val, cols[idx].x + 4, y + 6, {
            width: cols[idx].width - 8,
            height: 14,
            ellipsis: true,
          });
        });

        doc
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .moveTo(36, y + 22)
          .lineTo(806, y + 22)
          .stroke();

        y += 22;
      });
    }

    doc
      .fontSize(8)
      .fillColor('#64748B')
      .text(
        'Catatan: Dokumen ini dihasilkan otomatis oleh SI-BARBU (prototipe akademik pengelolaan barang bukti).',
        36,
        555,
      );

    doc.end();
  });
}
