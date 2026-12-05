import type { BlueprintResult } from './imageProcessor';
import type { BlockMaterial } from './palettes';

export type OriginMode = 'bottom-left' | 'top-left';

export interface StepBlockCell {
  /** 0-based column index (0 .. width-1) */
  col: number;
  /** 0-based top-down image row index (0 .. height-1) */
  imageRow: number;
  /** 1-based horizontal coordinate X (1 .. width) */
  x: number;
  /** Coordinate Y according to selected originMode (1 .. height) */
  y: number;
  /** 1-based depth coordinate Z (1 .. thickness) */
  z: number;
  /** 1-based bottom-up construction step number (1 = bottom row, height = top row) */
  stepNumber: number;
  /** Linear index in blueprint.grid */
  gridIndex: number;
  block: BlockMaterial | null;
}

export interface StepRunGroup {
  block: BlockMaterial | null;
  count: number;
  startX: number;
  endX: number;
}

export interface StepMaterialRow {
  block: BlockMaterial;
  stepCount: number;
  remainingCount: number;
  totalCount: number;
}

export interface SavedBuildProgress {
  version: 1;
  fingerprint: string;
  width: number;
  height: number;
  currentStep: number;
  completedSteps: number[];
  completedGridIndices: number[];
  originMode: OriginMode;
  updatedAt: string;
}

export function getBlueprintFingerprint(blueprint: BlueprintResult): string {
  // FNV-1a 32-bit hash over dimensions, palette, and block IDs
  let hash = 0x811c9dc5;
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  feed(`${blueprint.width}x${blueprint.height}:${blueprint.paletteId}:`);
  for (let i = 0; i < blueprint.grid.length; i++) {
    feed(blueprint.grid[i]?.id ?? '_');
    feed(',');
  }
  return `bb_${blueprint.width}x${blueprint.height}_${(hash >>> 0).toString(16)}`;
}

/**
 * Convert a 1-based bottom-up construction step (1 = bottom row) to 0-based top-down image row index.
 */
export function stepToImageRow(stepNumber: number, height: number): number {
  const clamped = Math.max(1, Math.min(height, Math.round(stepNumber)));
  return height - clamped;
}

/**
 * Convert a 0-based top-down image row index to 1-based bottom-up construction step number.
 */
export function imageRowToStep(imageRow: number, height: number): number {
  return Math.max(1, Math.min(height, height - imageRow));
}

/**
 * Compute displayed Y coordinate matching the user's selected origin mode.
 */
export function getDisplayY(
  imageRow: number,
  height: number,
  originMode: OriginMode
): number {
  return originMode === 'bottom-left' ? height - imageRow : imageRow + 1;
}

export function getRowCells(
  blueprint: BlueprintResult,
  stepNumber: number,
  zDepth: number,
  originMode: OriginMode
): StepBlockCell[] {
  const { width, height, grid } = blueprint;
  const imageRow = stepToImageRow(stepNumber, height);
  const y = getDisplayY(imageRow, height, originMode);
  const cells: StepBlockCell[] = [];

  for (let col = 0; col < width; col++) {
    const gridIndex = imageRow * width + col;
    cells.push({
      col,
      imageRow,
      x: col + 1,
      y,
      z: zDepth,
      stepNumber,
      gridIndex,
      block: grid[gridIndex] ?? null,
    });
  }
  return cells;
}

export function computeRowRuns(cells: StepBlockCell[]): StepRunGroup[] {
  const groups: StepRunGroup[] = [];
  for (const cell of cells) {
    const last = groups[groups.length - 1];
    if (
      last &&
      ((last.block === null && cell.block === null) ||
        (last.block !== null && cell.block !== null && last.block.id === cell.block.id))
    ) {
      last.count++;
      last.endX = cell.x;
    } else {
      groups.push({
        block: cell.block,
        count: 1,
        startX: cell.x,
        endX: cell.x,
      });
    }
  }
  return groups;
}

/**
 * Calculate per-material quantities for the current step, remaining incomplete blocks,
 * and total blueprint blocks (optionally scaled by depth thickness).
 */
export function calculateStepMaterials(
  blueprint: BlueprintResult,
  currentStep: number,
  completedGridSet: Set<number>,
  thickness: number = 1
): StepMaterialRow[] {
  const { width, height, grid } = blueprint;
  const currentImageRow = stepToImageRow(currentStep, height);

  const map = new Map<
    string,
    { block: BlockMaterial; stepCount: number; remainingCount: number; totalCount: number }
  >();

  for (let gy = 0; gy < height; gy++) {
    for (let x = 0; x < width; x++) {
      const idx = gy * width + x;
      const block = grid[idx];
      if (!block) continue;

      let entry = map.get(block.id);
      if (!entry) {
        entry = { block, stepCount: 0, remainingCount: 0, totalCount: 0 };
        map.set(block.id, entry);
      }

      entry.totalCount += thickness;
      if (gy === currentImageRow) {
        entry.stepCount += 1;
      }
      if (!completedGridSet.has(idx)) {
        entry.remainingCount += thickness;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.stepCount !== a.stepCount) return b.stepCount - a.stepCount;
    return b.totalCount - a.totalCount;
  });
}

export function loadProgressFromStorage(fingerprint: string): SavedBuildProgress | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`bb_progress_${fingerprint}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedBuildProgress;
    if (
      parsed &&
      parsed.version === 1 &&
      parsed.fingerprint === fingerprint &&
      Array.isArray(parsed.completedSteps) &&
      Array.isArray(parsed.completedGridIndices)
    ) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export function saveProgressToStorage(progress: SavedBuildProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `bb_progress_${progress.fingerprint}`,
      JSON.stringify(progress)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function clearProgressFromStorage(fingerprint: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`bb_progress_${fingerprint}`);
  } catch {
    // ignore
  }
}
