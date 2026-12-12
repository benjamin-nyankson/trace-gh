import type { ApiSuccess, HealthStatusDto } from '@tracegh/types';

export const dynamic = 'force-dynamic';

/** Web liveness probe: confirms the Next.js server is serving requests. */
export function GET(): Response {
  const body: ApiSuccess<HealthStatusDto> = { data: { status: 'ok' } };
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
