import { GoogleGenAI } from '@google/genai';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ATTACK_SCENARIOS } from '../data/topology.js';
import { buildLocalCopilotReply, buildLocalThreatAnalysis } from '../engine/socEngine.js';
import type { CopilotAnalysis, ScenarioId, SocState } from '../types/soc.js';

export const GEMINI_MODEL = 'gemini-2.5-flash';

export interface ServerlessRequest extends IncomingMessage {
  body?: unknown;
}

export interface ServerlessResponse extends ServerResponse {
  status?: (code: number) => ServerlessResponse;
  json?: (payload: unknown) => void;
}

export function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY' || key === 'your_gemini_api_key_here' || key.length < 12) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
  });
}

export function isScenarioId(value: unknown): value is ScenarioId {
  return typeof value === 'string' && value in ATTACK_SCENARIOS;
}

export async function analyzeCopilotScenario(scenarioId: ScenarioId): Promise<CopilotAnalysis> {
  const fallback = buildLocalThreatAnalysis(scenarioId);
  const ai = getGeminiClient();
  if (!ai) {
    return fallback;
  }

  const scenario = ATTACK_SCENARIOS[scenarioId];
  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction:
        'You are SentinelCore 3D India Sovereign AI SOC Copilot, a senior enterprise & critical infrastructure security analyst aligned with CERT-In 6-hour mandatory incident reporting, NCIIPC, RBI CSF, and DPDP Act 2023. Be concise, authoritative, and technical. Return valid JSON matching the requested schema.',
      input: `Analyze this active simulated Indian Sovereign security incident and produce a concise 2-sentence executive summary and 1-sentence attack path recommendation.\nScenario: ${scenario.name}\nCERT-In Category: ${scenario.certInCategory}\nCompliance: ${scenario.complianceTags.join(', ')}\nOrigin Geo & ASN: ${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}, IP ${scenario.attackerIp})\nTarget Indian Sovereign Hub: ${scenario.targetHubId}\nMITRE ATT&CK: ${scenario.mitreId} (${scenario.mitreTactic})\nCVSS: ${scenario.cvss}\nEntry Node: ${scenario.entryNodeId}\nAffected Nodes: ${scenario.affectedNodeIds.join(', ')}\nFalse Positive: ${scenario.isFalsePositive}\nContext: ${scenario.summary}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: { type: 'string' },
            attackPathNarrative: { type: 'string' },
          },
          required: ['executiveSummary', 'attackPathNarrative'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (raw) {
      const parsed = JSON.parse(raw) as {
        executiveSummary?: string;
        attackPathNarrative?: string;
      };
      if (parsed.executiveSummary && parsed.attackPathNarrative) {
        return {
          ...fallback,
          executiveSummary: parsed.executiveSummary,
          attackPathNarrative: parsed.attackPathNarrative,
          engine: 'gemini-2.5-flash',
        };
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function answerCopilotChat(
  question: string,
  state?: SocState | null,
): Promise<{ reply: string; engine: 'gemini-2.5-flash' | 'sentinel-local-engine' }> {
  const safeState = state ?? undefined;
  const fallbackReply = safeState
    ? buildLocalCopilotReply(question, safeState)
    : 'SentinelCore 3D local telemetry engine active. Trigger or select a threat scenario to inspect live IOCs, CERT-In 6h SLA posture, and recommended SOAR containment.';

  const ai = getGeminiClient();
  if (!ai || !safeState) {
    return { reply: fallbackReply, engine: 'sentinel-local-engine' };
  }

  const activeScenario = safeState.activeScenarioId
    ? ATTACK_SCENARIOS[safeState.activeScenarioId]
    : null;
  const contextSummary = [
    `Threat Level: ${safeState.threatLevel}`,
    `Global Traffic: ${safeState.metrics.globalTrafficGbps} Gbps | Risk Index: ${safeState.metrics.threatRiskIndex}/100 | Blocked/min: ${safeState.metrics.blockedPerMin}`,
    `Active Threats: ${safeState.metrics.activeThreats} | System Integrity: ${safeState.metrics.systemIntegrity}%`,
    activeScenario
      ? `Active Scenario: ${activeScenario.name} (${activeScenario.mitreId}, CVSS ${activeScenario.cvss}, Origin: ${activeScenario.sourceCountryCode} ${activeScenario.sourceCity} ${activeScenario.sourceAsn}, Target Hub: ${activeScenario.targetHubId}, Affected: ${activeScenario.affectedNodeIds.join(', ')}, IOCs: ${activeScenario.iocs.map((i) => `${i.label}=${i.value}`).join('; ')}, FalsePositive=${activeScenario.isFalsePositive})`
      : 'Active Scenario: None (Nominal Baseline)',
    safeState.lastIncidentReport
      ? `Last Resolved Incident: ${safeState.lastIncidentReport.incidentId} (${safeState.lastIncidentReport.scenarioName} from ${safeState.lastIncidentReport.originLocation} / ${safeState.lastIncidentReport.sourceAsn}, Action=${safeState.lastIncidentReport.actionTaken}, Outcome=${safeState.lastIncidentReport.outcome})`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction:
        'You are SentinelCore 3D AI SOC Copilot. Answer the security analyst in 2-4 crisp, factual sentences grounded strictly in the provided live network telemetry. Avoid markdown headings and fluff.',
      input: `Live SOC Telemetry:\n${contextSummary}\n\nAnalyst Question: ${question}`,
    });

    const text = interaction.output_text?.trim();
    if (text) {
      return { reply: text, engine: 'gemini-2.5-flash' };
    }
    return { reply: fallbackReply, engine: 'sentinel-local-engine' };
  } catch {
    return { reply: fallbackReply, engine: 'sentinel-local-engine' };
  }
}

export async function readJsonBody(req: ServerlessRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body as Record<string, unknown>;
    }
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body) as Record<string, unknown>;
      } catch {
        return {};
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        return JSON.parse(req.body.toString('utf8')) as Record<string, unknown>;
      } catch {
        return {};
      }
    }
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 1024 * 1024; // 1 MB limit

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes <= maxBytes) {
        chunks.push(buf);
      }
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export function sendJson(res: ServerlessResponse, statusCode: number, payload: unknown): void {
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
