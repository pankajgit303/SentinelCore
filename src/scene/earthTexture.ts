import * as THREE from 'three';
import { CONTINENT_POLYGONS } from '../data/geoData';

function lonToX(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function traceContinentPaths(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.beginPath();
  for (const poly of CONTINENT_POLYGONS) {
    if (poly.length < 3) continue;
    ctx.moveTo(lonToX(poly[0][0], width), latToY(poly[0][1], height));
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(lonToX(poly[i][0], width), latToY(poly[i][1], height));
    }
    ctx.closePath();
  }
}

function createDotMatrixPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 24;
  tile.height = 24;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  // Deep tactical landmass base (#0B223B)
  tctx.fillStyle = '#0B223B';
  tctx.fillRect(0, 0, 24, 24);

  // Staggered dot-matrix grid (#184C78)
  tctx.fillStyle = '#194E7A';
  for (let row = 0; row < 3; row++) {
    const y = 3 + row * 8;
    const xOff = row % 2 === 0 ? 0 : 4;
    for (let col = 0; col < 3; col++) {
      const x = (2 + col * 8 + xOff) % 24;
      tctx.fillRect(x, y, 2.5, 2.5);
    }
  }

  // Crisp cyan tactical node accent dot
  tctx.fillStyle = 'rgba(0, 229, 255, 0.36)';
  tctx.fillRect(10, 10, 2.5, 2.5);

  return ctx.createPattern(tile, 'repeat');
}

/**
 * Generates a crisp 2048x1024 procedural Earth texture on an offscreen HTML5 Canvas:
 * - Deep obsidian oceans (#040814) with subtle bathymetric depth gradients
 * - Latitude/longitude tactical graticule grid
 * - Tactical dot-matrix landmass fills (#0E2942) rendered in O(1) via CanvasPattern
 * - Razor-sharp glowing cyan vector coastlines (#00E5FF)
 */
export function createProceduralEarthTexture(): THREE.CanvasTexture {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // 1. Deep Obsidian Ocean Base (#040814) with subtle polar/equatorial bathymetry
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0.0, '#030610');
    oceanGrad.addColorStop(0.25, '#040814');
    oceanGrad.addColorStop(0.5, '#060D1E');
    oceanGrad.addColorStop(0.75, '#040814');
    oceanGrad.addColorStop(1.0, '#030610');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle Lat/Lon Tactical Graticule Grid (every 15 degrees)
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = lonToX(lon, width);
      ctx.strokeStyle = lon === 0 ? 'rgba(0, 229, 255, 0.16)' : 'rgba(0, 229, 255, 0.065)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = latToY(lat, height);
      ctx.strokeStyle = lat === 0 ? 'rgba(0, 229, 255, 0.18)' : 'rgba(0, 229, 255, 0.065)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // 3. Tactical Dot-Matrix Landmass Fill via fast single-pass CanvasPattern
    const pattern = createDotMatrixPattern(ctx);
    ctx.save();
    traceContinentPaths(ctx, width, height);
    ctx.fillStyle = pattern ?? '#0E2942';
    ctx.fill();

    // 4. Soft Cyan Coastal Glow + Razor-Sharp Vector Coastlines (#00E5FF)
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 1.75;
    ctx.stroke();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
