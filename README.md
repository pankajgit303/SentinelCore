<div align="center">

# SentinelCore 3D — Spatial AI SOC & Cyber Threat Visualizer

**Real-Time 3D Geospatial Cyber Command Center • Enterprise Network Topology • CERT-In 6h SLA Compliance Engine • AI SOC Copilot**

[![Live Demo](https://img.shields.io/badge/Live_Demo-sentinelcore--3d.vercel.app-00E5FF?style=for-the-badge&logo=vercel&logoColor=white)](https://sentinelcore-3d.vercel.app/)
[![React 19](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.188_WebGL2-03060C?style=for-the-badge&logo=threedotjs&logoColor=00E5FF)](https://threejs.org/)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-3D_Satellite_Globe-10B981?style=for-the-badge&logo=maplibre&logoColor=white)](https://maplibre.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4.3-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Framer Motion](https://img.shields.io/badge/Framer_Motion-15.0-818CF8?style=for-the-badge&logo=framer&logoColor=white)](https://www.framer.com/motion/)
[![Gemini API](https://img.shields.io/badge/Gemini_2.5_Flash-AI_Copilot-10B981?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

<br />

<a href="https://sentinelcore-3d.vercel.app/">
  <img src="./public/og-preview.jpg" alt="SentinelCore 3D — Spatial AI SOC Live Preview" width="100%" />
</a>

</div>

---

## Overview

**SentinelCore 3D (v2.5 — India Sovereign Edition)** is an interactive, canvas-first **3D Security Operations Center (SOC)** and real-time cyber threat simulation platform built with **React 19**, **Three.js (WebGL2 + custom GLSL shaders)**, **Zustand**, and **Google Gemini (`@google/genai`)**.

Designed around a deep-space optical-glass spatial HUD, SentinelCore 3D keeps **70–75% of the viewport open** to a 60 FPS 3D WebGL world while giving security analysts instant access to multi-vector attack simulations, Wireshark-inspired packet hex dissection, MITRE ATT&CK technique mapping, automated SOAR containment playbooks, and structured **CERT-In 6-Hour SLA** regulatory incident reporting.

---

## Core Modules & Capabilities

### 1. Dual-Mode 3D Spatial Engine (`MapLibre 3D Satellite Globe` + `Three.js Enterprise Topology`)
- **View A — Real-World Space-to-Street 3D Satellite Globe (`Default`, Zero API Key Required):**
  - Powered by **MapLibre GL JS (`projection: { type: 'globe' }`)** + **`@deck.gl/mapbox` 3D `ArcLayer`** with a deep-space `#03060C` starfield, atmospheric Fresnel sky halo, and an offline Natural Earth 1:50m (`world-atlas/countries-50m.json`) fallback substrate.
  - **3 Instant Map Layer Styles:** **Real Satellite** (color-graded Esri World Imagery + tactical boundaries), **Tactical Dark** (Esri Dark Gray Tactical Canvas), and **Hybrid** (Satellite + roads, borders & labels), zoomable smoothly from planetary orbit (`zoom 1.5`) down to **real-world Indian city streets, coastlines & neighborhoods (`zoom 15+`)**.
  - **Subsea Fiber Corridors & Real-Time Solar Terminator:** Toggleable submarine cable routes landing in **Mumbai** and **Chennai** (`SEA-ME-WE 6`, `2Africa Pearls`, `IMEWE`, `i2i`, `Bay of Bengal Gateway`) with capacity hover cards, plus a live astronomical UTC day/night terminator polygon.
  - **Live Visitor Geolocation & OSINT IP/Domain Tracer:** Silently maps the analyst's public IP/ISP (`ipwho.is` with 1-click IP privacy mask) to the nearest Indian Sovereign Hub via Haversine distance, resolves any domain via **Cloudflare DNS-over-HTTPS**, flies the 3D globe to the target host, draws a live geodesic trace arc with optical RTT, and feeds real OSINT context into the **AI SOC Copilot**.
- **View B — Internal 3D Enterprise Network Topology (`Three.js WebGL2`):**
  - Clicking any Sovereign Hub's **`Enter 3D Internal Topology`** action cleanly releases the globe WebGL context and mounts a multi-tier Three.js 3D enterprise network (`Sentinel Sovereign AI Core`, `DMZ Gateway`, `WAF / Load Balancer`, `Edge Banking API`, `IAM Vault`, `Microservices Mesh`, `K8s Workers`, `Corporate Endpoints`, and `Encrypted Core DB`).
  - Features calibrated `UnrealBloomPass` post-processing, a rotating holographic floor radar sweep, and animated **Emerald Hexagonal Zero-Trust Defense Shield Domes** upon threat neutralization.

### 2. Live Threat Simulations & Forensic Replay
Trigger **7 realistic cyber scenarios** directly from the floating Bottom Command Dock or Command Palette (`⌘K`):
1. **UPI / BFSI DDoS** (`MITRE T1498`) — Volumetric flood targeting Mumbai BFSI & Chennai Subsea Gateway.
2. **IAM / Identity Hijack** (`MITRE T1110`) — Distributed credential stuffing against Delhi NCR Gov / IAM Vault.
3. **Grid SCADA Ransomware** (`MITRE T1486 / T1021`) — SMB/RPC lateral movement across Kolkata Power Grid & Hyderabad Vault.
4. **Banking API Exfiltration** (`MITRE T1041`) — Stealth outbound PII/token siphon from Mumbai Core DB & Bengaluru Cloud.
5. **Spear-Phishing** (`MITRE T1566`) — Weaponized executive lure targeting Corporate Endpoints.
6. **Subsea C2 Beacon** (`MITRE T1071`) — Covert HTTP/3 command-and-control channel via Chennai Telecom Gateway.
7. **Festive Traffic Spike** *(Benign False Positive)* — Simulated Diwali / IPL / UPI surge that tests analyst triage without triggering false regulatory alarms.

Includes a live **Cyber Kill-Chain Stepper** (`Reconnaissance → Initial Access → Lateral Movement → Exfiltration → Contained`) and an interactive **Forensic Timeline Scrubber** to step backward and forward through every lateral hop.

### 3. Indian Regulatory Compliance & Strict IST Telemetry
- **Live CERT-In 6-Hour Mandatory Reporting SLA:** Automatically starts a live ticking `CERT-In 6h SLA: 05:59:xx` countdown on verified cyber breaches (while exempting benign false positives).
- **1-Click Regulatory Report Export (`.MD` & `.JSON`):** Generates structured **CERT-In Section 70B** incident reports containing *Incident Category, Affected Sovereign Data Center, Discovery & Containment Timestamps (IST), MITRE ATT&CK ID, Extracted IOCs, DPDP Act 2023 / RBI CSF Impact Summary, and Executed SOAR Playbooks*.
- **Data Localization Lock (India Sovereign):** Policy switch in `Admin Policy` that flags, truncates, and auto-intercepts simulated cross-border exfiltration arcs leaving Indian hubs.
- **Strict Indian Standard Time (`IST`):** Unified `Asia/Kolkata` (`HH:mm:ss IST`) formatting across live SIEM logs, Packet Dissector frames, Copilot chat, forensic timeline, and exported reports.

### 4. Deep Packet Dissector, MITRE ATT&CK Matrix & AI SOC Copilot
- **Wireshark-Inspired Deep Packet Dissector (`P`):** Inspects any live SIEM event with L3/L4/L7 protocol header trees, source ASN/geolocation, raw hexadecimal + ASCII payload dumps, and highlighted malicious byte signatures.
- **Interactive MITRE ATT&CK Coverage Matrix (`M`):** Maps 8 Enterprise Tactics and 14 Techniques (`T1498`, `T1110`, `T1486`, `T1021`, `T1041`, `T1566`, `T1071`, `T1059`, etc.) with live Crimson active / Emerald mitigated states and 1-click simulation triggers.
- **AI SOC Copilot (`Gemini 2.5 Flash` + Deterministic Offline Fallback):**
  - Powered server-side via `/api/copilot/analyze` and `/api/copilot/chat` (compatible out-of-the-box with **Vercel Serverless Functions**, **Express**, and **Vite Preview**).
  - Delivers executive briefings, AI reasoning traces, 1-click copyable IOC cards, contextual chat, and **1-Click SOAR Playbooks** (`Geo-Block Source ASN`, `Isolate Host`, `Deploy Zero-Trust Shield`, `Revoke IAM Tokens`, `Dismiss False Positive`)—falling back seamlessly to SentinelCore's deterministic local SOC intelligence engine with **zero `404`/`500` errors** when `GEMINI_API_KEY` is not configured.
- **Command Palette (`⌘K` / `Ctrl+K`) & SecOps Admin Policy (`S`):** Linear-style quick command launcher, **Autonomous AI Mitigation** (~4.5s auto-shielding), **Demo Autopilot Mode** (12s continuous showcase loop), **Zero-Trust / Full Lockdown** posture controls, and a synthesized **Web Audio API** cyber soundscape (muted by default).

### 5. Real-World Production Utility Engine (`LIVE INTEL` vs `SIMULATION LAB` — Zero API Key Required)
A dedicated top-bar mode toggle separates **genuine live cybersecurity tooling (`LIVE INTEL` / `LIVE DATA`)** from **interactive critical infrastructure drills (`SIMULATION LAB` / `SIMULATED DRILL`)**:
- **Live Domain Security Posture Auditor (`/api/domain-audit`):** SSRF-hardened serverless scanner (blocking private RFC1918, loopback, link-local, and cloud IMDS ranges + DNS-rebinding checks) that inspects any public domain's real **TLS/SSL certificate** (`TLSv1.3`/`TLSv1.2`, issuer, SANs, days until expiry), **6 OWASP HTTP Security Headers** (`HSTS`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), and **Cloudflare DoH `SPF`/`DMARC` anti-spoofing records**, computing a deterministic **`A+` to `F` (`0–100`) Security Grade**, flying the 3D Satellite Globe to the server's physical location, and generating copyable Nginx/Vercel/Next.js hardening fixes + `.MD`/`.JSON` posture reports.
- **100% Client-Side Drag-and-Drop SIEM Log Analyzer:** Parses real `.log`, `.txt`, and `.json` Nginx/Apache Combined & JSON access logs strictly in browser memory (zero raw log upload), computing `2xx/3xx/4xx/5xx` distributions, detecting **`SQLi`**, **`XSS`**, **`Path Traversal`**, **`Secret/Admin Probing (/.env, /.git, /wp-login)`**, and **`High-Rate 401/403 Brute-Force`**, geolocating the Top 5 suspicious public IPs onto the 3D Globe as attacker arcs, and sending only anonymized aggregate counts to the AI SOC Copilot for production Cloudflare WAF / Nginx / `fail2ban` rules.
- **Live Public Threat Intelligence Feeds (`/api/threat-feeds`):** 15-minute cached serverless aggregator pulling actively exploited **CISA KEV** CVEs and **abuse.ch Feodo Tracker** active botnet C2 IPs directly onto the 3D Satellite Globe with live warning beacons (plus optional `ABUSEIPDB_API_KEY` enrichment).
- **Persistent Personal Asset Watchlist (`localStorage`):** Pin up to 6 production domains inside the Left Tactical Rail (`Monitored Assets`) to track live reachability (`UP`/`DOWN`), HTTP status, measured latency (`ms`), and last-scanned Security Grade across sessions.

---

## Project Architecture

```text
sentinelcore-3d/
├── api/                              # Vercel Serverless Functions (production parity with server.ts)
│   ├── copilot/
│   │   ├── analyze.ts                # POST /api/copilot/analyze — Gemini 2.5 Flash + offline fallback
│   │   └── chat.ts                   # POST /api/copilot/chat    — Contextual analyst Q&A
│   ├── domain-audit.ts               # GET  /api/domain-audit    — SSRF-safe TLS, OWASP headers & SPF/DMARC auditor
│   ├── health.ts                     # GET  /api/health          — Service & engine health check
│   └── threat-feeds.ts               # GET  /api/threat-feeds    — Cached CISA KEV + abuse.ch Feodo C2 aggregator
├── public/
│   └── og-preview.jpg                # 1200x630 Open Graph / LinkedIn / X social preview card
├── src/
│   ├── components/
│   │   ├── hud/                      # Optical-glass spatial HUD overlays
│   │   │   ├── BootPreloader.tsx
│   │   │   ├── BottomCommandDock.tsx
│   │   │   ├── ForensicTimelineBar.tsx
│   │   │   ├── HoverTooltip.tsx
│   │   │   ├── KillChainStepper.tsx
│   │   │   ├── LeftTacticalRail.tsx
│   │   │   ├── RightCopilotRail.tsx
│   │   │   ├── TacticalFooter.tsx
│   │   │   ├── ToastStack.tsx
│   │   │   ├── TopTelemetryBar.tsx
│   │   │   └── ViewportTelemetryFrame.tsx
│   │   └── modals/                   # Slide-over drawers & interactive inspectors
│   │       ├── AdminPolicyDrawer.tsx
│   │       ├── CommandPaletteModal.tsx
│   │       ├── LiveSecurityWorkspaceDrawer.tsx
│   │       ├── MitreMatrixDrawer.tsx
│   │       └── PacketInspectorModal.tsx
│   ├── data/                         # Geospatial hubs, 3D topology nodes & MITRE ATT&CK definitions
│   │   ├── geoData.ts
│   │   ├── mitre.ts
│   │   └── topology.ts
│   ├── engine/                       # Deterministic SOC state machine, packet dissector & WebGL canvas
│   │   ├── three/
│   │   │   ├── cameraRig.ts          # Spherical shortest-arc damped camera controller
│   │   │   ├── earthTexture.ts       # Offline 4096x2048 countries-50m.json procedural canvas + rings
│   │   │   ├── globeBuilder.ts       # 3D Earth, 1:50m sovereign vector boundary, hubs & Bézier arcs
│   │   │   ├── labelSprite.ts        # High-DPI 3D callout & telemetry sprites
│   │   │   ├── nodeBuilders.ts       # Internal 3D enterprise topology meshes & shield domes
│   │   │   └── shaders.ts            # Custom GLSL Fresnel atmosphere, solar terminator & shield shaders
│   │   ├── RealWorldGlobe.tsx        # MapLibre GL 3D Satellite Globe + @deck.gl 3D ArcLayer
│   │   ├── SpatialCanvas.tsx         # Single-context WebGL switcher (View A Globe <-> View B Three.js)
│   │   ├── packetDissector.ts
│   │   ├── socEngine.ts
│   │   └── socEngine.test.ts         # Node native unit, OSINT & serverless API test suite
│   ├── server/
│   │   ├── copilotService.ts         # Shared server-side Gemini AI + deterministic fallback service
│   │   └── securityToolsService.ts   # SSRF guard, live TLS/header/DoH domain auditor & CISA/Feodo CTI cache
│   ├── services/
│   │   ├── logAnalyzer.ts            # 100% client-side Nginx/Apache/JSON SIEM log parser & Watchlist storage
│   │   └── realGeoIntel.ts           # Live Visitor GeoIP, Cloudflare DoH OSINT, Subsea & Solar GeoJSON
│   ├── store/
│   │   └── useSocStore.ts            # Centralized Zustand spatial UI, telemetry & SOAR store
│   ├── types/
│   │   └── soc.ts                    # Strict TypeScript domain models
│   ├── utils/
│   │   ├── audioEngine.ts            # Synthesized Web Audio API tactical soundscape
│   │   └── timeUtils.ts              # Shared Asia/Kolkata IST & CERT-In 6h SLA formatters
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example                      # Documented server-side environment variables
├── index.html                        # Inline SVG favicon, SEO & Open Graph / X Card metadata
├── package.json
├── server.ts                         # Local Express + Vite middleware dev/production server
├── tsconfig.json
├── vercel.json                       # Vercel Vite + Serverless routing configuration
└── vite.config.ts                    # Code-splitting & Vite dev/preview API middleware
```

---

## Getting Started Locally

### Prerequisites
- **Node.js** `>= 20.x` and **npm** `>= 10.x`

### 1. Clone & Install
```bash
git clone https://github.com/pankajgit303/SentinelCore.git
cd SentinelCore
npm install
```

### 2. Configure Environment Variables *(Optional)*
```bash
cp .env.example .env
```
Edit `.env` if you want live **Google Gemini (`gemini-2.5-flash`)** responses in the AI SOC Copilot:
```env
GEMINI_API_KEY="your_google_gemini_api_key"
PORT=3000
```
> **Zero-Key Offline Mode:** Leaving `GEMINI_API_KEY` blank automatically activates SentinelCore's deterministic local SOC intelligence engine with 100% feature parity and zero console or network errors.

### 3. Run Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## Testing, Typechecking & Production Build

| Command | Description |
| :--- | :--- |
| `npm test` | Runs the automated unit & serverless API test suite (`tsx --test src/engine/socEngine.test.ts`) |
| `npm run typecheck` | Runs strict TypeScript validation (`tsc --noEmit`) across client, server, and `/api/*` |
| `npm run build` | Builds the optimized Vite client bundle (`dist/`) and standalone Node server (`server.js`) |
| `npm run preview` | Serves the production `dist/` build locally with `/api/copilot/*` middleware parity |
| `npm start` | Starts the bundled Express production server (`node server.js`) |

### Deploying to Vercel
This repository is pre-configured for **1-click Vercel deployment** via [`vercel.json`](./vercel.json) and [`/api/*`](./api):
1. Import `pankajgit303/SentinelCore` into Vercel (Framework Preset: **Vite**).
2. *(Optional)* Add `GEMINI_API_KEY` under **Project Settings → Environment Variables**.
3. Deploy — static WebGL assets are served from Vercel's global CDN while `/api/copilot/analyze`, `/api/copilot/chat`, and `/api/health` execute as Node Serverless Functions.

---

## Tactical Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘ + K` / `Ctrl + K` | Open / close the **Command Palette** |
| `G` | Toggle 3D view (**Sovereign Global Map** ↔ **Internal Enterprise Topology**) |
| `P` | Open **Deep Packet Dissector** on the latest high-severity SIEM frame |
| `M` | Toggle **MITRE ATT&CK Coverage Matrix** drawer |
| `S` | Toggle **SecOps Admin Policy & Data Localization Lock** drawer |
| `C` | Toggle **Cinematic Mode** (unobstructed 3D spatial canvas) |
| `R` | Restore nominal **India Sovereign Baseline** |
| `Esc` | Close active modal, drawer, or mobile tactical rail |

---

## Author

Designed & Developed by **[Pankaj Singha](https://pankajportfolioo.vercel.app/)**

- Portfolio: [https://pankajportfolioo.vercel.app/](https://pankajportfolioo.vercel.app/)
- GitHub: [@pankajgit303](https://github.com/pankajgit303)
