import {
  sendJson,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../src/server/copilotService.js';
import { getLiveThreatFeeds } from '../src/server/securityToolsService.js';

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed. Use GET.' });
    return;
  }

  try {
    const urlObj = new URL(req.url || '/api/threat-feeds', 'http://localhost');
    const force = urlObj.searchParams.get('refresh') === '1';
    const payload = await getLiveThreatFeeds(force);

    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    if (typeof res.status === 'function' && typeof res.json === 'function') {
      const target = res.status(200);
      if (typeof target.json === 'function') {
        target.json(payload);
        return;
      }
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load threat intelligence feeds.';
    sendJson(res, 500, { error: message });
  }
}
