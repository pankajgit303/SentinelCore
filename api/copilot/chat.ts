import {
  answerCopilotChat,
  readJsonBody,
  sendJson,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../../src/server/copilotService.js';
import type { SocState } from '../../src/types/soc.js';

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
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const state = (body.state as SocState | undefined) ?? null;

  if (!question) {
    sendJson(res, 400, { error: 'Question is required.' });
    return;
  }

  const response = await answerCopilotChat(question, state);
  sendJson(res, 200, response);
}
