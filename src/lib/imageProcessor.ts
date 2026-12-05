import {
  clampByte,
  labDistanceSq,
  rgbDistanceSq,
  simplifyPixelColors,
  srgbToLab,
  hexToRgb,
} from './color';
import { calculateMaterials, type MaterialSummary } from './materials';
import { getPaletteById, type BlockMaterial } from './palettes';

export type ColorMatchingMethod = 'cielab' | 'rgb';
export type TransparentHandling = 'air' | 'white' | 'black' | 'custom';

export interface ConversionOptions {
  width: number;
  height: number;
  paletteId: string;
  matchingMethod: ColorMatchingMethod;
  dithering: boolean;
  ditherStrength: number; // 0 to 1
  quality: number; // 10 to 100 (controls color simplification vs fidelity)
  colorSimplification: number; // 0 (none) to 100 (strong grouping)
  transparentHandling: TransparentHandling;
  customBgHex: string;
  outlineMode: boolean;
}

export interface BlueprintResult {
  width: number;
  height: number;
  paletteId: string;
  grid: (BlockMaterial | null)[];
  materials: MaterialSummary;
  processingMs: number;
}

export interface LoadedImageInfo {
  bitmap: ImageBitmap;
  width: number;
  height: number;
  name: string;
  fileSize: number;
  mimeType: string;
  previewDataUrl: string;
}

export const SUPPORTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
export const ABSOLUTE_MAX_DIMENSION = 512;

export function validateImageFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const hasValidExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  if (!SUPPORTED_MIME_TYPES.has(file.type) && !hasValidExt) {
    return 'Unsupported file format. Please upload a JPG, PNG, or WebP image.';
  }
  if (file.size === 0) {
    return 'The selected file is empty.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Image exceeds the 25 MB browser processing limit. Please choose a smaller file.';
  }
  return null;
}

export async function loadImageFromFile(file: File): Promise<LoadedImageInfo> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const bitmap = await createImageBitmap(file);
  // Create a memory-safe bounded preview DataURL for original-vs-blueprint comparison
  const maxPreviewDim = 1024;
  const scale = Math.min(1, maxPreviewDim / Math.max(bitmap.width, bitmap.height));
  const pw = Math.max(1, Math.round(bitmap.width * scale));
  const ph = Math.max(1, Math.round(bitmap.height * scale));

  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = pw;
  previewCanvas.height = ph;
  const pCtx = previewCanvas.getContext('2d');
  if (!pCtx) {
    bitmap.close();
    throw new Error('Could not initialize 2D canvas context.');
  }
  pCtx.drawImage(bitmap, 0, 0, pw, ph);
  const previewDataUrl = previewCanvas.toDataURL('image/png');

  return {
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
    name: file.name || 'pasted-image.png',
    fileSize: file.size,
    mimeType: file.type || 'image/png',
    previewDataUrl,
  };
}

function findNearestBlock(
  r: number,
  g: number,
  b: number,
  blocks: BlockMaterial[],
  method: ColorMatchingMethod
): BlockMaterial {
  let best = blocks[0];
  let bestDist = Infinity;

  if (method === 'rgb') {
    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      const dist = rgbDistanceSq(r, g, b, blk.rgb.r, blk.rgb.g, blk.rgb.b);
      if (dist < bestDist) {
        bestDist = dist;
        best = blk;
      }
    }
    return best;
  }

  const lab = srgbToLab(r, g, b);
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const dist = labDistanceSq(lab, blk.lab);
    if (dist < bestDist) {
      bestDist = dist;
      best = blk;
    }
  }
  return best;
}

/**
 * Sample grid cell colors cleanly using step-downsampling when the source image
 * is much larger than the target block grid, preventing aliasing artifacts.
 */
function sampleImageToGrid(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number
): Uint8ClampedArray {
  // Progressive downscale if source is > 2x larger than target for crisp area averaging
  let currentSource: CanvasImageSource = source;
  let cw = srcW;
  let ch = srcH;
  const tempCanvases: HTMLCanvasElement[] = [];

  while (cw > targetW * 2 && ch > targetH * 2) {
    const nextW = Math.max(targetW, Math.floor(cw / 2));
    const nextH = Math.max(targetH, Math.floor(ch / 2));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const sCtx = stepCanvas.getContext('2d');
    if (!sCtx) break;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(currentSource, 0, 0, nextW, nextH);
    tempCanvases.push(stepCanvas);
    currentSource = stepCanvas;
    cw = nextW;
    ch = nextH;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetW;
  finalCanvas.height = targetH;
  const ctx = finalCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Failed to create canvas sampling context.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(currentSource, 0, 0, targetW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  // Release temporary canvas references
  for (const tc of tempCanvases) {
    tc.width = 0;
    tc.height = 0;
  }
  finalCanvas.width = 0;
  finalCanvas.height = 0;

  return imageData.data;
}

const yieldFrame = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });

/**
 * Convert an image source (ImageBitmap, HTMLCanvasElement, or HTMLImageElement)
 * into a Minecraft-inspired block blueprint asynchronously without blocking UI.
 */
export async function processImageToBlueprint(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  options: ConversionOptions,
  onProgress?: (percent: number) => void
): Promise<BlueprintResult> {
  const start = performance.now();
  const width = Math.max(4, Math.min(ABSOLUTE_MAX_DIMENSION, Math.round(options.width)));
  const height = Math.max(4, Math.min(ABSOLUTE_MAX_DIMENSION, Math.round(options.height)));

  const palette = getPaletteById(options.paletteId);
  const blocks = palette.blocks;
  if (blocks.length === 0) {
    throw new Error('Selected palette contains no blocks.');
  }

  onProgress?.(10);
  const sampled = sampleImageToGrid(source, srcWidth, srcHeight, width, height);
  const totalPixels = width * height;

  const rgbWork = new Float32Array(totalPixels * 3);
  const alphaMask = new Uint8Array(totalPixels);

  let fillRgb = { r: 255, g: 255, b: 255 };
  if (options.transparentHandling === 'black') {
    fillRgb = { r: 12, g: 14, b: 18 };
  } else if (options.transparentHandling === 'custom') {
    fillRgb = hexToRgb(options.customBgHex || '#FFFFFF');
  }

  for (let i = 0; i < totalPixels; i++) {
    const srcIdx = i * 4;
    const r = sampled[srcIdx];
    const g = sampled[srcIdx + 1];
    const b = sampled[srcIdx + 2];
    const a = sampled[srcIdx + 3];

    if (a < 128) {
      if (options.transparentHandling === 'air') {
        alphaMask[i] = 0;
        continue;
      }
      // Alpha-blend transparent pixels onto chosen fill color
      const alphaNorm = a / 255;
      rgbWork[i * 3] = r * alphaNorm + fillRgb.r * (1 - alphaNorm);
      rgbWork[i * 3 + 1] = g * alphaNorm + fillRgb.g * (1 - alphaNorm);
      rgbWork[i * 3 + 2] = b * alphaNorm + fillRgb.b * (1 - alphaNorm);
      alphaMask[i] = 1;
    } else {
      rgbWork[i * 3] = r;
      rgbWork[i * 3 + 1] = g;
      rgbWork[i * 3 + 2] = b;
      alphaMask[i] = 1;
    }
  }

  onProgress?.(30);

  // Quality slider (10..100) + Color Simplification (0..100) determine whether we
  // pre-quantize the image into fewer color buckets to simplify block types.
  const combinedSimplicity = Math.max(
    options.colorSimplification,
    Math.max(0, 100 - options.quality)
  );

  if (combinedSimplicity > 8) {
    // Map simplicity 9..100 -> bucket count from palette.length*1.5 down to 4
    const maxBuckets = Math.max(6, Math.round(blocks.length * 1.4));
    const minBuckets = 4;
    const t = Math.min(1, combinedSimplicity / 100);
    const targetBuckets = Math.max(
      minBuckets,
      Math.round(maxBuckets - t * (maxBuckets - minBuckets))
    );
    simplifyPixelColors(rgbWork, alphaMask, targetBuckets);
  }

  onProgress?.(45);

  const grid: (BlockMaterial | null)[] = new Array(totalPixels).fill(null);
  const useDither = options.dithering && options.ditherStrength > 0;
  const ditherFactor = Math.max(0, Math.min(1, options.ditherStrength));

  // Process rows with periodic frame yield so mobile UI remains responsive
  const chunkRows = totalPixels > 1500 ? 12 : height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (alphaMask[idx] === 0) {
        grid[idx] = null;
        continue;
      }

      const p = idx * 3;
      const oldR = clampByte(rgbWork[p]);
      const oldG = clampByte(rgbWork[p + 1]);
      const oldB = clampByte(rgbWork[p + 2]);

      const chosen = findNearestBlock(oldR, oldG, oldB, blocks, options.matchingMethod);
      grid[idx] = chosen;

      if (useDither) {
        const errR = (oldR - chosen.rgb.r) * ditherFactor;
        const errG = (oldG - chosen.rgb.g) * ditherFactor;
        const errB = (oldB - chosen.rgb.b) * ditherFactor;

        const distribute = (nx: number, ny: number, weight: number) => {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
          const nIdx = ny * width + nx;
          if (alphaMask[nIdx] === 0) return;
          const np = nIdx * 3;
          rgbWork[np] = clampByte(rgbWork[np] + errR * weight);
          rgbWork[np + 1] = clampByte(rgbWork[np + 1] + errG * weight);
          rgbWork[np + 2] = clampByte(rgbWork[np + 2] + errB * weight);
        };

        distribute(x + 1, y, 7 / 16);
        distribute(x - 1, y + 1, 3 / 16);
        distribute(x, y + 1, 5 / 16);
        distribute(x + 1, y + 1, 1 / 16);
      }
    }

    if (y > 0 && y % chunkRows === 0 && y < height - 1) {
      onProgress?.(45 + Math.round((y / height) * 45));
      await yieldFrame();
    }
  }

  // Optional Outline Mode: turns outer transparent-adjacent border blocks or
  // outermost sprite silhouette into the darkest block in the active palette.
  if (options.outlineMode) {
    let outlineBlock = blocks[0];
    let darkestL = Infinity;
    for (const blk of blocks) {
      if (blk.lab.L < darkestL) {
        darkestL = blk.lab.L;
        outlineBlock = blk;
      }
    }

    const outlineTargets: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (grid[idx] === null) continue;
        const isEdge =
          x === 0 ||
          y === 0 ||
          x === width - 1 ||
          y === height - 1 ||
          grid[idx - 1] === null ||
          grid[idx + 1] === null ||
          grid[idx - width] === null ||
          grid[idx + width] === null;
        if (isEdge) {
          outlineTargets.push(idx);
        }
      }
    }
    for (const idx of outlineTargets) {
      grid[idx] = outlineBlock;
    }
  }

  onProgress?.(95);
  const materials = calculateMaterials(grid, width, height);
  onProgress?.(100);

  return {
    width,
    height,
    paletteId: palette.id,
    grid,
    materials,
    processingMs: Math.round(performance.now() - start),
  };
}
