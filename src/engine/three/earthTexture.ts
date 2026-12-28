import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import type { FeatureCollection, MultiLineString, Geometry } from 'geojson';
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesTopo from 'world-atlas/countries-110m.json';

export const EARTH_TEXTURE_WIDTH = 2048;
export const EARTH_TEXTURE_HEIGHT = 1024;

interface CountriesTopology extends Topology {
  objects: {
    countries: GeometryCollection;
    land: GeometryCollection;
  };
}

/**
 * Renders a museum-grade tactical Earth texture entirely offline from real
 * Natural Earth (world-atlas 110m) coastline data — zero CDN / CORS dependency:
 * obsidian oceans · dot-matrix continents · glowing cyan coastlines · country borders · graticules.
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
  const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b) as unknown as MultiLineString;

  const projection = geoEquirectangular()
    .scale(W / (2 * Math.PI))
    .translate([W / 2, H / 2])
    .precision(0.1);

  // 1. Obsidian ocean with faint latitudinal depth gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#02050B');
  ocean.addColorStop(0.5, '#041021');
  ocean.addColorStop(1, '#02050B');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);

  // 2. Graticules (10° minor, 30° major, equator + tropics emphasized)
  const path = geoPath(projection, ctx);
  ctx.beginPath();
  path(geoGraticule10());
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
  ctx.lineWidth = 1;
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
    ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.2)' : 'rgba(56, 189, 248, 0.1)';
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 3. Land mask (offscreen) → dot-matrix continents uniform on the sphere
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (mctx) {
    const mpath = geoPath(projection, mctx);
    mctx.fillStyle = '#FFFFFF';
    mctx.beginPath();
    mpath(land);
    mctx.fill();
    const mask = mctx.getImageData(0, 0, W, H).data;

    // Subtle continental fill under the dots
    ctx.beginPath();
    path(land);
    ctx.fillStyle = 'rgba(12, 38, 62, 0.55)';
    ctx.fill();

    const step = 7;
    for (let y = step / 2; y < H; y += step) {
      const lat = 90 - (y / H) * 180;
      const cosLat = Math.max(0.12, Math.cos((lat * Math.PI) / 180));
      const xStep = step / cosLat;
      const rowOffset = (Math.round(y / step) % 2) * xStep * 0.5;
      for (let x = rowOffset; x < W; x += xStep) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (mask[(py * W + px) * 4] < 128) continue;
        const shimmer = 0.55 + 0.45 * Math.abs(Math.sin(px * 0.013 + py * 0.021));
        ctx.fillStyle = `rgba(110, 214, 255, ${(0.36 + shimmer * 0.38).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 1.45 / cosLat, 1.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4. Country borders
  ctx.beginPath();
  path(borders);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // 5. Razor-sharp glowing coastlines (soft glow pass + crisp core pass)
  ctx.save();
  ctx.beginPath();
  path(land);
  ctx.shadowColor = 'rgba(0, 229, 255, 0.9)';
  ctx.shadowBlur = 7;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  path(land);
  ctx.strokeStyle = '#7DEBFF';
  ctx.lineWidth = 1.05;
  ctx.stroke();

  // 6. Polar fade to keep the poles clean on the sphere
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
