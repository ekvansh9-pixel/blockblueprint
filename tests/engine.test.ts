import { describe, expect, it } from 'vitest';
import {
  hexToRgb,
  labDistanceSq,
  rgbDistanceSq,
  rgbToHex,
  simplifyPixelColors,
  srgbToLab,
} from '../src/lib/color';
import { calculateMaterials, formatStacks } from '../src/lib/materials';
import { ALL_BLOCKS, PALETTES, getPaletteById } from '../src/lib/palettes';
import { buildVoxelModel, getMaxAllowedThickness } from '../src/lib/voxel3d';
import {
  calculateStepMaterials,
  computeRowRuns,
  getBlueprintFingerprint,
  getDisplayY,
  getRowCells,
  stepToImageRow,
} from '../src/lib/buildSteps';

describe('Color math & conversions', () => {
  it('converts hex to rgb and back accurately', () => {
    expect(hexToRgb('#2E7D32')).toEqual({ r: 46, g: 125, b: 50 });
    expect(rgbToHex(46, 125, 50)).toBe('#2E7D32');
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
  });

  it('computes accurate CIELAB white and black anchors', () => {
    const white = srgbToLab(255, 255, 255);
    const black = srgbToLab(0, 0, 0);
    expect(white.L).toBeCloseTo(100, 1);
    expect(Math.abs(white.a)).toBeLessThan(0.5);
    expect(Math.abs(white.b)).toBeLessThan(0.5);
    expect(black.L).toBeCloseTo(0, 1);
  });

  it('orders perceptual distances meaningfully', () => {
    const red = srgbToLab(200, 30, 30);
    const darkRed = srgbToLab(140, 25, 25);
    const blue = srgbToLab(30, 50, 200);
    expect(labDistanceSq(red, darkRed)).toBeLessThan(labDistanceSq(red, blue));
    expect(rgbDistanceSq(200, 30, 30, 140, 25, 25)).toBeLessThan(
      rgbDistanceSq(200, 30, 30, 30, 50, 200)
    );
  });

  it('simplifies pixel colors into bounded buckets', () => {
    const rgb = new Float32Array([
      250, 10, 10,
      245, 12, 14,
      10, 240, 15,
      14, 235, 20,
      15, 20, 240,
      20, 25, 235,
    ]);
    const alphaMask = new Uint8Array([1, 1, 1, 1, 1, 1]);
    simplifyPixelColors(rgb, alphaMask, 3);
    expect(rgb[0]).toBeCloseTo(rgb[3], 1);
    expect(rgb[6]).toBeCloseTo(rgb[9], 1);
    expect(rgb[12]).toBeCloseTo(rgb[15], 1);
  });
});

describe('Palettes & materials', () => {
  it('defines valid unique block IDs and non-empty palettes', () => {
    const seen = new Set<string>();
    for (const block of ALL_BLOCKS) {
      expect(seen.has(block.id)).toBe(false);
      seen.add(block.id);
      expect(block.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(PALETTES.length).toBeGreaterThanOrEqual(5);
    for (const p of PALETTES) {
      expect(p.blocks.length).toBeGreaterThan(10);
    }
    expect(getPaletteById('nonexistent').id).toBe(PALETTES[0].id);
  });

  it('calculates material counts, stacks, and air cells accurately', () => {
    const red = ALL_BLOCKS.find((b) => b.id === 'red_concrete')!;
    const white = ALL_BLOCKS.find((b) => b.id === 'white_concrete')!;
    const grid = [
      ...Array(70).fill(red),
      ...Array(30).fill(white),
      ...Array(20).fill(null),
    ];
    const summary = calculateMaterials(grid, 12, 10);
    expect(summary.totalBlocks).toBe(100);
    expect(summary.airBlocks).toBe(20);
    expect(summary.uniqueMaterials).toBe(2);
    expect(summary.items[0].block.id).toBe('red_concrete');
    expect(summary.items[0].count).toBe(70);
    expect(summary.items[0].stacks).toBe(1);
    expect(summary.items[0].remainder).toBe(6);
    expect(summary.items[0].percentage).toBe(70);
    expect(formatStacks(64)).toBe('1 stack');
    expect(formatStacks(70)).toBe('1×64 + 6');
    expect(formatStacks(12)).toBe('12 blocks');
  });
});

describe('3D Voxel Model builder', () => {
  it('maps bottom row to y=0, extrudes thickness, and filters layers accurately', () => {
    const red = ALL_BLOCKS.find((b) => b.id === 'red_concrete')!;
    const blue = ALL_BLOCKS.find((b) => b.id === 'blue_concrete')!;
    // 2x2 image: top row = [red, null], bottom row = [blue, blue]
    const grid = [red, null, blue, blue];
    const blueprint = {
      width: 2,
      height: 2,
      paletteId: 'wool-concrete',
      grid,
      materials: calculateMaterials(grid, 2, 2),
      processingMs: 1,
    };

    const full = buildVoxelModel(blueprint, 3, 'y', 2, 'full');
    expect(full.totalModelBlocks).toBe(9);
    expect(full.visibleBlocks.length).toBe(9);
    // Bottom row (blue) should be at y=0, layer=1
    const layer1Blocks = full.visibleBlocks.filter((v) => v.layer === 1);
    expect(layer1Blocks.length).toBe(6);
    expect(layer1Blocks.every((v) => v.y === 0 && v.block.id === 'blue_concrete')).toBe(true);

    // Focus layer 2 (top row = red * 3 thickness)
    const focusTop = buildVoxelModel(blueprint, 3, 'y', 2, 'focus');
    expect(focusTop.visibleBlocks.length).toBe(3);
    expect(focusTop.selectedLayerBlockCount).toBe(3);
    expect(focusTop.selectedLayerMaterials[0].block.id).toBe('red_concrete');
    expect(focusTop.selectedLayerMaterials[0].count).toBe(3);

    // Safe max thickness guard on huge 128x128 full grid (16,384 blocks)
    const hugeBlueprint = {
      ...blueprint,
      width: 128,
      height: 128,
      materials: { ...blueprint.materials, totalBlocks: 16384 },
    };
    expect(getMaxAllowedThickness(hugeBlueprint)).toBe(10);
  });
});

describe('Build Step Mode engine', () => {
  it('computes bottom-up steps, origin Y coords, run groups, and remaining materials', () => {
    const red = ALL_BLOCKS.find((b) => b.id === 'red_concrete')!;
    const blue = ALL_BLOCKS.find((b) => b.id === 'blue_concrete')!;
    // 3x2 grid: top row [red, red, null], bottom row [blue, blue, red]
    const grid = [red, red, null, blue, blue, red];
    const blueprint = {
      width: 3,
      height: 2,
      paletteId: 'wool-concrete',
      grid,
      materials: calculateMaterials(grid, 3, 2),
      processingMs: 1,
    };

    expect(stepToImageRow(1, 2)).toBe(1);
    expect(stepToImageRow(2, 2)).toBe(0);
    expect(getDisplayY(1, 2, 'bottom-left')).toBe(1);
    expect(getDisplayY(1, 2, 'top-left')).toBe(2);

    const step1Cells = getRowCells(blueprint, 1, 1, 'bottom-left');
    expect(step1Cells.map((c) => c.x)).toEqual([1, 2, 3]);
    expect(step1Cells.every((c) => c.y === 1)).toBe(true);

    const runs = computeRowRuns(step1Cells);
    expect(runs.length).toBe(2);
    expect(runs[0].count).toBe(2);
    expect(runs[0].block?.id).toBe('blue_concrete');
    expect(runs[1].count).toBe(1);
    expect(runs[1].block?.id).toBe('red_concrete');

    const completed = new Set<number>([3, 4, 5]); // bottom row complete
    const mats = calculateStepMaterials(blueprint, 1, completed, 1);
    const redMat = mats.find((m) => m.block.id === 'red_concrete')!;
    const blueMat = mats.find((m) => m.block.id === 'blue_concrete')!;
    expect(redMat.stepCount).toBe(1);
    expect(redMat.remainingCount).toBe(2);
    expect(redMat.totalCount).toBe(3);
    expect(blueMat.remainingCount).toBe(0);

    expect(getBlueprintFingerprint(blueprint)).toMatch(/^bb_3x2_/);
  });
});
