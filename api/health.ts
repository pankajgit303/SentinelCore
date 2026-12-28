import {
  GEMINI_MODEL,
  getGeminiClient,
  sendJson,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../src/server/copilotService.js';

export default function handler(req: ServerlessRequest, res: ServerlessResponse): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed.' });
    return;
  }

  const geminiConfigured = getGeminiClient() !== null;
  sendJson(res, 200, {
    status: 'ok',
    service: 'sentinelcore-3d',
    version: '2.5.0',
    engine: geminiConfigured ? GEMINI_MODEL : 'sentinel-local-engine',
  });
}
