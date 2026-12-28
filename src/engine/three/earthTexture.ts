import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import type { FeatureCollection, Geometry, MultiLineString, Position } from 'geojson';
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesTopo from 'world-atlas/countries-50m.json';

export const EARTH_TEXTURE_WIDTH = 4096;
export const EARTH_TEXTURE_HEIGHT = 2048;
const MASK_WIDTH = 2048;
const MASK_HEIGHT = 1024;
const INDIA_ISO_NUMERIC = '356';

interface CountriesTopology extends Topology {
  objects: {
    countries: GeometryCollection;
    land: GeometryCollection;
  };
}

/**
 * Extracts all sovereign boundary coordinate rings (`[lon, lat][]`) for India
 * (ISO numeric `356`) from high-precision Natural Earth 1:50m (`world-atlas/countries-50m.json`),
 * including peninsular coastline bays, deltas, Andaman & Nicobar, and Lakshadweep islands.
 */
export function extractIndiaSovereignRings(): Array<Array<[number, number]>> {
  const topo = countriesTopo as unknown as CountriesTopology;
  const countriesCollection = feature(
    topo,
    topo.objects.countries,
  ) as unknown as FeatureCollection<Geometry>;

  const rings: Array<Array<[number, number]>> = [];
  for (const f of countriesCollection.features) {
    if (String(f.id) !== INDIA_ISO_NUMERIC || !f.geometry) continue;
    if (f.geometry.type === 'Polygon') {
      for (const ring of f.geometry.coordinates) {
        rings.push(ring.map((pt: Position) => [pt[0], pt[1]]));
      }
    } else if (f.geometry.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates) {
        for (const ring of poly) {
          rings.push(ring.map((pt: Position) => [pt[0], pt[1]]));
        }
      }
    }
  }
  return rings;
}

/**
 * Renders a 4096x2048 high-definition procedural Earth canvas texture offline from
 * Natural Earth 1:50m (`world-atlas/countries-50m.json`) with zero external CDN/CORS dependencies.
 * Isolates India's 1:50m sovereign MultiPolygon geometry (ISO numeric `356`)—capturing fine
 * coastal bays, river deltas, and island territories—with a higher-luminance cyan & warm-gold
 * tactical dot-matrix fill and razor-sharp luminous cyan sovereign coastline.
 */
export function createRealWorldEarthTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const W = EARTH_TEXTURE_WIDTH;
  const H = EARTH_TEXTURE_HEIGHT;
  const scaleRatio = W / 2048; // 2.0x for 4K equirectangular clarity
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, Math.max(8, maxAnisotropy));
  texture.wrapS = THREE.RepeatWrapping;
  if (!ctx) return texture;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const topo = countriesTopo as unknown as CountriesTopology;
  const land = feature(topo, topo.objects.land) as unknown as FeatureCollection<Geometry>;
  const countriesCollection = feature(
    topo,
    topo.objects.countries,
  ) as unknown as FeatureCollection<Geometry>;
  const indiaFeatures: FeatureCollection<Geometry> = {
    type: 'FeatureCollection',
    features: countriesCollection.features.filter(
      (f) => String(f.id) === INDIA_ISO_NUMERIC,
    ),
  };
  const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b) as unknown as MultiLineString;

  const projection = geoEquirectangular()
    .scale(W / (2 * Math.PI))
    .translate([W / 2, H / 2])
    .precision(0.05);

  // 1. Deep Space Obsidian oceans
  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#02050B');
  ocean.addColorStop(0.5, '#030E1D');
  ocean.addColorStop(1, '#02050B');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);

  // 2. Tactical lat/lon graticules
  const path = geoPath(projection, ctx);
  ctx.beginPath();
  path(geoGraticule10());
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
  ctx.lineWidth = 0.75 * scaleRatio;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.lineWidth = 0.9 * scaleRatio;
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * W;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  [-23.44, 0, 23.44].forEach((lat) => {
    const y = ((90 - lat) / 180) * H;
    ctx.beginPath();
    ctx.setLineDash(lat === 0 ? [] : [6 * scaleRatio, 6 * scaleRatio]);
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(56, 189, 248, 0.1)';
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 3. Fast 2048x1024 occupancy mask (R = global land, G = India 50m sovereign territory)
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_WIDTH;
  maskCanvas.height = MASK_HEIGHT;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (mctx) {
    const maskProjection = geoEquirectangular()
      .scale(MASK_WIDTH / (2 * Math.PI))
      .translate([MASK_WIDTH / 2, MASK_HEIGHT / 2])
      .precision(0.05);
    const mpath = geoPath(maskProjection, mctx);
    mctx.fillStyle = '#FF0000';
    mctx.beginPath();
    mpath(land);
    mctx.fill();

    if (indiaFeatures.features.length > 0) {
      mctx.globalCompositeOperation = 'lighter';
      mctx.fillStyle = '#00FF00';
      mctx.beginPath();
      mpath(indiaFeatures);
      mctx.fill();
      mctx.globalCompositeOperation = 'source-over';
    }

    const mask = mctx.getImageData(0, 0, MASK_WIDTH, MASK_HEIGHT).data;

    // Base dark-obsidian continental fill rendered at full 4096x2048 vector precision
    ctx.beginPath();
    path(land);
    ctx.fillStyle = 'rgba(9, 28, 46, 0.54)';
    ctx.fill();

    // Sovereign India 50m elevated luminous base fill (cyan + subtle warm-gold aura)
    if (indiaFeatures.features.length > 0) {
      ctx.beginPath();
      path(indiaFeatures);
      ctx.fillStyle = 'rgba(12, 82, 114, 0.74)';
      ctx.fill();

      const [ix, iy] = projection([79.0, 22.0]) ?? [W * 0.72, H * 0.38];
      const gradRadius = 95 * scaleRatio;
      const indiaGrad = ctx.createRadialGradient(ix, iy, 6 * scaleRatio, ix, iy, gradRadius);
      indiaGrad.addColorStop(0, 'rgba(251, 191, 36, 0.23)');
      indiaGrad.addColorStop(0.55, 'rgba(0, 229, 255, 0.21)');
      indiaGrad.addColorStop(1, 'rgba(0, 229, 255, 0.05)');
      ctx.save();
      ctx.beginPath();
      path(indiaFeatures);
      ctx.clip();
      ctx.fillStyle = indiaGrad;
      const clipBox = 140 * scaleRatio;
      ctx.fillRect(ix - clipBox, iy - clipBox, clipBox * 2, clipBox * 2);
      ctx.restore();
    }

    // Global continents: sleek dark-obsidian dot-matrix
    const step = 7 * scaleRatio;
    for (let y = step / 2; y < H; y += step) {
      const lat = 90 - (y / H) * 180;
      const cosLat = Math.max(0.12, Math.cos((lat * Math.PI) / 180));
      const xStep = step / cosLat;
      const rowOffset = (Math.round(y / step) % 2) * xStep * 0.5;
      const my = Math.min(MASK_HEIGHT - 1, Math.floor((y / H) * MASK_HEIGHT));
      for (let x = rowOffset; x < W; x += xStep) {
        const mx = Math.min(MASK_WIDTH - 1, Math.floor((x / W) * MASK_WIDTH));
        const idx = (my * MASK_WIDTH + mx) * 4;
        const isLand = mask[idx] > 120;
        const isIndia = mask[idx + 1] > 120;
        if (!isLand || isIndia) continue;

        const shimmer = 0.45 + 0.35 * Math.abs(Math.sin(mx * 0.013 + my * 0.021));
        ctx.fillStyle = `rgba(88, 178, 224, ${(0.25 + shimmer * 0.28).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          x,
          y,
          (1.35 * scaleRatio) / cosLat,
          1.35 * scaleRatio,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    // Sovereign India (50m): high-density, high-luminance cyan + warm-gold tactical dot-matrix
    const indiaStep = 4.2 * scaleRatio;
    for (let y = indiaStep / 2; y < H; y += indiaStep) {
      const lat = 90 - (y / H) * 180;
      if (lat < 4 || lat > 39) continue;
      const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const xStep = indiaStep / cosLat;
      const rowIdx = Math.round(y / indiaStep);
      const rowOffset = (rowIdx % 2) * xStep * 0.5;
      const my = Math.min(MASK_HEIGHT - 1, Math.floor((y / H) * MASK_HEIGHT));
      for (let x = rowOffset; x < W; x += xStep) {
        const lon = (x / W) * 360 - 180;
        if (lon < 65 || lon > 100) continue;
        const mx = Math.min(MASK_WIDTH - 1, Math.floor((x / W) * MASK_WIDTH));
        if (mask[(my * MASK_WIDTH + mx) * 4 + 1] <= 120) continue;

        const isGoldAccent = (Math.round(x / xStep) + rowIdx) % 3 === 0;
        ctx.fillStyle = isGoldAccent
          ? 'rgba(253, 214, 102, 0.9)'
          : 'rgba(130, 246, 255, 0.95)';
        ctx.beginPath();
        ctx.ellipse(
          x,
          y,
          (1.32 * scaleRatio) / cosLat,
          1.32 * scaleRatio,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }

  // 4. Subtle 1:50m global country borders & subdued global coastlines
  ctx.beginPath();
  path(borders);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 0.55 * scaleRatio;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  path(land);
  ctx.shadowColor = 'rgba(0, 210, 255, 0.62)';
  ctx.shadowBlur = 4.5 * scaleRatio;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 1.3 * scaleRatio;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  path(land);
  ctx.strokeStyle = 'rgba(125, 235, 255, 0.72)';
  ctx.lineWidth = 0.75 * scaleRatio;
  ctx.stroke();

  // 5. High-Precision 1:50m Luminous Cyan Sovereign India Coastline & Island Perimeter Highlight
  if (indiaFeatures.features.length > 0) {
    ctx.save();
    ctx.beginPath();
    path(indiaFeatures);
    ctx.shadowColor = 'rgba(0, 229, 255, 0.96)';
    ctx.shadowBlur = 10.5 * scaleRatio;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.9)';
    ctx.lineWidth = 2.1 * scaleRatio;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    path(indiaFeatures);
    ctx.strokeStyle = '#ECFEFF';
    ctx.lineWidth = 1.05 * scaleRatio;
    ctx.stroke();
  }

  // 6. Polar fade
  const polar = ctx.createLinearGradient(0, 0, 0, H);
  polar.addColorStop(0, 'rgba(2, 5, 11, 0.85)');
  polar.addColorStop(0.07, 'rgba(2, 5, 11, 0)');
  polar.addColorStop(0.93, 'rgba(2, 5, 11, 0)');
  polar.addColorStop(1, 'rgba(2, 5, 11, 0.85)');
  ctx.fillStyle = polar;
  ctx.fillRect(0, 0, W, H);

  texture.needsUpdate = true;
  return texture;
}
