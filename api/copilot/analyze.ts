import {
  analyzeCopilotScenario,
  isScenarioId,
  readJsonBody,
  sendJson,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../../src/server/copilotService.js';

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const body = await readJsonBody(req);
  const scenarioId = body.scenarioId;
  if (!isScenarioId(scenarioId)) {
    sendJson(res, 400, { error: 'Invalid or missing scenarioId.' });
    return;
  }

  const analysis = await analyzeCopilotScenario(scenarioId);
  sendJson(res, 200, analysis);
}
