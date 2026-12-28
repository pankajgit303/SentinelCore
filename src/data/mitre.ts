import type { ScenarioId } from '../types/soc';

export interface MitreTechnique {
  id: string;
  name: string;
  scenarioId: ScenarioId;
  description: string;
  detection: string;
}

export interface MitreTactic {
  id: string;
  name: string;
  techniques: MitreTechnique[];
}

/**
 * Curated MITRE ATT&CK® Enterprise coverage matrix. Every technique maps to a
 * live SentinelCore simulation so analysts can launch or inspect it in one click.
 */
export const MITRE_MATRIX: MitreTactic[] = [
  {
    id: 'TA0001',
    name: 'Initial Access',
    techniques: [
      {
        id: 'T1566',
        name: 'Phishing',
        scenarioId: 'phishing',
        description: 'Adversaries send spearphishing messages with malicious attachments or links to gain execution on victim endpoints.',
        detection: 'SEG detonation sandbox, DMARC/SPF anomalies, Office child-process telemetry.',
      },
      {
        id: 'T1190',
        name: 'Exploit Public-Facing Application',
        scenarioId: 'script-exec',
        description: 'Exploitation of internet-facing software (e.g., file-transfer services) to obtain an initial foothold.',
        detection: 'WAF virtual patching, anomalous web-shell writes, EDR on ingress hosts.',
      },
    ],
  },
  {
    id: 'TA0002',
    name: 'Execution',
    techniques: [
      {
        id: 'T1059',
        name: 'Command & Scripting Interpreter',
        scenarioId: 'script-exec',
        description: 'Abuse of PowerShell, cmd, or Unix shells to execute obfuscated commands and stagers.',
        detection: 'AMSI + Script Block Logging (4104), encoded-command heuristics, eBPF exec tracing.',
      },
      {
        id: 'T1204',
        name: 'User Execution',
        scenarioId: 'phishing',
        description: 'A user opens a weaponized document that triggers the exploitation chain.',
        detection: 'Parent/child process lineage (WINWORD → msdt / rundll32), ASR rules.',
      },
    ],
  },
  {
    id: 'TA0006',
    name: 'Credential Access',
    techniques: [
      {
        id: 'T1110',
        name: 'Brute Force',
        scenarioId: 'credential-stuffing',
        description: 'Credential stuffing and password spraying against identity providers and LDAPS endpoints.',
        detection: 'Velocity analytics on failed auth, impossible travel, headless-browser fingerprinting.',
      },
      {
        id: 'T1078',
        name: 'Valid Accounts',
        scenarioId: 'credential-stuffing',
        description: 'Use of compromised privileged service-account credentials to blend in with normal activity.',
        detection: 'UEBA baselines for service principals, Kerberos TGT anomaly scoring.',
      },
    ],
  },
  {
    id: 'TA0008',
    name: 'Lateral Movement',
    techniques: [
      {
        id: 'T1021',
        name: 'Remote Services',
        scenarioId: 'ransomware',
        description: 'Adversaries pivot via SMB/WinRM/RDP using harvested credentials (PsExec-style).',
        detection: 'East-west NDR on TCP/445, service-creation events (7045), admin-share writes.',
      },
      {
        id: 'T1570',
        name: 'Lateral Tool Transfer',
        scenarioId: 'ransomware',
        description: 'Copying encryptor payloads between hosts inside the environment.',
        detection: 'File-hash propagation graph, SMB write entropy analysis.',
      },
    ],
  },
  {
    id: 'TA0010',
    name: 'Exfiltration',
    techniques: [
      {
        id: 'T1041',
        name: 'Exfiltration Over C2 Channel',
        scenarioId: 'data-exfiltration',
        description: 'Stealing data over the existing command-and-control channel on non-standard ports.',
        detection: 'Egress DLP, JA3/JA4 fingerprinting, byte-ratio asymmetry on TLS flows.',
      },
      {
        id: 'T1567',
        name: 'Exfiltration Over Web Service',
        scenarioId: 'data-exfiltration',
        description: 'Uploading compressed archives to cloud storage or paste services to evade controls.',
        detection: 'CASB tenant restrictions, anomalous upload volume per workload identity.',
      },
    ],
  },
  {
    id: 'TA0040',
    name: 'Impact',
    techniques: [
      {
        id: 'T1498',
        name: 'Network Denial of Service',
        scenarioId: 'ddos',
        description: 'Volumetric SYN/UDP reflection floods exhausting bandwidth and TCP state tables.',
        detection: 'NetFlow baselines, BGP flowspec triggers, SYN-cookie saturation telemetry.',
      },
      {
        id: 'T1486',
        name: 'Data Encrypted for Impact',
        scenarioId: 'ransomware',
        description: 'Mass encryption of files and databases to extort the victim organization.',
        detection: 'High-entropy write bursts, canary files, VSS deletion (vssadmin) telemetry.',
      },
      {
        id: 'T1490',
        name: 'Inhibit System Recovery',
        scenarioId: 'ransomware',
        description: 'Deleting shadow copies and backups to prevent restoration.',
        detection: 'vssadmin / wbadmin command-line monitoring, immutable snapshot alerts.',
      },
    ],
  },
];

export const MITRE_TECHNIQUE_INDEX: Record<string, MitreTechnique & { tactic: string }> = Object.fromEntries(
  MITRE_MATRIX.flatMap((t) => t.techniques.map((tech) => [tech.id, { ...tech, tactic: t.name }])),
);

export const MITRE_TOTAL_TECHNIQUES = Object.keys(MITRE_TECHNIQUE_INDEX).length;
