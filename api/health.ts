import type { IncomingMessage, ServerResponse } from 'node:http';

interface HealthResponse extends ServerResponse {
  status?: (code: number) => HealthResponse;
  json?: (payload: unknown) => void;
}

function sendHealthJson(res: HealthResponse, statusCode: number, payload: unknown): void {
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(statusCode);
    if (typeof target.json === 'function') {
      target.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: IncomingMessage,
  res: HealthResponse,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    sendHealthJson(res, 200, { ok: true });
    return;
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendHealthJson(res, 405, { error: 'Method Not Allowed.' });
    return;
  }

  sendHealthJson(res, 200, {
    status: 'ok',
    service: 'sentinelcore-3d',
    version: '2.5.0',
    timestamp: new Date().toISOString(),
  });
}
