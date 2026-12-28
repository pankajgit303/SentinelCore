import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { ATTACK_SCENARIOS } from './src/data/topology.ts';
import { buildLocalCopilotReply, buildLocalThreatAnalysis } from './src/engine/socEngine.ts';
import type { ScenarioId, SocState } from './src/types/soc.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-2.5-flash';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY' || key.length < 12) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Live AI SOC Copilot — Automated Threat Analysis Endpoint
  app.post('/api/copilot/analyze', async (req, res) => {
    const scenarioId = req.body?.scenarioId as ScenarioId | undefined;
    if (!scenarioId || !(scenarioId in ATTACK_SCENARIOS)) {
      res.status(400).json({ error: 'Invalid or missing scenarioId.' });
      return;
    }

    const fallback = buildLocalThreatAnalysis(scenarioId);
    const ai = getGeminiClient();
    if (!ai) {
      res.json(fallback);
      return;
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
          res.json({
            ...fallback,
            executiveSummary: parsed.executiveSummary,
            attackPathNarrative: parsed.attackPathNarrative,
            engine: 'gemini-2.5-flash',
          });
          return;
        }
      }
      res.json(fallback);
    } catch {
      res.json(fallback);
    }
  });

  // Live AI SOC Copilot — Contextual Follow-Up Chat Endpoint
  app.post('/api/copilot/chat', async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const state = req.body?.state as SocState | undefined;

    if (!question || !state) {
      res.status(400).json({ error: 'Question and network state are required.' });
      return;
    }

    const fallbackReply = buildLocalCopilotReply(question, state);
    const ai = getGeminiClient();
    if (!ai) {
      res.json({ reply: fallbackReply, engine: 'sentinel-local-engine' });
      return;
    }

    const activeScenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;
    const contextSummary = [
      `Threat Level: ${state.threatLevel}`,
      `Global Traffic: ${state.metrics.globalTrafficGbps} Gbps | Risk Index: ${state.metrics.threatRiskIndex}/100 | Blocked/min: ${state.metrics.blockedPerMin}`,
      `Active Threats: ${state.metrics.activeThreats} | System Integrity: ${state.metrics.systemIntegrity}%`,
      activeScenario
        ? `Active Scenario: ${activeScenario.name} (${activeScenario.mitreId}, CVSS ${activeScenario.cvss}, Origin: ${activeScenario.sourceCountryCode} ${activeScenario.sourceCity} ${activeScenario.sourceAsn}, Target Hub: ${activeScenario.targetHubId}, Affected: ${activeScenario.affectedNodeIds.join(', ')}, IOCs: ${activeScenario.iocs.map((i) => `${i.label}=${i.value}`).join('; ')}, FalsePositive=${activeScenario.isFalsePositive})`
        : 'Active Scenario: None (Nominal Baseline)',
      state.lastIncidentReport
        ? `Last Resolved Incident: ${state.lastIncidentReport.incidentId} (${state.lastIncidentReport.scenarioName} from ${state.lastIncidentReport.originLocation} / ${state.lastIncidentReport.sourceAsn}, Action=${state.lastIncidentReport.actionTaken}, Outcome=${state.lastIncidentReport.outcome})`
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
        res.json({ reply: text, engine: 'gemini-2.5-flash' });
        return;
      }
      res.json({ reply: fallbackReply, engine: 'sentinel-local-engine' });
    } catch {
      res.json({ reply: fallbackReply, engine: 'sentinel-local-engine' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SentinelCore 3D server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start SentinelCore 3D server:', err);
  process.exit(1);
});
