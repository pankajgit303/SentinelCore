import * as THREE from 'three';

/**
 * Creates a crisp, lightweight procedural HTML5 Canvas micro-label Sprite
 * for 3D Data Centers, Geo Cities, and Internal Enterprise Nodes.
 */
export function createMicroLabelSprite(
  title: string,
  subtitle?: string,
  accentHex = '#00F0FF',
  scaleWidth = 2.6,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = subtitle ? 76 : 56;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Sleek dark obsidian pill badge
    const padX = 12;
    const padY = 6;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 12;

    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + w - r, padY);
    ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
    ctx.lineTo(padX + w, padY + h - r);
    ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
    ctx.lineTo(padX + r, padY + h);
    ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();

    ctx.fillStyle = 'rgba(5, 10, 22, 0.84)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Accent indicator bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(padX + 10, padY + 12, 4, h - 24);

    // Primary label text
    ctx.font = '600 20px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F1F5F9';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, padX + 22, subtitle ? padY + 23 : padY + h * 0.5);

    if (subtitle) {
      ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(subtitle, padX + 22, padY + 46);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity: 0.92,
  });

  const sprite = new THREE.Sprite(material);
  const aspect = canvas.height / canvas.width;
  sprite.scale.set(scaleWidth, scaleWidth * aspect, 1);
  return sprite;
}
