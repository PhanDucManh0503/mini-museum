import * as THREE from "three";
import type { Lang } from "@/lib/i18n/lang";
import { COLORS, type RoomPalette } from "@/components/gallery-3d/palettes";

/** Textures drawn on a canvas: light glows, the view through a doorway, the listen button and wall lettering. */

/** A soft round glow (white centre fading to transparent), shared by every fake light. */
let glowTextureCache: THREE.CanvasTexture | null = null;
export function glowTexture(): THREE.CanvasTexture {
  if (glowTextureCache) return glowTextureCache;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTextureCache = new THREE.CanvasTexture(canvas);
  return glowTextureCache;
}

/** Canvas size of the view through a doorway; about the doorways' proportions. */
export const VISTA_W = 256;
export const VISTA_H = 364;

/**
 * The room behind a doorway, drawn in one-point perspective: its floor, side walls and ceiling running to an
 * end wall in its accent colour. Returns the texture and where (in canvas pixels) its main work hangs.
 */
export function vistaTexture(
  p: RoomPalette,
  toLobby: boolean,
): { texture: THREE.CanvasTexture; art: { cx: number; cy: number; maxW: number } } {
  const canvas = document.createElement("canvas");
  canvas.width = VISTA_W;
  canvas.height = VISTA_H;
  const ctx = canvas.getContext("2d")!;
  const fw = 136;
  const fh = fw * (toLobby ? 7 / 13 : 5.2 / 10);
  const eye = 1.6 / (toLobby ? 7 : 5.2);
  const vy = VISTA_H * 0.55;
  const left = (VISTA_W - fw) / 2;
  const right = left + fw;
  const top = vy - fh * (1 - eye);
  const bottom = top + fh;

  const quad = (pts: [number, number][], fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    for (const pt of pts.slice(1)) ctx.lineTo(...pt);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  quad([[0, 0], [VISTA_W, 0], [right, top], [left, top]], p.ceiling);
  quad([[0, VISTA_H], [VISTA_W, VISTA_H], [right, bottom], [left, bottom]], p.floor);
  quad([[0, 0], [left, top], [left, bottom], [0, VISTA_H]], p.wall);
  quad([[VISTA_W, 0], [right, top], [right, bottom], [VISTA_W, VISTA_H]], p.wall);
  // The far side walls are darker than the near ones.
  ctx.globalAlpha = 0.18;
  quad([[VISTA_W, 0], [right, top], [right, bottom], [VISTA_W, VISTA_H]], "#000");
  ctx.globalAlpha = 1;
  quad([[left, top], [right, top], [right, bottom], [left, bottom]], p.accent);
  // Skylight down the middle of the ceiling.
  const sw = 0.2;
  quad(
    [
      [VISTA_W * (0.5 - sw), 0],
      [VISTA_W * (0.5 + sw), 0],
      [VISTA_W / 2 + fw * sw, top - 6],
      [VISTA_W / 2 - fw * sw, top - 6],
    ],
    p.laylight,
  );
  // Floor boards (or tile joints) running toward the end wall.
  ctx.strokeStyle = p.floorLine;
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    ctx.beginPath();
    ctx.moveTo(VISTA_W * t, VISTA_H);
    ctx.lineTo(left + fw * t, bottom);
    ctx.stroke();
  }
  // Light falling off toward the doorway's edges.
  const shade = ctx.createRadialGradient(VISTA_W / 2, vy, 20, VISTA_W / 2, vy, VISTA_H * 0.7);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VISTA_W, VISTA_H);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, art: { cx: VISTA_W / 2, cy: top + fh * 0.55, maxW: fw * 0.42 } };
}

const ACCENT = "#9a3b2e";
const listenTextures: Partial<Record<string, THREE.CanvasTexture>> = {};

/** The speaker button's face: "🔈 Nghe", or "■ Dừng" while playing. Textures shared by every painting. */
export function listenTexture(playing: boolean, lang: Lang): THREE.CanvasTexture {
  const key = `${playing ? "playing" : "idle"}-${lang}`;
  const cached = listenTextures[key];
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 340;
  canvas.height = 130;
  const ctx = canvas.getContext("2d")!;
  const fg = playing ? "#ffffff" : ACCENT;
  ctx.fillStyle = playing ? ACCENT : COLORS.plaque;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(4, 4, 332, 122, 61);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.strokeStyle = fg;
  if (playing) {
    ctx.fillRect(58, 43, 44, 44);
  } else {
    // Speaker: box and cone, then two sound waves.
    ctx.beginPath();
    ctx.moveTo(44, 50);
    ctx.lineTo(62, 50);
    ctx.lineTo(86, 30);
    ctx.lineTo(86, 100);
    ctx.lineTo(62, 80);
    ctx.lineTo(44, 80);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const r of [18, 34]) {
      ctx.beginPath();
      ctx.arc(88, 65, r, -Math.PI / 4, Math.PI / 4);
      ctx.stroke();
    }
  }
  ctx.font = "700 50px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  const label = lang === "en" ? (playing ? "Stop" : "Listen") : playing ? "Dừng" : "Nghe";
  ctx.fillText(label, 146, 68, 180);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  listenTextures[key] = texture;
  return texture;
}

type TextLine = { text: string; font: string; color: string; gap: number; wrap?: number };

/** Draws a few centred lines of text onto a canvas, for wall labels, signs and wall lettering. */
export function textTexture(
  width: number,
  height: number,
  background: string | null,
  lines: TextLine[],
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  // No background: lettering straight on the wall.
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const rows: { text: string; font: string; color: string; size: number; gapAfter: number }[] = [];
  for (const line of lines) {
    ctx.font = line.font;
    const size = Number(/(\d+)px/.exec(line.font)?.[1] ?? 32);
    const wrapped = line.wrap ? wrapText(ctx, line.text, line.wrap) : [line.text];
    wrapped.forEach((text, i) =>
      rows.push({ text, font: line.font, color: line.color, size, gapAfter: i === wrapped.length - 1 ? line.gap : 6 }),
    );
  }
  const total = rows.reduce((sum, r) => sum + r.size * 1.15 + r.gapAfter, 0);
  let y = (height - total) / 2;
  for (const r of rows) {
    ctx.font = r.font;
    ctx.fillStyle = r.color;
    // Long names are squeezed to fit rather than cut off.
    ctx.fillText(r.text, width / 2, y, width * 0.92);
    y += r.size * 1.15 + r.gapAfter;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}
