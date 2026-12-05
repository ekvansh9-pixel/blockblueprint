export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface LAB {
  L: number;
  a: number;
  b: number;
}

export function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return Math.round(value);
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Precomputed LUT for sRGB -> linear conversion to accelerate large image processing
const SRGB_TO_LINEAR_LUT = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  SRGB_TO_LINEAR_LUT[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Convert sRGB (0-255) to CIE L*a*b* using D65 white point.
 */
export function srgbToLab(r: number, g: number, b: number): LAB {
  const rl = SRGB_TO_LINEAR_LUT[clampByte(r)];
  const gl = SRGB_TO_LINEAR_LUT[clampByte(g)];
  const bl = SRGB_TO_LINEAR_LUT[clampByte(b)];

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function rgbDistanceSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

export function labDistanceSq(lab1: LAB, lab2: LAB): number {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return dL * dL + da * da + db * db;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const rl = SRGB_TO_LINEAR_LUT[clampByte(r)];
  const gl = SRGB_TO_LINEAR_LUT[clampByte(g)];
  const bl = SRGB_TO_LINEAR_LUT[clampByte(b)];
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

export function isDarkColor(r: number, g: number, b: number): boolean {
  return relativeLuminance(r, g, b) < 0.22;
}

/**
 * Median-cut color quantization for simplifying sampled grid pixels when
 * Color Simplification or Quality < 100% is used.
 */
export function simplifyPixelColors(
  rgb: Float32Array,
  alphaMask: Uint8Array,
  targetBucketCount: number
): void {
  const pixelCount = alphaMask.length;
  const opaqueIndices: number[] = [];
  for (let i = 0; i < pixelCount; i++) {
    if (alphaMask[i] === 1) {
      opaqueIndices.push(i);
    }
  }
  if (opaqueIndices.length <= targetBucketCount || targetBucketCount < 2) {
    return;
  }

  const boxes: number[][] = [opaqueIndices];

  while (boxes.length < targetBucketCount) {
    let bestIdx = -1;
    let bestRange = -1;
    let bestChannel = 0;

    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (box.length < 2) continue;

      let minR = 255, maxR = 0;
      let minG = 255, maxG = 0;
      let minB = 255, maxB = 0;

      for (let k = 0; k < box.length; k++) {
        const p = box[k] * 3;
        const r = rgb[p];
        const g = rgb[p + 1];
        const bl = rgb[p + 2];
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
        if (bl < minB) minB = bl;
        if (bl > maxB) maxB = bl;
      }

      const rangeR = maxR - minR;
      const rangeG = maxG - minG;
      const rangeB = maxB - minB;
      const maxC = Math.max(rangeR, rangeG, rangeB);
      if (maxC > bestRange) {
        bestRange = maxC;
        bestIdx = b;
        bestChannel = maxC === rangeR ? 0 : maxC === rangeG ? 1 : 2;
      }
    }

    if (bestIdx === -1 || bestRange < 4) break;

    const targetBox = boxes[bestIdx];
    targetBox.sort((a, b) => rgb[a * 3 + bestChannel] - rgb[b * 3 + bestChannel]);

    // Split at the largest gap near the middle if a clear color boundary exists,
    // otherwise fall back to median index.
    let splitIdx = Math.floor(targetBox.length / 2);
    let maxGap = -1;
    const searchStart = Math.max(1, Math.floor(targetBox.length * 0.2));
    const searchEnd = Math.min(targetBox.length - 1, Math.ceil(targetBox.length * 0.8));
    for (let k = searchStart; k <= searchEnd; k++) {
      const gap =
        rgb[targetBox[k] * 3 + bestChannel] - rgb[targetBox[k - 1] * 3 + bestChannel];
      if (gap > maxGap) {
        maxGap = gap;
        splitIdx = k;
      }
    }

    const left = targetBox.slice(0, splitIdx);
    const right = targetBox.slice(splitIdx);
    boxes.splice(bestIdx, 1, left, right);
  }

  for (const box of boxes) {
    if (box.length === 0) continue;
    let sumR = 0, sumG = 0, sumB = 0;
    for (const idx of box) {
      const p = idx * 3;
      sumR += rgb[p];
      sumG += rgb[p + 1];
      sumB += rgb[p + 2];
    }
    const avgR = sumR / box.length;
    const avgG = sumG / box.length;
    const avgB = sumB / box.length;
    for (const idx of box) {
      const p = idx * 3;
      rgb[p] = avgR;
      rgb[p + 1] = avgG;
      rgb[p + 2] = avgB;
    }
  }
}
