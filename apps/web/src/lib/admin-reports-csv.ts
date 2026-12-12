// Pure CSV formatter for admin report exports (RFC 4180 + Excel UTF-8 BOM +
// spreadsheet formula-injection guard). No DB, no HTTP, no DOM.
import { priorityLabel, statusLabel } from './admin-reports.js';

export interface AdminReportCsvRow {
  readonly ticketNumber: string;
  readonly assetId: string | null;
  readonly assetName: string | null;
  readonly submittedCategoryId: string;
  readonly finalCategoryId?: string | null | undefined;
  readonly locationName: string | null;
  readonly description: string;
  readonly finalPriority: string | null;
  readonly priorityScore: number | null;
  readonly status: string;
  readonly reporterCount: number | null;
  readonly technicianName: string | null;
  readonly reportedAt: Date | string;
  readonly resolvedAt?: Date | string | null | undefined;
}

export const ADMIN_REPORT_CSV_HEADERS = [
  'Nomor Laporan',
  'Jenis',
  'Kategori',
  'Aset / Layanan',
  'Lokasi',
  'Deskripsi',
  'Prioritas',
  'Skor Prioritas',
  'Status',
  'Jumlah Pelapor',
  'Teknisi Bertugas',
  'Tanggal Lapor (WIB)',
  'Tanggal Selesai (WIB)',
] as const;

const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula
 * injection (`=`, `+`, `-`, `@`, tab, CR at the start of text values).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  let text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : value;
  if (typeof value === 'string' && text !== '' && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function formatWibDateTime(value: Date | string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' ? value : '';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

export function buildAdminReportsCsvFilename(now: Date = new Date()): string {
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return `laporan-silapor-${datePart}.csv`;
}

export function formatAdminReportsCsv(
  rows: ReadonlyArray<AdminReportCsvRow>,
  categoryNames: ReadonlyMap<string, string>,
): string {
  const lines: string[] = [ADMIN_REPORT_CSV_HEADERS.map(escapeCsvCell).join(',')];

  for (const row of rows) {
    const categoryId = row.finalCategoryId ?? row.submittedCategoryId;
    const categoryName = categoryNames.get(categoryId) ?? '';
    const isService = row.assetId === null;
    const targetName = row.assetName ?? categoryName;
    const cells = [
      row.ticketNumber,
      isService ? 'Layanan' : 'Kerusakan',
      categoryName,
      targetName,
      row.locationName ?? '',
      row.description,
      priorityLabel(row.finalPriority),
      row.priorityScore,
      statusLabel(row.status),
      row.reporterCount ?? 1,
      row.technicianName ?? '',
      formatWibDateTime(row.reportedAt),
      formatWibDateTime(row.resolvedAt),
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
