import { GEO_HUB_MAP } from '../data/geoData';
import { ATTACK_SCENARIOS } from '../data/topology';
import type { PayloadSignature, ScenarioId, SiemEvent } from '../types/soc';

export type ByteRegion = 'eth' | 'ip' | 'transport' | 'payload' | 'malicious' | 'benign';

export interface DissectedField {
  key: string;
  value: string;
  flag?: 'malicious' | 'warn' | 'ok';
}

export interface DissectedLayer {
  id: 'frame' | 'eth' | 'ip' | 'transport' | 'app';
  name: string;
  summary: string;
  range: [number, number];
  fields: DissectedField[];
}

export interface PacketHighlight {
  start: number;
  end: number;
  label: string;
  tone: 'malicious' | 'benign';
}

export interface PacketDissection {
  frameNumber: number;
  capturedAt: string;
  protocol: 'TCP' | 'UDP';
  appProtocol: string;
  srcIp: string;
  dstIp: string;
  srcPort: number;
  dstPort: number;
  srcGeo: string;
  dstGeo: string;
  asn: string;
  bytes: number[];
  regions: ByteRegion[];
  layers: DissectedLayer[];
  highlights: PacketHighlight[];
  verdict: 'MALICIOUS' | 'SUSPICIOUS' | 'BENIGN';
  signatureName: string;
  ruleText: string;
  confidence: number;
  mitreId: string;
}

interface PayloadTemplate {
  appProtocol: string;
  text: string;
  markers: Array<{ needle: string; label: string; tone?: 'malicious' | 'benign' }>;
  signatureName: string;
  sid: number;
  appFields: DissectedField[];
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function ipToBytes(ip: string): number[] {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return [10, 0, 0, 1];
  return parts.map((p) => Math.max(0, Math.min(255, p)));
}

function u16(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function ipv4Checksum(header: number[]): number {
  let sum = 0;
  for (let i = 0; i < header.length; i += 2) {
    sum += (header[i] << 8) + (header[i + 1] ?? 0);
  }
  while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
  return ~sum & 0xffff;
}

function hex(n: number, width: number): string {
  return `0x${n.toString(16).padStart(width, '0')}`;
}

const PAYLOADS: Record<PayloadSignature, PayloadTemplate> = {
  'syn-flood': {
    appProtocol: 'Memcached (UDP reflection)',
    text: '\x00\x01\x00\x00\x00\x01\x00\x00gets a b c d e f g h i j k l m n o p q r s t u v w x y z\r\n',
    markers: [{ needle: 'gets a b c d e f g h i j k l m n o p q r s t u v w x y z', label: 'Memcached amplification probe (51,000× reflection factor)' }],
    signatureName: 'ET DOS Possible Memcached DDoS Amplification Query',
    sid: 2025401,
    appFields: [
      { key: 'Request ID', value: '0x0001' },
      { key: 'Command', value: 'gets (multi-key)', flag: 'malicious' },
      { key: 'Amplification', value: '≈51,000× response/request', flag: 'malicious' },
    ],
  },
  'credential-spray': {
    appProtocol: 'HTTP/1.1 over TLS (decrypted)',
    text:
      'POST /oauth2/v1/token HTTP/1.1\r\nHost: idp.sentinelcore.io\r\nUser-Agent: Mozilla/5.0 HeadlessChrome/121.0 python-requests/2.31\r\nContent-Type: application/x-www-form-urlencoded\r\nX-Forwarded-For: 194.26.135.212\r\n\r\ngrant_type=password&username=svc-deploy-admin%40corp.io&password=Winter2026%21&client_id=0oa4k8sentinel',
    markers: [
      { needle: 'HeadlessChrome/121.0 python-requests/2.31', label: 'Automation tooling fingerprint' },
      { needle: 'grant_type=password&username=svc-deploy-admin%40corp.io&password=Winter2026%21', label: 'Credential spray pattern (ROPC grant · 14,820 req / 45 s)' },
    ],
    signatureName: 'SENTINEL IAM Credential Stuffing — ROPC Password Grant Velocity',
    sid: 9100110,
    appFields: [
      { key: 'Method', value: 'POST /oauth2/v1/token' },
      { key: 'Grant Type', value: 'password (ROPC)', flag: 'warn' },
      { key: 'Username', value: 'svc-deploy-admin@corp.io', flag: 'malicious' },
      { key: 'Velocity', value: '329 req/s from 1,204 proxy exits', flag: 'malicious' },
    ],
  },
  'smb-psexec': {
    appProtocol: 'SMB2 / DCERPC (svcctl)',
    text:
      '\x00\x00\x00\x9c\xfeSMB@\x00\x00\x00\x00\x00\x00\x00\x05\x00\x01\x00\\\\10.20.4.100\\ADMIN$\\PSEXESVC.exe\x00CreateServiceW PSEXESVC cmd.exe /c vssadmin delete shadows /all /quiet & wbadmin delete catalog -quiet',
    markers: [
      { needle: '\\\\10.20.4.100\\ADMIN$\\PSEXESVC.exe', label: 'PsExec admin-share drop (T1021.002)' },
      { needle: 'vssadmin delete shadows /all /quiet', label: 'Shadow-copy deletion (T1490)' },
    ],
    signatureName: 'ET POLICY PsExec Service Created via SMB2 + VSS Deletion',
    sid: 2024713,
    appFields: [
      { key: 'SMB Dialect', value: '3.1.1 (compression enabled)', flag: 'warn' },
      { key: 'Tree Connect', value: '\\\\10.20.4.100\\ADMIN$', flag: 'malicious' },
      { key: 'RPC Operation', value: 'svcctl.CreateServiceW', flag: 'malicious' },
      { key: 'Command Line', value: 'vssadmin delete shadows /all /quiet', flag: 'malicious' },
    ],
  },
  'c2-exfil': {
    appProtocol: 'TLS 1.2 (non-standard port)',
    text:
      '\x16\x03\x01\x02\x00\x01\x00\x01\xfc\x03\x03\x8e\x1a\x7f\x44 ClientHello \x00\x00\x00\x1b\x00\x19\x00\x00\x16cdn-telemetry-sync.net\x00\x17\x03\x03\x40\x00 7z\xbc\xaf\x27\x1c\x00\x04 pii_customers_part-0007.parquet.7z \xa9\x3d\xf1\x88\xe2\x5b\x10\x9c',
    markers: [
      { needle: 'cdn-telemetry-sync.net', label: 'SNI matches known C2 sinkhole domain' },
      { needle: '7z\xbc\xaf\x27\x1c\x00\x04 pii_customers_part-0007.parquet.7z', label: '7-Zip archive magic + PII shard inside TLS stream' },
    ],
    signatureName: 'SENTINEL EXFIL High-Entropy Asymmetric TLS Egress (JA3 Cobalt Strike)',
    sid: 9100402,
    appFields: [
      { key: 'SNI', value: 'cdn-telemetry-sync.net', flag: 'malicious' },
      { key: 'JA3', value: 'e7d705a3286e19ea42f587b344ee6865', flag: 'malicious' },
      { key: 'Byte Ratio', value: 'Egress 41.7 : 1 Ingress', flag: 'malicious' },
      { key: 'Shannon Entropy', value: '7.96 bits/byte', flag: 'warn' },
    ],
  },
  'phishing-macro': {
    appProtocol: 'SMTP (ESMTP Submission)',
    text:
      'MAIL FROM:<billing@inv0ice-portal.ae>\r\nRCPT TO:<ap-team@corp.io>\r\nSubject: URGENT: Overdue Invoice #44817\r\nContent-Type: application/vnd.ms-word.document.macroEnabled.12; name="invoice.docm"\r\n\r\n<oleObject Target="ms-msdt:/id PCWDiagnostic /skip force /param IT_BrowseForFile=$(Invoke-Expression($(Invoke-Expression(\'[System.Text.Encoding]\'))))"/>',
    markers: [
      { needle: 'billing@inv0ice-portal.ae', label: 'Typosquatted sender domain (DMARC fail)' },
      { needle: 'ms-msdt:/id PCWDiagnostic /skip force /param IT_BrowseForFile=$(Invoke-Expression', label: 'Follina MSDT exploitation string (CVE-2022-30190)' },
    ],
    signatureName: 'ET EXPLOIT Possible Follina ms-msdt Protocol Handler in Office Document',
    sid: 2036726,
    appFields: [
      { key: 'Envelope From', value: 'billing@inv0ice-portal.ae', flag: 'malicious' },
      { key: 'Attachment', value: 'invoice.docm (macroEnabled.12)', flag: 'malicious' },
      { key: 'SPF / DKIM / DMARC', value: 'softfail / none / fail', flag: 'warn' },
      { key: 'Recipients', value: '14 finance mailboxes' },
    ],
  },
  'powershell-c2': {
    appProtocol: 'HTTP/1.1 (web shell → PowerShell)',
    text:
      "POST /human.aspx HTTP/1.1\r\nHost: transfer.sentinelcore.io\r\nX-siLock-Comment: x' UNION SELECT NULL,username,password_hash FROM users--\r\nX-siLock-Step1: -2\r\n\r\ncmd=powershell.exe -nop -w hidden -EncodedCommand SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQAIABOAGUAdAAuAFcAZQBiAEMAbABpAGUAbgB0ACkA",
    markers: [
      { needle: "x' UNION SELECT NULL,username,password_hash FROM users--", label: 'SQL injection (UNION-based) — CVE-2023-34362' },
      { needle: 'powershell.exe -nop -w hidden -EncodedCommand SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQAIABOAGUAdAAuAFcAZQBiAEMAbABpAGUAbgB0ACkA', label: 'Encoded PowerShell stager (IEX New-Object Net.WebClient)' },
    ],
    signatureName: 'ET WEB_SPECIFIC MOVEit SQLi + Encoded PowerShell Stager',
    sid: 2046195,
    appFields: [
      { key: 'URI', value: 'POST /human.aspx', flag: 'warn' },
      { key: 'Injected Header', value: "X-siLock-Comment: ' UNION SELECT …", flag: 'malicious' },
      { key: 'Decoded Command', value: 'IEX (New-Object Net.WebClient)…', flag: 'malicious' },
      { key: 'Beacon Interval', value: '30 s ± 20% jitter', flag: 'warn' },
    ],
  },
  'benign-cdn': {
    appProtocol: 'HTTP/2 over TLS 1.3 (decrypted)',
    text:
      'GET /assets/launch/hero-4k.webp HTTP/2\r\n:authority: www.sentinelcore.io\r\nuser-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) Safari/605.1.15\r\nvia: 1.1 cdn-edge-nyc3\r\nx-change-ticket: CHG-4812\r\nx-mtls-client-verify: SUCCESS\r\n',
    markers: [
      { needle: 'x-change-ticket: CHG-4812', label: 'Correlated with approved change ticket', tone: 'benign' },
      { needle: 'x-mtls-client-verify: SUCCESS', label: 'Valid mTLS client certificate', tone: 'benign' },
    ],
    signatureName: 'SENTINEL BASELINE Scheduled Launch Burst (allow-listed)',
    sid: 9100001,
    appFields: [
      { key: 'Method', value: 'GET /assets/launch/hero-4k.webp' },
      { key: 'mTLS', value: 'Client certificate verified', flag: 'ok' },
      { key: 'Change Ticket', value: 'CHG-4812 (Global Launch)', flag: 'ok' },
    ],
  },
};

const AMBIENT_TEMPLATE: PayloadTemplate = {
  appProtocol: 'TLS 1.3 ClientHello',
  text: '\x16\x03\x01\x00\xc8\x01\x00\x00\xc4\x03\x03 ClientHello \x00\x00\x00\x18\x00\x16\x00\x00\x13api.sentinelcore.io\x00\x2b\x00\x03\x02\x03\x04\x00\x10\x00\x05\x00\x03\x02h2',
  markers: [{ needle: 'api.sentinelcore.io', label: 'SNI matches enterprise allow-list', tone: 'benign' }],
  signatureName: 'SENTINEL BASELINE Verified TLS 1.3 Session',
  sid: 9100000,
  appFields: [
    { key: 'SNI', value: 'api.sentinelcore.io', flag: 'ok' },
    { key: 'ALPN', value: 'h2' },
    { key: 'Supported Versions', value: 'TLS 1.3', flag: 'ok' },
  ],
};

export function resolveEventSignature(event: SiemEvent): { scenarioId: ScenarioId | null; signature: PayloadSignature | null } {
  if (event.scenarioId) {
    return { scenarioId: event.scenarioId, signature: ATTACK_SCENARIOS[event.scenarioId].payloadSignature };
  }
  const match = Object.values(ATTACK_SCENARIOS).find(
    (s) => s.siemTemplates.some((t) => t.message === event.message) || s.mitreId.startsWith(event.mitreId),
  );
  return match ? { scenarioId: match.id, signature: match.payloadSignature } : { scenarioId: null, signature: null };
}

/**
 * Builds a byte-accurate synthetic frame (Ethernet II → IPv4 → TCP/UDP → L7 payload)
 * with valid IPv4 header checksum and highlighted malicious signature byte ranges.
 */
export function dissectEvent(event: SiemEvent, frameNumber = 1): PacketDissection {
  const { scenarioId, signature } = resolveEventSignature(event);
  const scenario = scenarioId ? ATTACK_SCENARIOS[scenarioId] : null;
  const template = signature ? PAYLOADS[signature] : AMBIENT_TEMPLATE;
  const seed = hashString(event.id + event.sourceIp);

  const protocol: 'TCP' | 'UDP' = scenario?.protocol ?? 'TCP';
  const targetHub = GEO_HUB_MAP[event.targetHubId];
  const dstIp = targetHub?.ip ?? '10.0.0.1';
  const dstPort = scenario?.targetPort ?? 443;
  const srcPort = protocol === 'UDP' && signature === 'syn-flood' ? 11211 : 49152 + (seed % 16000);

  const payload = Array.from(template.text, (ch) => ch.charCodeAt(0) & 0xff);

  // Ethernet II
  const eth = [0x00, 0x1c, 0x73, 0x5e, 0x9a, 0x01, 0x02, 0x42, 0xac, (seed >> 8) & 0xff, (seed >> 16) & 0xff, seed & 0xff, 0x08, 0x00];

  // Transport
  const transport =
    protocol === 'TCP'
      ? [
          ...u16(srcPort),
          ...u16(dstPort),
          ...u32(seed),
          ...u32((seed * 7) >>> 0),
          0x50,
          0x18, // PSH, ACK
          ...u16(64240),
          ...u16((seed >> 4) & 0xffff),
          0x00,
          0x00,
        ]
      : [...u16(srcPort), ...u16(dstPort), ...u16(8 + payload.length), ...u16((seed >> 3) & 0xffff)];

  // IPv4 with valid checksum
  const totalLength = 20 + transport.length + payload.length;
  const ttl = 38 + (seed % 80);
  const ipHeader = [
    0x45,
    0x00,
    ...u16(totalLength),
    ...u16((seed >> 12) & 0xffff),
    0x40,
    0x00,
    ttl,
    protocol === 'TCP' ? 6 : 17,
    0x00,
    0x00,
    ...ipToBytes(event.sourceIp),
    ...ipToBytes(dstIp),
  ];
  const checksum = ipv4Checksum(ipHeader);
  ipHeader[10] = (checksum >> 8) & 0xff;
  ipHeader[11] = checksum & 0xff;

  const bytes = [...eth, ...ipHeader, ...transport, ...payload];
  const ethEnd = eth.length;
  const ipEnd = ethEnd + ipHeader.length;
  const trEnd = ipEnd + transport.length;

  const regions: ByteRegion[] = bytes.map((_, i) =>
    i < ethEnd ? 'eth' : i < ipEnd ? 'ip' : i < trEnd ? 'transport' : 'payload',
  );

  const highlights: PacketHighlight[] = [];
  template.markers.forEach((m) => {
    const idx = template.text.indexOf(m.needle);
    if (idx < 0) return;
    const start = trEnd + idx;
    const end = start + m.needle.length;
    const tone = m.tone ?? 'malicious';
    for (let i = start; i < end; i++) regions[i] = tone;
    highlights.push({ start, end, label: m.label, tone });
  });

  const isBenign = !scenario || scenario.isFalsePositive;
  const verdict: PacketDissection['verdict'] = !scenario
    ? 'BENIGN'
    : scenario.isFalsePositive
      ? 'SUSPICIOUS'
      : 'MALICIOUS';

  const srcHub = GEO_HUB_MAP[event.sourceHubId];
  const srcGeo = `${event.sourceCity}, ${event.sourceCountryCode}${srcHub ? ` · ${srcHub.lat.toFixed(2)}°, ${srcHub.lon.toFixed(2)}°` : ''}`;
  const dstGeo = targetHub ? `${targetHub.name} · ${targetHub.lat.toFixed(2)}°, ${targetHub.lon.toFixed(2)}°` : event.targetHubName;

  const tcpFields: DissectedField[] =
    protocol === 'TCP'
      ? [
          { key: 'Source Port', value: String(srcPort) },
          { key: 'Destination Port', value: String(dstPort), flag: isBenign ? undefined : 'warn' },
          { key: 'Sequence Number', value: String(seed) },
          { key: 'Acknowledgment', value: String((seed * 7) >>> 0) },
          { key: 'Header Length', value: '20 bytes (5)' },
          { key: 'Flags', value: '0x018 (PSH, ACK)' },
          { key: 'Window', value: '64240' },
        ]
      : [
          { key: 'Source Port', value: `${srcPort}${srcPort === 11211 ? ' (memcache)' : ''}`, flag: srcPort === 11211 ? 'malicious' : undefined },
          { key: 'Destination Port', value: String(dstPort) },
          { key: 'Length', value: String(8 + payload.length) },
        ];

  const layers: DissectedLayer[] = [
    {
      id: 'frame',
      name: `Frame ${frameNumber}`,
      summary: `${bytes.length} bytes on wire (${bytes.length * 8} bits)`,
      range: [0, bytes.length],
      fields: [
        { key: 'Arrival Time', value: `${event.timestamp} UTC` },
        { key: 'Capture Interface', value: `${targetHub?.shortName ?? 'edge'}-tap0 (mirror)` },
        { key: 'Protocols in Frame', value: `eth:ethertype:ip:${protocol.toLowerCase()}:${template.appProtocol.split(' ')[0].toLowerCase()}` },
      ],
    },
    {
      id: 'eth',
      name: 'Ethernet II',
      summary: 'Src: 02:42:ac:… → Dst: 00:1c:73:5e:9a:01 (Arista_5e:9a:01)',
      range: [0, ethEnd],
      fields: [
        { key: 'Destination', value: '00:1c:73:5e:9a:01' },
        { key: 'Source', value: `02:42:ac:${eth[9].toString(16).padStart(2, '0')}:${eth[10].toString(16).padStart(2, '0')}:${eth[11].toString(16).padStart(2, '0')}` },
        { key: 'Type', value: 'IPv4 (0x0800)' },
      ],
    },
    {
      id: 'ip',
      name: 'Internet Protocol Version 4',
      summary: `Src: ${event.sourceIp} → Dst: ${dstIp}`,
      range: [ethEnd, ipEnd],
      fields: [
        { key: 'Version / IHL', value: '4 / 20 bytes' },
        { key: 'Total Length', value: String(totalLength) },
        { key: 'Flags', value: '0x40 (Don’t Fragment)' },
        { key: 'Time to Live', value: String(ttl), flag: ttl < 50 && !isBenign ? 'warn' : undefined },
        { key: 'Protocol', value: protocol === 'TCP' ? 'TCP (6)' : 'UDP (17)' },
        { key: 'Header Checksum', value: `${hex(checksum, 4)} [verified]`, flag: 'ok' },
        { key: 'Source Address', value: `${event.sourceIp} (${event.sourceAsn})`, flag: isBenign ? undefined : 'malicious' },
        { key: 'Destination Address', value: dstIp },
        { key: 'GeoIP Source', value: srcGeo },
        { key: 'GeoIP Destination', value: dstGeo },
      ],
    },
    {
      id: 'transport',
      name: protocol === 'TCP' ? 'Transmission Control Protocol' : 'User Datagram Protocol',
      summary: `Src Port: ${srcPort} → Dst Port: ${dstPort}`,
      range: [ipEnd, trEnd],
      fields: tcpFields,
    },
    {
      id: 'app',
      name: template.appProtocol,
      summary: `${payload.length} bytes payload · ${highlights.length} signature match${highlights.length === 1 ? '' : 'es'}`,
      range: [trEnd, bytes.length],
      fields: template.appFields,
    },
  ];

  const mitreId = scenario ? scenario.mitreId : event.mitreId;
  const ruleText = `alert ${protocol.toLowerCase()} $EXTERNAL_NET any -> $HOME_NET ${dstPort} (msg:"${template.signatureName}"; flow:established,to_server; content:"${(template.markers[0]?.needle ?? '').replace(/[^\x20-\x7e]/g, '.').slice(0, 42)}"; classtype:${isBenign ? 'not-suspicious' : 'trojan-activity'}; sid:${template.sid}; rev:3; metadata:mitre ${mitreId};)`;

  return {
    frameNumber,
    capturedAt: event.timestamp,
    protocol,
    appProtocol: template.appProtocol,
    srcIp: event.sourceIp,
    dstIp,
    srcPort,
    dstPort,
    srcGeo,
    dstGeo,
    asn: event.sourceAsn,
    bytes,
    regions,
    layers,
    highlights,
    verdict,
    signatureName: template.signatureName,
    ruleText,
    confidence: verdict === 'MALICIOUS' ? 97 : verdict === 'SUSPICIOUS' ? 62 : 99,
    mitreId,
  };
}

export function byteToPrintable(b: number): string {
  return b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '·';
}
