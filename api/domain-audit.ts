import {
  sendJson,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../src/server/copilotService.js';
import {
  runLiveDomainSecurityAudit,
  validatePublicDomain,
} from '../src/server/securityToolsService.js';

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method Not Allowed. Use GET ?domain=<hostname>.' });
    return;
  }

  const urlObj = new URL(req.url || '/api/domain-audit', 'http://localhost');
  const rawDomain = urlObj.searchParams.get('domain') ?? '';

  const check = validatePublicDomain(rawDomain);
  if (!check.ok || !check.domain) {
    sendJson(res, 400, { error: check.error ?? 'Invalid public domain.' });
    return;
  }

  try {
    const report = await runLiveDomainSecurityAudit(check.domain);
    sendJson(res, 200, report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Domain security audit failed.';
    const isSsrfOrValidation =
      message.includes('SSRF') ||
      message.includes('private') ||
      message.includes('prohibited') ||
      message.includes('Unable to resolve');
    sendJson(res, isSsrfOrValidation ? 400 : 502, { error: message });
  }
}
