import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import type { FeatureCollection, Geometry, MultiLineString } from 'geojson';
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesTopo from 'world-atlas/countries-110m.json';

export const EARTH_TEXTURE_WIDTH = 2048;
export const EARTH_TEXTURE_HEIGHT = 1024;
const INDIA_ISO_NUMERIC = '356';

interface CountriesTopology extends Topology {
  objects: {
    countries: GeometryCollection;
    land: GeometryCollection;
  };
}

/**
 * Renders a 2048x1024 procedural Earth canvas texture offline from Natural Earth
 * (`world-atlas/countries-110m.json`) with zero external CDN/CORS dependencies.
 * Isolates India's sovereign geometry (ISO numeric `356`) with a higher-luminance
 * cyan & warm-gold tactical dot-matrix fill and luminous cyan sovereign coastline.
 */
export function createRealWorldEarthTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const W = EARTH_TEXTURE_WIDTH;
  const H = EARTH_TEXTURE_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.wrapS = THREE.RepeatWrapping;
  if (!ctx) return texture;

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
    .precision(0.1);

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
  ctx.lineWidth = 0.75;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.lineWidth = 0.9;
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
    ctx.setLineDash(lat === 0 ? [] : [6, 6]);
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(56, 189, 248, 0.1)';
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 3. Global land mask (R channel) + India Sovereign mask (G channel) on one offscreen canvas
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (mctx) {
    const mpath = geoPath(projection, mctx);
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

    const mask = mctx.getImageData(0, 0, W, H).data;

    // Base dark-obsidian continental fill
    ctx.beginPath();
    path(land);
    ctx.fillStyle = 'rgba(9, 28, 46, 0.54)';
    ctx.fill();

    // Sovereign India elevated luminous base fill (cyan + subtle warm-gold aura)
    if (indiaFeatures.features.length > 0) {
      ctx.beginPath();
      path(indiaFeatures);
      ctx.fillStyle = 'rgba(12, 82, 114, 0.72)';
      ctx.fill();

      const [ix, iy] = projection([79.0, 22.0]) ?? [W * 0.72, H * 0.38];
      const indiaGrad = ctx.createRadialGradient(ix, iy, 6, ix, iy, 95);
      indiaGrad.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
      indiaGrad.addColorStop(0.55, 'rgba(0, 229, 255, 0.2)');
      indiaGrad.addColorStop(1, 'rgba(0, 229, 255, 0.04)');
      ctx.save();
      ctx.beginPath();
      path(indiaFeatures);
      ctx.clip();
      ctx.fillStyle = indiaGrad;
      ctx.fillRect(ix - 120, iy - 120, 240, 240);
      ctx.restore();
    }

    // Global continents: sleek dark-obsidian dot-matrix
    const step = 7;
    for (let y = step / 2; y < H; y += step) {
      const lat = 90 - (y / H) * 180;
      const cosLat = Math.max(0.12, Math.cos((lat * Math.PI) / 180));
      const xStep = step / cosLat;
      const rowOffset = (Math.round(y / step) % 2) * xStep * 0.5;
      for (let x = rowOffset; x < W; x += xStep) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        const idx = (py * W + px) * 4;
        const isLand = mask[idx] > 120;
        const isIndia = mask[idx + 1] > 120;
        if (!isLand || isIndia) continue;

        const shimmer = 0.45 + 0.35 * Math.abs(Math.sin(px * 0.013 + py * 0.021));
        ctx.fillStyle = `rgba(88, 178, 224, ${(0.25 + shimmer * 0.28).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 1.35 / cosLat, 1.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sovereign India: higher-density, high-luminance cyan + warm-gold tactical dot-matrix
    const indiaStep = 4.6;
    for (let y = indiaStep / 2; y < H; y += indiaStep) {
      const lat = 90 - (y / H) * 180;
      if (lat < 4 || lat > 39) continue;
      const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const xStep = indiaStep / cosLat;
      const rowIdx = Math.round(y / indiaStep);
      const rowOffset = (rowIdx % 2) * xStep * 0.5;
      for (let x = rowOffset; x < W; x += xStep) {
        const lon = (x / W) * 360 - 180;
        if (lon < 65 || lon > 100) continue;
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (mask[(py * W + px) * 4 + 1] <= 120) continue;

        const isGoldAccent = (Math.round(x / xStep) + rowIdx) % 3 === 0;
        ctx.fillStyle = isGoldAccent
          ? 'rgba(253, 214, 102, 0.88)'
          : 'rgba(130, 246, 255, 0.94)';
        ctx.beginPath();
        ctx.ellipse(x, y, 1.4 / cosLat, 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4. Subtle global country borders & subdued global coastlines
  ctx.beginPath();
  path(borders);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  path(land);
  ctx.shadowColor = 'rgba(0, 210, 255, 0.65)';
  ctx.shadowBlur = 5;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.44)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  path(land);
  ctx.strokeStyle = 'rgba(125, 235, 255, 0.72)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 5. Crisp Luminous Cyan + Subtle Gold Sovereign India Perimeter Highlight
  if (indiaFeatures.features.length > 0) {
    ctx.save();
    ctx.beginPath();
    path(indiaFeatures);
    ctx.shadowColor = 'rgba(0, 229, 255, 0.98)';
    ctx.shadowBlur = 13;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.92)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    path(indiaFeatures);
    ctx.strokeStyle = '#E6FCFF';
    ctx.lineWidth = 1.35;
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
