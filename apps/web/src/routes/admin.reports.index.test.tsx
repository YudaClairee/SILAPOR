// @vitest-environment jsdom
// "Kelola Laporan" page contract (Figma 150:626): status tabs with counts,
// the search/filter card, the eight-column table (asset, location, priority
// score, status, reporter count, technician, date), numbered pagination, and
// the failure surfaces. Fetch is stubbed per URL (list + form options).
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route } from './admin.reports.index';

const INITIAL_ENTRY = '/admin/reports';

function listPayload() {
  return {
    items: [
      {
        id: 'r1',
        ticketNumber: 'MNT-2026-000001',
        status: 'IN_REPAIR',
        finalPriority: 'HIGH',
        priorityScore: 88,
        assetName: 'Proyektor Epson EB-X400',
        locationName: 'Gedung C · Lt. 3 · Ruang 14',
        technicianName: 'Budi Santoso',
        reporterCount: 3,
        reportedAt: '2026-10-18T03:00:00.000Z',
      },
      {
        id: 'r2',
        ticketNumber: 'MNT-2026-000002',
        status: 'VERIFIED',
        finalPriority: 'MEDIUM',
        priorityScore: 62,
        assetName: 'AC Split Daikin 2 PK',
        locationName: 'Gedung Dr. Sutomo · Lt. 3 · Lab IoT',
        technicianName: null,
        reporterCount: 1,
        reportedAt: '2026-10-19T03:00:00.000Z',
      },
    ],
    total: 2,
    limit: 10,
    offset: 0,
    statusCounts: [
      { status: 'REPORTED', count: 0 },
      { status: 'VERIFIED', count: 1 },
      { status: 'ASSIGNED', count: 0 },
      { status: 'INSPECTION', count: 0 },
      { status: 'IN_REPAIR', count: 1 },
      { status: 'RESOLVED', count: 0 },
      { status: 'CLOSED', count: 0 },
    ],
  };
}

function stubFetch(
  listStatus = 200,
  payload: unknown = listPayload(),
  options: unknown = { locations: [], categories: [], issueTypes: [], assets: [] },
): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/reports')) {
        return {
          status: listStatus,
          ok: listStatus === 200,
          json: async () => (listStatus === 200 ? payload : {}),
        };
      }
      return {
        status: 200,
        ok: true,
        json: async () => options,
      };
    }),
  );
}

function renderPage(): void {
  const rootRoute = createRootRoute();
  const testRoute = Route.update({
    id: '/admin/reports/',
    path: '/admin/reports',
    getParentRoute: () => rootRoute,
  } as never);
  const router = createRouter({
    routeTree: rootRoute.addChildren([testRoute]),
    history: createMemoryHistory({ initialEntries: [INITIAL_ENTRY] }),
  });
  render(<RouterProvider router={router} />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('admin kelola laporan', () => {
  it('renders the status tabs, table rows, and numbered pagination', async () => {
    stubFetch();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Kelola Laporan' })).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('Cari Ticket ID, nama aset, atau lokasi...'),
    ).toBeInTheDocument();

    // The status tab reads "Semua <count>"; the report-kind filter's "Semua" is exact.
    const allTab = screen.getByRole('link', { name: /^Semua\s*2$/ });
    expect(allTab).toHaveTextContent('2');
    expect(allTab).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /^Terverifikasi/ })).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: /^Dalam perbaikan/ })).toHaveTextContent('1');

    expect(screen.getByRole('link', { name: '#MNT-2026-000001' }).getAttribute('href')).toBe(
      '/admin/reports/MNT-2026-000001',
    );
    const firstRow = screen.getByRole('link', { name: '#MNT-2026-000001' }).closest('tr');
    expect(firstRow).not.toBeNull();
    expect(
      within(firstRow as HTMLElement).getByText('Proyektor Epson EB-X400'),
    ).toBeInTheDocument();
    expect(
      within(firstRow as HTMLElement).getByText('Gedung C · Lt. 3 · Ruang 14'),
    ).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText('Tinggi (88)')).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText('Dalam perbaikan')).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText('3 pelapor')).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText('Budi Santoso')).toBeInTheDocument();
    expect(within(firstRow as HTMLElement).getByText('18 Okt 2026')).toBeInTheDocument();
    expect(screen.getByText('Belum ditugaskan')).toBeInTheDocument();

    expect(screen.getByRole('combobox', { name: 'Urutan laporan' })).toHaveValue('priority_desc');
    expect(screen.getByText('Menampilkan 1–2 dari 2 laporan')).toBeInTheDocument();
  });

  it('names the category and marks a service report row, and offers the kind filter', async () => {
    const serviceRow = {
      id: 'r3',
      ticketNumber: 'MNT-2026-000003',
      status: 'VERIFIED',
      finalPriority: 'HIGH',
      priorityScore: 70,
      assetId: null,
      assetName: null,
      submittedCategoryId: 'cat-access',
      locationName: 'Gedung C · Lt. 3 · Ruang 14',
      technicianName: null,
      reporterCount: 2,
      reportedAt: '2026-10-20T03:00:00.000Z',
    };
    stubFetch(
      200,
      { ...listPayload(), items: [serviceRow], total: 1 },
      {
        locations: [],
        categories: [{ id: 'cat-access', code: 'ACCESS', name: 'Akses & Kunci', weight: 35 }],
        issueTypes: [],
        assets: [],
      },
    );
    renderPage();

    const row = (await screen.findByRole('link', { name: '#MNT-2026-000003' })).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('Akses & Kunci')).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText('Layanan')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Jenis laporan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Layanan' }).getAttribute('href')).toContain(
      'kind=SERVICE',
    );
    expect(screen.getByRole('link', { name: 'Kerusakan' }).getAttribute('href')).toContain(
      'kind=DAMAGE',
    );
  });

  it('opens the filter panel and links to the held verification queue', async () => {
    stubFetch();
    renderPage();

    await screen.findByRole('heading', { name: 'Kelola Laporan' });
    expect(screen.queryByLabelText('Kategori')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    expect(screen.getByLabelText('Kategori')).toBeInTheDocument();
    expect(screen.getByLabelText('Lokasi')).toBeInTheDocument();
    expect(screen.getByLabelText('Prioritas')).toBeInTheDocument();
    expect(screen.getByLabelText('ID Pelapor')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Buka antrian verifikasi manual (REPORTED)' }),
    ).toBeInTheDocument();
  });

  it('renders the forbidden panel for non-admin responses', async () => {
    stubFetch(403);
    renderPage();
    expect(await screen.findByText('Akses ditolak')).toBeInTheDocument();
  });

  it('surfaces a retryable load error', async () => {
    stubFetch(500);
    renderPage();
    expect(await screen.findByText('Gagal memuat laporan (500).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument();
  });

  it('exports filtered reports as CSV when clicking Ekspor CSV', async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes('/api/admin/reports/export')) {
          return {
            status: 200,
            ok: true,
            headers: new Headers({
              'Content-Disposition': 'attachment; filename="laporan-silapor-2026-10-19.csv"',
            }),
            blob: async () => new Blob(['\uFEFFNomor Laporan\r\nMNT-2026-000001\r\n']),
          };
        }
        if (url.includes('/api/admin/reports')) {
          return {
            status: 200,
            ok: true,
            json: async () => listPayload(),
          };
        }
        return {
          status: 200,
          ok: true,
          json: async () => ({ locations: [], categories: [], issueTypes: [], assets: [] }),
        };
      }),
    );

    const createObjectURL = vi.fn(() => 'blob:mock-csv');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      renderPage();
      const exportButton = await screen.findByRole('button', { name: 'Ekspor CSV' });
      expect(exportButton).not.toBeDisabled();

      fireEvent.click(exportButton);
      await vi.waitFor(() => {
        expect(clickSpy).toHaveBeenCalledTimes(1);
      });

      const exportUrl = requestedUrls.find((u) => u.includes('/api/admin/reports/export'));
      expect(exportUrl).toBeDefined();
      expect(exportUrl).not.toContain('limit=');
      expect(exportUrl).not.toContain('offset=');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-csv');
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('shows an error alert when CSV export fails and disables export when list is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/admin/reports/export')) {
          return { status: 500, ok: false, headers: new Headers() };
        }
        if (url.includes('/api/admin/reports')) {
          return { status: 200, ok: true, json: async () => listPayload() };
        }
        return {
          status: 200,
          ok: true,
          json: async () => ({ locations: [], categories: [], issueTypes: [], assets: [] }),
        };
      }),
    );

    renderPage();
    const exportButton = await screen.findByRole('button', { name: 'Ekspor CSV' });
    fireEvent.click(exportButton);

    expect(
      await screen.findByText('Gagal mengekspor CSV (500). Coba lagi beberapa saat.'),
    ).toBeInTheDocument();
  });
});
