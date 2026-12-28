import * as THREE from 'three';

const SANS = '"Inter Variable", Inter, system-ui, -apple-system, sans-serif';
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
const SCALE = 2; // supersample canvas for razor-sharp text at high DPR

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCornerBrackets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, len: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  ctx.moveTo(x + w, y + h - len); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - len, y + h);
  ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
  ctx.stroke();
}

function spriteFromCanvas(canvas: HTMLCanvasElement, scaleWidth: number, opacity = 0.95): THREE.Sprite {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity,
  });
  const sprite = new THREE.Sprite(material);
  const aspect = canvas.height / canvas.width;
  sprite.scale.set(scaleWidth, scaleWidth * aspect, 1);
  return sprite;
}

/** Crisp micro-label sprite for Data Centers, origin cities and internal nodes. */
export function createMicroLabelSprite(
  title: string,
  subtitle?: string,
  accentHex = '#38BDF8',
  scaleWidth = 2.6,
): THREE.Sprite {
  const W = 256;
  const H = subtitle ? 64 : 44;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.scale(SCALE, SCALE);
    const pad = 8;
    roundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 5);
    ctx.fillStyle = 'rgba(4, 9, 18, 0.86)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();
    drawCornerBrackets(ctx, pad - 2, pad - 2, W - pad * 2 + 4, H - pad * 2 + 4, accentHex, 6);

    ctx.fillStyle = accentHex;
    ctx.fillRect(pad + 9, pad + 9, 2, H - pad * 2 - 18);

    ctx.textBaseline = 'middle';
    ctx.font = `600 15px ${SANS}`;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText(title, pad + 19, subtitle ? pad + 15 : H / 2);
    if (subtitle) {
      ctx.font = `500 11px ${MONO}`;
      ctx.fillStyle = '#8FA3BF';
      ctx.fillText(subtitle, pad + 19, pad + 33);
    }
  }

  return spriteFromCanvas(canvas, scaleWidth, 0.94);
}

export interface CalloutLine {
  label: string;
  value: string;
}

/** Floating 3D breach callout tag (LAT/LON · ASN · Gbps) anchored above an attacked Data Center. */
export function createCalloutSprite(
  heading: string,
  lines: CalloutLine[],
  accentHex = '#FF2A55',
  scaleWidth = 4.2,
): THREE.Sprite {
  const W = 300;
  const H = 46 + lines.length * 20;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.scale(SCALE, SCALE);
    const pad = 6;
    roundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 4);
    ctx.fillStyle = 'rgba(14, 4, 10, 0.88)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 42, 85, 0.45)';
    ctx.stroke();
    drawCornerBrackets(ctx, pad - 2, pad - 2, W - pad * 2 + 4, H - pad * 2 + 4, accentHex, 8);

    // Heading strip
    ctx.fillStyle = accentHex;
    ctx.fillRect(pad + 10, pad + 12, 6, 6);
    ctx.textBaseline = 'middle';
    ctx.font = `700 12px ${MONO}`;
    ctx.fillStyle = accentHex;
    ctx.fillText(heading.toUpperCase(), pad + 22, pad + 16);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(pad + 10, pad + 30);
    ctx.lineTo(W - pad - 10, pad + 30);
    ctx.stroke();

    lines.forEach((line, i) => {
      const y = pad + 44 + i * 20;
      ctx.font = `500 11px ${MONO}`;
      ctx.fillStyle = '#7D8DA6';
      ctx.fillText(line.label, pad + 12, y);
      ctx.font = `600 12px ${MONO}`;
      ctx.fillStyle = '#F1F5F9';
      const tw = ctx.measureText(line.value).width;
      ctx.fillText(line.value, W - pad - 12 - tw, y);
    });
  }

  const sprite = spriteFromCanvas(canvas, scaleWidth, 0.97);
  sprite.renderOrder = 20;
  (sprite.material as THREE.SpriteMaterial).depthTest = false;
  return sprite;
}
