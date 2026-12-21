import * as THREE from 'three';

export function createHallFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean architectural light concrete tone
  ctx.fillStyle = '#E8ECF1';
  ctx.fillRect(0, 0, size, size);

  // Subtle terrazzo / concrete grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 1.4 + 0.3;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.04)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, r, r);
  }

  // 1-meter minor grid (tile represents 6m x 6m)
  const stepMinor = size / 6;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 6; i++) {
    const p = i * stepMinor;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 3-meter major seam lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2.5;
  for (const idx of [0, 3, 6]) {
    const p = idx * stepMinor;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createBoothSignTexture(
  code: string,
  companyName: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle accent bar at bottom edge
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, canvas.height - 14, canvas.width, 14);

  // Booth code block
  ctx.fillStyle = accentColor;
  ctx.fillRect(36, 48, 168, 84);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 120, 91);

  // Company name
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 62px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(companyName.slice(0, 22), 238, 92);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createScreenTexture(
  title: string,
  subtitle: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crisp architectural dark gradient
  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle geometric grid overlay
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(64, 96, 96, 10);

  // Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title.slice(0, 20), 64, 134);

  // Subline
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 28px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(subtitle.slice(0, 34), 64, 224);

  // Clean telemetry schematic bars (visual accent matching industrial twin screens)
  const barX = 64;
  const barY = 330;
  const heights = [48, 82, 64, 110, 92, 128, 100];
  heights.forEach((h, i) => {
    ctx.fillStyle = i >= 5 ? accentColor : 'rgba(255,255,255,0.2)';
    ctx.fillRect(barX + i * 54, barY + (128 - h), 34, h);
  });

  // Side specification card graphic
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(540, 310, 420, 148);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(540, 310, 420, 148);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('PUREEXPO RUNTIME SPEC', 570, 342);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText('1:1 METER  |  RIGHT-HANDED', 570, 390);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createHallWallLogoTexture(hallName: string, subtitle: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, 18, 256);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 88px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`PUREEXPO  ·  ${hallName.toUpperCase()}`, 56, 102);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 34px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(subtitle, 56, 184);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.1)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}
