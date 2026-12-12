import { describe, expect, it } from 'vitest';
import {
  ADMIN_REPORT_CSV_HEADERS,
  buildAdminReportsCsvFilename,
  escapeCsvCell,
  formatAdminReportsCsv,
} from './admin-reports-csv';

describe('admin reports csv formatter', () => {
  it('escapes commas, quotes, newlines, and spreadsheet formulas', () => {
    expect(escapeCsvCell('AC rusak, bocor')).toBe('"AC rusak, bocor"');
    expect(escapeCsvCell('Ruang "Lab" A')).toBe('"Ruang ""Lab"" A"');
    expect(escapeCsvCell('baris 1\nbaris 2')).toBe('"baris 1\nbaris 2"');
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(88)).toBe('88');
  });

  it('formats damage and service reports with UTF-8 BOM, WIB timestamps, and category fallback', () => {
    const categories = new Map([
      ['cat-hvac', 'HVAC & AC'],
      ['cat-access', 'Akses & Kunci'],
    ]);
    const csv = formatAdminReportsCsv(
      [
        {
          ticketNumber: 'MNT-2026-000001',
          assetId: 'asset-1',
          assetName: 'AC Split Daikin 2 PK',
          submittedCategoryId: 'cat-hvac',
          finalCategoryId: 'cat-hvac',
          locationName: 'Gedung C · Lt. 3 · Ruang 14',
          description: 'AC tidak dingin, keluar air',
          finalPriority: 'HIGH',
          priorityScore: 88,
          status: 'RESOLVED',
          reporterCount: 3,
          technicianName: 'Budi Santoso',
          reportedAt: '2026-10-18T03:30:00.000Z',
          resolvedAt: '2026-10-19T05:15:00.000Z',
        },
        {
          ticketNumber: 'MNT-2026-000002',
          assetId: null,
          assetName: null,
          submittedCategoryId: 'cat-access',
          finalCategoryId: null,
          locationName: 'Gedung Dr. Sutomo · Lt. 1',
          description: '=Pintu ruangan terkunci',
          finalPriority: null,
          priorityScore: null,
          status: 'REPORTED',
          reporterCount: 1,
          technicianName: null,
          reportedAt: '2026-10-20T01:00:00.000Z',
          resolvedAt: null,
        },
      ],
      categories,
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(ADMIN_REPORT_CSV_HEADERS.join(','));
    expect(lines[1]).toBe(
      'MNT-2026-000001,Kerusakan,HVAC & AC,AC Split Daikin 2 PK,Gedung C · Lt. 3 · Ruang 14,"AC tidak dingin, keluar air",Tinggi,88,Selesai,3,Budi Santoso,2026-10-18 10:30,2026-10-19 12:15',
    );
    expect(lines[2]).toBe(
      "MNT-2026-000002,Layanan,Akses & Kunci,Akses & Kunci,Gedung Dr. Sutomo · Lt. 1,'=Pintu ruangan terkunci,Belum ditetapkan,,Dilaporkan,1,,2026-10-20 08:00,",
    );
  });

  it('builds a WIB date-stamped csv filename', () => {
    const filename = buildAdminReportsCsvFilename(new Date('2026-10-18T18:00:00.000Z'));
    expect(filename).toBe('laporan-silapor-2026-10-19.csv');
  });
});
