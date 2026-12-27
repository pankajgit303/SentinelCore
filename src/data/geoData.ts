import type { GeoArcDefinition, GeoHub, GlobeCameraPresetId } from '../types/soc';

export const GLOBE_RADIUS = 10;

/**
 * Converts geographic latitude/longitude (degrees) into a 3D Cartesian coordinate
 * aligned identically with Three.js SphereGeometry equirectangular UV projection.
 */
export function latLonToVector3(
  lat: number,
  lon: number,
  radius = GLOBE_RADIUS,
): [number, number, number] {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}

export const GEO_HUBS: GeoHub[] = [
  // 5 Protected Enterprise Data Centers
  {
    id: 'dc-us-east',
    name: 'US-East (Virginia)',
    shortName: 'US-East',
    city: 'Ashburn, Virginia',
    countryCode: 'US',
    region: 'Americas',
    lat: 39.04,
    lon: -77.49,
    type: 'datacenter',
    ip: '203.0.113.10',
    asn: 'AS14618',
    mappedNodeId: 'pub-gateway',
  },
  {
    id: 'dc-eu-central',
    name: 'EU-Central (Frankfurt)',
    shortName: 'EU-Central',
    city: 'Frankfurt',
    countryCode: 'DE',
    region: 'EMEA',
    lat: 50.11,
    lon: 8.68,
    type: 'datacenter',
    ip: '198.51.100.24',
    asn: 'AS24940',
    mappedNodeId: 'waf-balancer',
  },
  {
    id: 'dc-ap-south',
    name: 'AP-South (Mumbai)',
    shortName: 'AP-South',
    city: 'Mumbai',
    countryCode: 'IN',
    region: 'APAC',
    lat: 19.08,
    lon: 72.88,
    type: 'datacenter',
    ip: '10.20.4.100',
    asn: 'AS16509',
    mappedNodeId: 'app-cluster',
  },
  {
    id: 'dc-ap-northeast',
    name: 'AP-Northeast (Tokyo)',
    shortName: 'AP-Northeast',
    city: 'Tokyo',
    countryCode: 'JP',
    region: 'APAC',
    lat: 35.68,
    lon: 139.65,
    type: 'datacenter',
    ip: '10.10.2.15',
    asn: 'AS15169',
    mappedNodeId: 'iam-vault',
  },
  {
    id: 'dc-ap-southeast',
    name: 'AP-Southeast (Singapore)',
    shortName: 'AP-Southeast',
    city: 'Singapore',
    countryCode: 'SG',
    region: 'APAC',
    lat: 1.35,
    lon: 103.82,
    type: 'datacenter',
    ip: '10.10.99.5',
    asn: 'AS13335',
    mappedNodeId: 'core-db',
  },

  // 9 Global Traffic & Threat Origin Cities
  {
    id: 'org-london',
    name: 'London Edge IX',
    shortName: 'London',
    city: 'London',
    countryCode: 'GB',
    region: 'EMEA',
    lat: 51.51,
    lon: -0.13,
    type: 'origin',
    ip: '185.44.78.22',
    asn: 'AS5089',
  },
  {
    id: 'org-new-york',
    name: 'New York Transit',
    shortName: 'New York',
    city: 'New York',
    countryCode: 'US',
    region: 'Americas',
    lat: 40.71,
    lon: -74.01,
    type: 'origin',
    ip: '34.117.186.92',
    asn: 'AS14061',
  },
  {
    id: 'org-sao-paulo',
    name: 'São Paulo Gateway',
    shortName: 'São Paulo',
    city: 'São Paulo',
    countryCode: 'BR',
    region: 'Americas',
    lat: -23.55,
    lon: -46.63,
    type: 'origin',
    ip: '177.71.142.89',
    asn: 'AS28573',
  },
  {
    id: 'org-moscow',
    name: 'Moscow Relay',
    shortName: 'Moscow',
    city: 'Moscow',
    countryCode: 'RU',
    region: 'EMEA',
    lat: 55.76,
    lon: 37.62,
    type: 'origin',
    ip: '185.220.101.47',
    asn: 'AS49505',
  },
  {
    id: 'org-beijing',
    name: 'Beijing Backbone',
    shortName: 'Beijing',
    city: 'Beijing',
    countryCode: 'CN',
    region: 'APAC',
    lat: 39.9,
    lon: 116.41,
    type: 'origin',
    ip: '103.149.86.18',
    asn: 'AS4134',
  },
  {
    id: 'org-sydney',
    name: 'Sydney Core',
    shortName: 'Sydney',
    city: 'Sydney',
    countryCode: 'AU',
    region: 'APAC',
    lat: -33.87,
    lon: 151.21,
    type: 'origin',
    ip: '203.2.218.54',
    asn: 'AS1221',
  },
  {
    id: 'org-amsterdam',
    name: 'Amsterdam AMS-IX',
    shortName: 'Amsterdam',
    city: 'Amsterdam',
    countryCode: 'NL',
    region: 'EMEA',
    lat: 52.37,
    lon: 4.9,
    type: 'origin',
    ip: '194.26.135.212',
    asn: 'AS60781',
  },
  {
    id: 'org-seoul',
    name: 'Seoul IXP',
    shortName: 'Seoul',
    city: 'Seoul',
    countryCode: 'KR',
    region: 'APAC',
    lat: 37.57,
    lon: 126.98,
    type: 'origin',
    ip: '211.234.119.65',
    asn: 'AS4766',
  },
  {
    id: 'org-johannesburg',
    name: 'Johannesburg Exchange',
    shortName: 'Johannesburg',
    city: 'Johannesburg',
    countryCode: 'ZA',
    region: 'EMEA',
    lat: -26.2,
    lon: 28.05,
    type: 'origin',
    ip: '196.25.188.34',
    asn: 'AS37457',
  },
];

export const GEO_HUB_MAP: Record<string, GeoHub> = Object.fromEntries(
  GEO_HUBS.map((h) => [h.id, h]),
);

export const BASELINE_GEO_ARCS: GeoArcDefinition[] = [
  { id: 'garc-us-eu', sourceHubId: 'dc-us-east', targetHubId: 'dc-eu-central', protocol: 'mTLS Backbone' },
  { id: 'garc-eu-in', sourceHubId: 'dc-eu-central', targetHubId: 'dc-ap-south', protocol: 'mTLS Backbone' },
  { id: 'garc-in-sg', sourceHubId: 'dc-ap-south', targetHubId: 'dc-ap-southeast', protocol: 'mTLS Backbone' },
  { id: 'garc-sg-jp', sourceHubId: 'dc-ap-southeast', targetHubId: 'dc-ap-northeast', protocol: 'mTLS Backbone' },
  { id: 'garc-jp-us', sourceHubId: 'dc-ap-northeast', targetHubId: 'dc-us-east', protocol: 'Trans-Pacific TLS' },
  { id: 'garc-lon-eu', sourceHubId: 'org-london', targetHubId: 'dc-eu-central', protocol: 'HTTP/3' },
  { id: 'garc-nyc-us', sourceHubId: 'org-new-york', targetHubId: 'dc-us-east', protocol: 'QUIC' },
  { id: 'garc-gru-us', sourceHubId: 'org-sao-paulo', targetHubId: 'dc-us-east', protocol: 'TLS 1.3' },
  { id: 'garc-mow-eu', sourceHubId: 'org-moscow', targetHubId: 'dc-eu-central', protocol: 'BGP Transit' },
  { id: 'garc-ams-eu', sourceHubId: 'org-amsterdam', targetHubId: 'dc-eu-central', protocol: 'OIDC/TLS' },
  { id: 'garc-bjs-sg', sourceHubId: 'org-beijing', targetHubId: 'dc-ap-southeast', protocol: 'TLS 1.3' },
  { id: 'garc-sel-jp', sourceHubId: 'org-seoul', targetHubId: 'dc-ap-northeast', protocol: 'gRPC/mTLS' },
  { id: 'garc-syd-sg', sourceHubId: 'org-sydney', targetHubId: 'dc-ap-southeast', protocol: 'HTTP/3' },
  { id: 'garc-jnb-eu', sourceHubId: 'org-johannesburg', targetHubId: 'dc-eu-central', protocol: 'TLS 1.3' },
];

export const GLOBE_CAMERA_PRESETS: Record<
  GlobeCameraPresetId,
  { label: string; lat: number; lon: number; distance: number }
> = {
  'global-orbit': { label: 'Global Orbit', lat: 24, lon: 18, distance: 35.0 },
  americas: { label: 'Americas', lat: 22, lon: -78, distance: 32.5 },
  emea: { label: 'EMEA', lat: 38, lon: 14, distance: 31.5 },
  apac: { label: 'APAC', lat: 20, lon: 108, distance: 32.5 },
  'focus-threat': { label: 'Auto-Focus Threat', lat: 42, lon: 15, distance: 29.5 },
};

/**
 * Accurate simplified continent coordinate polygons in [lon, lat] degrees
 * for procedural 2048x1024 tactical Earth canvas rendering (zero external assets).
 */
export const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America & Central America
  [
    [-168, 66], [-161, 70], [-140, 70], [-125, 70], [-110, 68], [-94, 68],
    [-82, 63], [-78, 53], [-64, 60], [-55, 52], [-66, 44], [-71, 41],
    [-76, 35], [-81, 25], [-84, 30], [-90, 29], [-97, 26], [-96, 19],
    [-87, 21], [-88, 16], [-83, 14], [-82, 9], [-78, 8], [-85, 11],
    [-93, 15], [-105, 20], [-110, 24], [-114, 31], [-117, 32], [-124, 41],
    [-125, 49], [-134, 57], [-148, 60], [-161, 56], [-166, 60],
  ],
  // Greenland
  [
    [-52, 60], [-42, 60], [-32, 68], [-20, 74], [-18, 81], [-36, 83],
    [-54, 81], [-68, 76], [-56, 70],
  ],
  // Baffin / Arctic Islands
  [[-80, 64], [-68, 63], [-64, 68], [-74, 73], [-84, 70]],
  // Cuba / Caribbean
  [[-85, 22], [-75, 20], [-74, 21], [-82, 23]],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-50, 2], [-35, -6], [-38, -14],
    [-41, -22], [-48, -28], [-53, -34], [-58, -38], [-65, -43], [-68, -54],
    [-73, -53], [-75, -45], [-71, -30], [-70, -18], [-81, -5], [-79, 2],
  ],
  // Continental Europe (Iberia, Western, Central, Eastern, Italy, Greece)
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 57],
    [13, 55], [20, 55], [24, 59], [28, 60], [32, 58], [40, 65], [56, 68],
    [60, 55], [48, 47], [40, 45], [32, 46], [28, 42], [24, 37], [20, 39],
    [18, 42], [14, 45], [16, 40], [12, 42], [8, 44], [3, 43], [-2, 36],
  ],
  // Scandinavia (Norway, Sweden, Finland)
  [
    [5, 59], [10, 59], [12, 56], [18, 59], [20, 64], [24, 66], [30, 70],
    [20, 70], [12, 66], [5, 62],
  ],
  // UK & Ireland
  [[-6, 50], [1, 51], [1, 55], [-3, 58], [-6, 57], [-5, 53]],
  [[-10, 52], [-6, 52], [-6, 55], [-9, 55]],
  // Iceland
  [[-24, 64], [-14, 64], [-14, 66], [-23, 66]],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [15, 32], [25, 32], [33, 31],
    [38, 22], [43, 12], [51, 12], [46, 2], [40, -6], [40, -15], [35, -24],
    [28, -33], [19, -35], [14, -22], [12, -6], [9, 4], [2, 6], [-8, 5],
    [-15, 11],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -14], [48, -12], [44, -18]],
  // Middle East / Arabian Peninsula
  [
    [35, 31], [42, 37], [48, 30], [56, 26], [59, 22], [52, 16], [44, 13],
    [39, 20],
  ],
  // Main Asia (Siberia, Central Asia, China, Korea, Indochina, India)
  [
    [42, 37], [52, 37], [60, 55], [58, 68], [72, 72], [104, 77], [136, 72],
    [172, 66], [162, 58], [156, 51], [142, 54], [135, 44], [129, 35],
    [126, 38], [122, 40], [120, 34], [122, 29], [116, 22], [109, 20],
    [109, 12], [104, 10], [103, 2], [100, 7], [98, 16], [92, 22], [88, 22],
    [80, 14], [77, 8], [73, 19], [68, 24], [62, 25], [56, 27], [48, 30],
  ],
  // Sri Lanka
  [[80, 6], [82, 7], [81, 10], [79, 8]],
  // Taiwan
  [[120, 22], [122, 23], [122, 25], [120, 24]],
  // Japan
  [[130, 31], [134, 33], [140, 35], [142, 41], [145, 44], [141, 45], [139, 39], [134, 35], [130, 33]],
  // Philippines
  [[120, 14], [122, 18], [124, 14], [126, 8], [122, 7], [120, 11]],
  // Indonesia (Sumatra, Java, Borneo, Sulawesi, New Guinea)
  [[95, 5], [99, 2], [105, -5], [102, -5], [97, 0]],
  [[106, -6], [114, -8], [114, -7], [106, -5]],
  [[109, 1], [116, 6], [119, 1], [116, -4], [110, -3]],
  [[132, -2], [141, -3], [150, -10], [146, -9], [136, -5]],
  // Australia
  [
    [114, -22], [122, -18], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -27], [150, -37], [141, -38], [135, -35], [126, -32], [115, -34],
    [113, -27],
  ],
  // Tasmania
  [[145, -41], [148, -41], [148, -43], [145, -43]],
  // New Zealand
  [[173, -35], [178, -38], [175, -41], [172, -39]],
  [[167, -46], [171, -46], [174, -41], [170, -43]],
];
