export interface ExamplePreset {
  id: string;
  title: string;
  subtitle: string;
  recommendedWidth: number;
  recommendedPalette: string;
  dithering: boolean;
  outlineMode: boolean;
  transparentHandling: 'air' | 'white';
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

export const EXAMPLE_PRESETS: ExamplePreset[] = [
  {
    id: 'emerald-creeper',
    title: 'Pixel Emblem (32×32)',
    subtitle: 'Crisp retro crest with shaded greens & dark border',
    recommendedWidth: 32,
    recommendedPalette: 'wool-concrete',
    dithering: false,
    outlineMode: false,
    transparentHandling: 'white',
    draw: (ctx, w, h) => {
      // Background soft off-white
      ctx.fillStyle = '#E8EFE6';
      ctx.fillRect(0, 0, w, h);

      // Border frame
      ctx.fillStyle = '#1D331E';
      ctx.fillRect(4, 4, w - 8, h - 8);

      // Pixel face gradient blocks
      const greens = ['#4A9D4E', '#3B873E', '#5EB861', '#2E7D32'];
      for (let y = 6; y < h - 6; y++) {
        for (let x = 6; x < w - 6; x++) {
          const noise = ((x * 7 + y * 13) % 4);
          ctx.fillStyle = greens[noise];
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Classic face cutouts
      ctx.fillStyle = '#101411';
      // Eyes
      ctx.fillRect(9, 10, 5, 5);
      ctx.fillRect(18, 10, 5, 5);
      // Nose/mouth
      ctx.fillRect(13, 15, 6, 4);
      ctx.fillRect(11, 18, 10, 5);
      ctx.fillRect(11, 22, 3, 4);
      ctx.fillRect(18, 22, 3, 4);
    },
  },
  {
    id: 'alpine-sunset',
    title: 'Alpine Sunset (64×48)',
    subtitle: 'Gradient sky & lake reflection ideal for dithering',
    recommendedWidth: 64,
    recommendedPalette: 'full-builder',
    dithering: true,
    outlineMode: false,
    transparentHandling: 'white',
    draw: (ctx, w, h) => {
      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      sky.addColorStop(0, '#27316B');
      sky.addColorStop(0.45, '#A94464');
      sky.addColorStop(0.8, '#EE8A31');
      sky.addColorStop(1, '#F7D056');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.65);

      // Sun
      ctx.fillStyle = '#FFF3B0';
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.44, w * 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Distant mountains
      ctx.fillStyle = '#4A3959';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.65);
      ctx.lineTo(w * 0.22, h * 0.36);
      ctx.lineTo(w * 0.42, h * 0.56);
      ctx.lineTo(w * 0.72, h * 0.28);
      ctx.lineTo(w, h * 0.6);
      ctx.lineTo(w, h * 0.65);
      ctx.closePath();
      ctx.fill();

      // Foreground pine ridge
      ctx.fillStyle = '#1E2A26';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.65);
      ctx.lineTo(w * 0.18, h * 0.5);
      ctx.lineTo(w * 0.35, h * 0.62);
      ctx.lineTo(w * 0.62, h * 0.48);
      ctx.lineTo(w * 0.88, h * 0.58);
      ctx.lineTo(w, h * 0.52);
      ctx.lineTo(w, h * 0.65);
      ctx.closePath();
      ctx.fill();

      // Lake reflection
      const water = ctx.createLinearGradient(0, h * 0.65, 0, h);
      water.addColorStop(0, '#2C4975');
      water.addColorStop(1, '#14223B');
      ctx.fillStyle = water;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);

      ctx.fillStyle = 'rgba(247, 208, 86, 0.6)';
      ctx.fillRect(w * 0.44, h * 0.67, w * 0.16, 2);
      ctx.fillRect(w * 0.46, h * 0.73, w * 0.12, 2);
      ctx.fillRect(w * 0.48, h * 0.79, w * 0.08, 2);
    },
  },
  {
    id: 'knight-shield',
    title: 'Knight Shield Sprite (36×36)',
    subtitle: 'Transparent background sprite for Outline Mode',
    recommendedWidth: 36,
    recommendedPalette: 'standard-survival',
    dithering: false,
    outlineMode: true,
    transparentHandling: 'air',
    draw: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      // Shield outer body
      ctx.fillStyle = '#8F969A';
      ctx.beginPath();
      ctx.moveTo(6, 5);
      ctx.lineTo(w - 6, 5);
      ctx.lineTo(w - 6, h * 0.58);
      ctx.quadraticCurveTo(w / 2, h - 3, w / 2, h - 3);
      ctx.quadraticCurveTo(w / 2, h - 3, 6, h * 0.58);
      ctx.closePath();
      ctx.fill();

      // Inner shield halves
      ctx.fillStyle = '#23599A';
      ctx.fillRect(9, 8, w / 2 - 9, h * 0.44);
      ctx.fillStyle = '#A82E29';
      ctx.fillRect(w / 2, 8, w / 2 - 9, h * 0.44);

      // Gold cross
      ctx.fillStyle = '#F2C133';
      ctx.fillRect(w / 2 - 2, 8, 4, h * 0.65);
      ctx.fillRect(9, h * 0.33, w - 18, 4);
    },
  },
];

export async function createExampleImageSource(preset: ExamplePreset): Promise<{
  canvas: HTMLCanvasElement;
  previewDataUrl: string;
  width: number;
  height: number;
}> {
  const scale = 8;
  const w = preset.recommendedWidth * scale;
  const h = (preset.id === 'alpine-sunset' ? 48 : preset.recommendedWidth) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(scale, scale);
    preset.draw(ctx, preset.recommendedWidth, preset.id === 'alpine-sunset' ? 48 : preset.recommendedWidth);
    ctx.restore();
  }
  return {
    canvas,
    previewDataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}
