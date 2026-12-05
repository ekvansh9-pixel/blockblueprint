import { isDarkColor } from './color';
import type { BlueprintResult } from './imageProcessor';

export interface RenderBlueprintOptions {
  cellSize: number;
  showGrid: boolean;
  showCoordinates?: boolean;
  previewBackground: 'light' | 'dark';
  blockStyle: 'shaded' | 'flat';
  hoverCoord?: { x: number; y: number } | null;
  selectedCoord?: { x: number; y: number } | null;
}

export function renderBlueprintToCanvas(
  canvas: HTMLCanvasElement,
  blueprint: BlueprintResult,
  options: RenderBlueprintOptions
): void {
  const { width, height, grid } = blueprint;
  const cell = Math.max(2, options.cellSize);
  const pad = options.showCoordinates ? Math.max(20, Math.min(36, Math.round(cell * 1.4))) : 0;

  const canvasW = width * cell + pad;
  const canvasH = height * cell + pad;

  if (canvas.width !== canvasW) canvas.width = canvasW;
  if (canvas.height !== canvasH) canvas.height = canvasH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isDarkBg = options.previewBackground === 'dark';
  const bgEven = isDarkBg ? '#1D211F' : '#F4F3EE';
  const bgOdd = isDarkBg ? '#242926' : '#E9E7E0';
  const rulerBg = isDarkBg ? '#141715' : '#FAF9F5';
  const rulerText = isDarkBg ? '#9CA39E' : '#525754';

  ctx.clearRect(0, 0, canvasW, canvasH);

  if (pad > 0) {
    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, 0, canvasW, pad);
    ctx.fillRect(0, 0, pad, canvasH);
  }

  // Draw blocks & air checkerboard
  for (let y = 0; y < height; y++) {
    const py = pad + y * cell;
    for (let x = 0; x < width; x++) {
      const px = pad + x * cell;
      const block = grid[y * width + x];

      if (!block) {
        ctx.fillStyle = (x + y) % 2 === 0 ? bgEven : bgOdd;
        ctx.fillRect(px, py, cell, cell);
        continue;
      }

      ctx.fillStyle = block.hex;
      ctx.fillRect(px, py, cell, cell);

      if (options.blockStyle === 'shaded' && cell >= 6) {
        const bevel = Math.max(1, Math.floor(cell * 0.12));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(px, py, cell, bevel);
        ctx.fillRect(px, py, bevel, cell);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(px, py + cell - bevel, cell, bevel);
        ctx.fillRect(px + cell - bevel, py, bevel, cell);
      }
    }
  }

  // Grid overlay
  if (options.showGrid && cell >= 4) {
    ctx.lineWidth = 1;
    const minorColor = isDarkBg ? 'rgba(255,255,255,0.12)' : 'rgba(20,24,22,0.14)';
    const majorColor = isDarkBg ? 'rgba(116, 214, 128, 0.45)' : 'rgba(46, 125, 50, 0.42)';

    ctx.beginPath();
    ctx.strokeStyle = minorColor;
    for (let x = 0; x <= width; x++) {
      if (x % 16 === 0) continue;
      const pos = pad + x * cell + 0.5;
      ctx.moveTo(pos, pad);
      ctx.lineTo(pos, canvasH);
    }
    for (let y = 0; y <= height; y++) {
      if (y % 16 === 0) continue;
      const pos = pad + y * cell + 0.5;
      ctx.moveTo(pad, pos);
      ctx.lineTo(canvasW, pos);
    }
    ctx.stroke();

    // 16-block chunk lines
    ctx.beginPath();
    ctx.strokeStyle = majorColor;
    ctx.lineWidth = cell >= 12 ? 1.5 : 1;
    for (let x = 0; x <= width; x += 16) {
      const pos = pad + x * cell + 0.5;
      ctx.moveTo(pos, pad);
      ctx.lineTo(pos, canvasH);
    }
    for (let y = 0; y <= height; y += 16) {
      const pos = pad + y * cell + 0.5;
      ctx.moveTo(pad, pos);
      ctx.lineTo(canvasW, pos);
    }
    ctx.stroke();
  }

  // Optional coordinate markers
  if (pad > 0) {
    const step = width > 96 || height > 96 ? 16 : 8;
    ctx.fillStyle = rulerText;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let x = 0; x < width; x += step) {
      ctx.fillText(String(x + 1), pad + x * cell + cell / 2, pad / 2);
    }
    for (let y = 0; y < height; y += step) {
      ctx.fillText(String(y + 1), pad / 2, pad + y * cell + cell / 2);
    }
  }

  // Highlight hovered or selected cell
  const drawHighlight = (coord: { x: number; y: number }, isSelected: boolean) => {
    if (coord.x < 0 || coord.x >= width || coord.y < 0 || coord.y >= height) return;
    const block = grid[coord.y * width + coord.x];
    const px = pad + coord.x * cell;
    const py = pad + coord.y * cell;
    const darkCell = block ? isDarkColor(block.rgb.r, block.rgb.g, block.rgb.b) : isDarkBg;

    ctx.save();
    ctx.strokeStyle = isSelected ? '#2E7D32' : darkCell ? '#FFFFFF' : '#111111';
    ctx.lineWidth = isSelected ? Math.max(2, cell * 0.14) : Math.max(1.5, cell * 0.1);
    ctx.strokeRect(px + 1, py + 1, Math.max(1, cell - 2), Math.max(1, cell - 2));
    if (isSelected) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 3, py + 3, Math.max(1, cell - 6), Math.max(1, cell - 6));
    }
    ctx.restore();
  };

  if (options.hoverCoord) drawHighlight(options.hoverCoord, false);
  if (options.selectedCoord) drawHighlight(options.selectedCoord, true);
}
