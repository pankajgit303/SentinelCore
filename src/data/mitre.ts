import type { IndianComplianceFramework, ScenarioId } from '../types/soc';

export interface MitreTechnique {
  id: string;
  name: string;
  scenarioId: ScenarioId;
  description: string;
  detection: string;
  complianceTags: IndianComplianceFramework[];
}

export interface MitreTactic {
  id: string;
  name: string;
  techniques: MitreTechnique[];
}

/**
 * Curated MITRE ATT&CK® Enterprise coverage matrix aligned with Indian Sovereign
 * cybersecurity directives (CERT-In 6h SLA, NCIIPC CII, RBI CSF, DPDP Act 2023).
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
        description:
          'Adversaries deliver spoofed regulatory/treasury attachments to compromise corporate endpoints.',
        detection: 'SEG sandbox detonation, DMARC/SPF validation, Office child-process lineage.',
        complianceTags: ['CERT-In 6h Directive', 'DPDP Act 2023'],
      },
      {
        id: 'T1190',
        name: 'Exploit Public-Facing Application',
        scenarioId: 'subsea-c2',
        description:
          'Exploitation of edge gateway services to establish an initial foothold on telecom ingress hosts.',
        detection: 'WAF virtual patching, anomalous container exec tracing, eBPF file-write alerts.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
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
        scenarioId: 'subsea-c2',
        description:
          'Abuse of encoded shell/PowerShell stagers to enumerate BGP and subsea routing telemetry.',
        detection: 'Script Block Logging, encoded-command heuristics, kernel eBPF execve hooks.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
      },
      {
        id: 'T1204',
        name: 'User Execution',
        scenarioId: 'phishing',
        description:
          'Victim opens a weaponized compliance document triggering the Follina MSDT chain.',
        detection: 'WINWORD → msdt / rundll32 process tree telemetry, ASR enforcement.',
        complianceTags: ['CERT-In 6h Directive', 'DPDP Act 2023'],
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
        description:
          'High-velocity OIDC/LDAPS credential stuffing targeting Delhi NCR Identity & IAM HSM Vault.',
        detection: 'Failed-auth velocity scoring, foreign-ASN impossible travel, bot fingerprinting.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII', 'DPDP Act 2023'],
      },
      {
        id: 'T1078',
        name: 'Valid Accounts',
        scenarioId: 'credential-stuffing',
        description:
          'Replay of hijacked privileged service-principal tokens from non-sovereign ASNs.',
        detection: 'UEBA service-account baselines, Kerberos TGT geo-velocity checks.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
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
        description:
          'Lateral SMBv3/PsExec propagation across Kolkata Power Grid SCADA & internal runtime zones.',
        detection: 'East-west NDR on TCP/445, service creation telemetry (7045), OT/IT firewall taps.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
      },
      {
        id: 'T1570',
        name: 'Lateral Tool Transfer',
        scenarioId: 'ransomware',
        description: 'Staging encryptor binaries across internal data-center replication links.',
        detection: 'SMB write entropy monitoring, file-hash propagation graph.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
      },
    ],
  },
  {
    id: 'TA0011',
    name: 'Command & Control',
    techniques: [
      {
        id: 'T1071',
        name: 'Application Layer Protocol',
        scenarioId: 'subsea-c2',
        description:
          'Covert DNS-over-HTTPS / TLS 8443 C2 beaconing across Chennai Subsea Telecom Gateway.',
        detection: 'JA3/JA4 TLS fingerprinting, periodic beacon jitter spectral analysis.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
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
        description:
          'Unauthorized cross-border siphon of localized KYC/UPI shards from Mumbai Sovereign DB.',
        detection: 'DPDP / RBI Data Localization Egress Lock, asymmetric TLS byte-ratio alerts.',
        complianceTags: ['CERT-In 6h Directive', 'DPDP Act 2023', 'RBI CSF'],
      },
      {
        id: 'T1567',
        name: 'Exfiltration Over Web Service',
        scenarioId: 'data-exfiltration',
        description: 'Staging compressed Parquet PII shards via rogue cloud worker pods.',
        detection: 'Sovereign egress allow-lists, workload-identity DLP inspection.',
        complianceTags: ['DPDP Act 2023', 'RBI CSF'],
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
        description:
          'Volumetric SYN/UDP reflection storm targeting Mumbai UPI/BFSI & Chennai Subsea ingress.',
        detection: 'NIXI / upstream BGP flowspec triggers, SYN-cookie saturation telemetry.',
        complianceTags: ['CERT-In 6h Directive', 'RBI CSF', 'NCIIPC CII'],
      },
      {
        id: 'T1486',
        name: 'Data Encrypted for Impact',
        scenarioId: 'ransomware',
        description: 'High-entropy encryption targeting Eastern Power Grid SCADA & DR vaults.',
        detection: 'Canary file sensors, write-entropy spikes, immutable snapshot locks.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
      },
      {
        id: 'T1490',
        name: 'Inhibit System Recovery',
        scenarioId: 'ransomware',
        description: 'Deleting volume shadow copies (`vssadmin`) prior to SCADA payload detonation.',
        detection: 'vssadmin / wbadmin command-line blocking, air-gapped vault alerts.',
        complianceTags: ['CERT-In 6h Directive', 'NCIIPC CII'],
      },
    ],
  },
];

export const MITRE_TECHNIQUE_INDEX: Record<string, MitreTechnique & { tactic: string }> =
  Object.fromEntries(
    MITRE_MATRIX.flatMap((t) =>
      t.techniques.map((tech) => [tech.id, { ...tech, tactic: t.name }]),
    ),
  );

export const MITRE_TOTAL_TECHNIQUES = Object.keys(MITRE_TECHNIQUE_INDEX).length;
