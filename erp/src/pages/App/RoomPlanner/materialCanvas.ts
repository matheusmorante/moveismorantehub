import type { MaterialOption } from './materials';

const canvasCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255] as const;
}

function rgba(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shift(hex: string, delta: number) {
  const [r, g, b] = hexToRgb(hex);
  const c = (n: number) => Math.max(0, Math.min(255, n + delta));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

function drawMaterialCanvas(material: MaterialOption): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = material.color;
  ctx.fillRect(0, 0, size, size);

  switch (material.pattern) {
    case 'paint': {
      for (let i = 0; i < 180; i++) {
        const x = (i * 73) % size;
        const y = (i * 137) % size;
        ctx.fillStyle = i % 2 ? rgba(material.accent, 0.08) : 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(x, y, 14, 14);
      }
      break;
    }
    case 'wood':
    case 'deck': {
      const planks = material.pattern === 'deck' ? 8 : 6;
      const h = size / planks;
      const deltas = [0, -7, 6, -11, 4, -5, 8, -9];
      for (let i = 0; i < planks; i++) {
        const y0 = i * h;
        ctx.fillStyle = shift(material.color, deltas[i % deltas.length]);
        ctx.fillRect(0, y0, size, h);
        for (let g = 0; g < 4; g++) {
          ctx.fillStyle = g % 2 ? rgba(material.accent, 0.09) : 'rgba(255, 248, 236, 0.06)';
          ctx.fillRect(0, y0 + (g + 0.4) * (h / 4), size, Math.max(1, h * 0.08));
        }
        ctx.strokeStyle = rgba(material.accent, material.pattern === 'deck' ? 0.55 : 0.28);
        ctx.lineWidth = material.pattern === 'deck' ? 2.5 : 1.3;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(size, y0);
        ctx.stroke();
        if (material.pattern === 'wood') {
          const joint = ((i * 97) % (size - 48)) + 24;
          ctx.beginPath();
          ctx.moveTo(joint, y0);
          ctx.lineTo(joint, y0 + h);
          ctx.stroke();
        }
      }
      break;
    }
    case 'herringbone': {
      const step = 32;
      for (let y = -step; y < size + step; y += step) {
        for (let x = -step; x < size + step; x += step) {
          const odd = ((Math.floor(x / step) + Math.floor(y / step)) & 1) === 1;
          ctx.fillStyle = shift(material.color, odd ? -9 : 6);
          ctx.fillRect(x, y, step, step);
          ctx.strokeStyle = rgba(material.accent, 0.32);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          if (odd) {
            ctx.moveTo(x, y + step);
            ctx.lineTo(x + step, y);
          } else {
            ctx.moveTo(x, y);
            ctx.lineTo(x + step, y + step);
          }
          ctx.stroke();
        }
      }
      break;
    }
    case 'tile':
    case 'ceramic': {
      const count = material.pattern === 'ceramic' ? 4 : 2;
      const cell = size / count;
      for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) {
        ctx.fillStyle = shift(material.color, ((r + c) % 2 ? 3 : -3));
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
      ctx.strokeStyle = rgba(material.accent, material.pattern === 'ceramic' ? 0.45 : 0.34);
      ctx.lineWidth = material.pattern === 'ceramic' ? 2 : 1.8;
      for (let i = 0; i < count; i++) {
        const p = i * cell;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      }
      break;
    }
    case 'marble': {
      ctx.strokeStyle = rgba(material.accent, 0.34);
      for (let v = 0; v < 7; v++) {
        ctx.lineWidth = v % 2 ? 2.2 : 1.1;
        ctx.beginPath();
        let x = (v * 43) % size;
        let y = 0;
        ctx.moveTo(x, y);
        for (let s = 1; s <= 8; s++) {
          x += Math.sin(v * 1.7 + s * 0.9) * 26 + 10;
          y = (s / 8) * size;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(material.accent, 0.16);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0, 0, size, size);
      break;
    }
    case 'concrete':
    case 'plaster': {
      const blobs = material.pattern === 'plaster' ? 42 : 70;
      for (let i = 0; i < blobs; i++) {
        const x = (i * 61) % size;
        const y = (i * 97) % size;
        const r = 18 + (i % 5) * 12;
        ctx.fillStyle = i % 2 ? rgba(material.accent, 0.12) : 'rgba(255, 255, 255, 0.09)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'terrazzo': {
      const chips = [material.accent, shift(material.color, -38), '#d9c7b0', '#5b6068'];
      for (let i = 0; i < 110; i++) {
        const x = (i * 53) % size;
        const y = (i * 89) % size;
        const w = 4 + (i % 7);
        const h = 3 + ((i * 3) % 6);
        ctx.fillStyle = chips[i % chips.length];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + 1);
        ctx.lineTo(x + w * 0.7, y + h);
        ctx.lineTo(x - 1, y + h * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'checker': {
      const cell = size / 4;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? material.accent : material.color;
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
      break;
    }
    case 'fabric':
    case 'grass': {
      const step = material.pattern === 'grass' ? 4 : 6;
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step) {
          const alt = ((x * 7 + y * 13) % 11) - 5;
          ctx.fillStyle = alt > 0 ? rgba(material.accent, 0.16) : shift(material.color, alt * 2);
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
      break;
    }
    case 'slat': {
      const slats = 12;
      const w = size / slats;
      for (let i = 0; i < slats; i++) {
        const x0 = i * w;
        ctx.fillStyle = shift(material.color, (i % 3 - 1) * 5);
        ctx.fillRect(x0, 0, w * 0.74, size);
        ctx.fillStyle = material.accent;
        ctx.fillRect(x0 + w * 0.74, 0, w * 0.26, size);
      }
      break;
    }
    case 'brick':
    case 'subway': {
      const rows = material.pattern === 'brick' ? 8 : 6;
      const cols = material.pattern === 'brick' ? 4 : 3;
      const rh = size / rows;
      const cw = size / cols;
      ctx.fillStyle = material.accent;
      ctx.fillRect(0, 0, size, size);
      const gap = material.pattern === 'brick' ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset;
          const y = r * rh;
          ctx.fillStyle = shift(material.color, (((r * 5 + c * 3) % 5) - 2) * (material.pattern === 'brick' ? 6 : 2));
          ctx.fillRect(x + gap / 2, y + gap / 2, cw - gap, rh - gap);
        }
      }
      break;
    }
    case 'stone': {
      const rows = 10;
      const rh = size / rows;
      for (let r = 0; r < rows; r++) {
        let x = 0;
        let idx = r * 7;
        while (x < size) {
          const w = 36 + ((idx * 29) % 54);
          ctx.fillStyle = shift(material.color, ((idx % 5) - 2) * 8);
          ctx.fillRect(x + 1, r * rh + 1, Math.min(w, size - x) - 2, rh - 2);
          ctx.strokeStyle = rgba(material.accent, 0.55);
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 0.5, r * rh + 0.5, Math.min(w, size - x) - 1, rh - 1);
          x += w;
          idx++;
        }
      }
      break;
    }
    case 'boiserie': {
      const pad = 22;
      ctx.strokeStyle = material.accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.strokeRect(pad + 5, pad + 5, size - (pad + 5) * 2, size - (pad + 5) * 2);
      break;
    }
  }

  return canvas;
}

export function getMaterialCanvas(material: MaterialOption): HTMLCanvasElement | null {
  let canvas = canvasCache.get(material.id) ?? null;
  if (!canvas) {
    canvas = drawMaterialCanvas(material);
    if (canvas) canvasCache.set(material.id, canvas);
  }
  return canvas;
}

export function getMaterialDataUrl(material: MaterialOption): string | null {
  const cached = dataUrlCache.get(material.id);
  if (cached) return cached;
  const canvas = getMaterialCanvas(material);
  if (!canvas) return null;
  try {
    const url = canvas.toDataURL('image/png');
    if (url && url.startsWith('data:image/')) {
      dataUrlCache.set(material.id, url);
      return url;
    }
  } catch {
    return null;
  }
  return null;
}
