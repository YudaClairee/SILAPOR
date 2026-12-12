// Admin reports CSV export: GET /api/admin/reports/export.
//
// Admin-only (`requireAdmin` here and inside `exportAdminReportsCsvRoute`).
// Accepts the same filter query parameters as `/api/admin/reports` (ignoring
// client pagination) and returns an RFC 4180 UTF-8 CSV attachment.
import { createFileRoute } from '@tanstack/react-router';
import { randomUUID } from 'node:crypto';
import { createLogger, redact, toHttpResponse, withRequestId } from '@silapor/shared';
import { requireAdmin } from '../../../server/auth';
import { exportAdminReportsCsvRoute } from '../../../server/reports';

const logger = createLogger({ service: 'web' });
const ROUTE = '/api/admin/reports/export';

export const Route = createFileRoute('/api/admin/reports/export')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) =>
        withRequestId(randomUUID(), async () => {
          const started = Date.now();
          try {
            const user = await requireAdmin(request);
            const result = await exportAdminReportsCsvRoute(request, request.url);
            logger.info('admin reports exported as csv', {
              route: ROUTE,
              result: 'ok',
              userId: user.id,
              durationMs: Date.now() - started,
              details: redact({ count: result.count, total: result.total }),
            });
            return new Response(result.csv, {
              status: 200,
              headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="${result.filename}"`,
                'Cache-Control': 'no-store',
              },
            });
          } catch (error) {
            const mapped = toHttpResponse(error);
            if (mapped.status >= 500) {
              logger.error('admin reports export failed', {
                route: ROUTE,
                code: mapped.body.error.code,
                durationMs: Date.now() - started,
              });
            } else {
              logger.warn('admin reports export rejected', {
                route: ROUTE,
                code: mapped.body.error.code,
                durationMs: Date.now() - started,
              });
            }
            return Response.json(mapped.body, { status: mapped.status });
          }
        }),
    },
  },
});
