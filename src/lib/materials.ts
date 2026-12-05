import type { BlockMaterial } from './palettes';

export interface MaterialRequirement {
  block: BlockMaterial;
  count: number;
  stacks: number;
  remainder: number;
  shulkerBoxes: number;
  percentage: number;
}

export interface MaterialSummary {
  totalBlocks: number;
  airBlocks: number;
  uniqueMaterials: number;
  totalStacks: number;
  items: MaterialRequirement[];
}

export function calculateMaterials(
  grid: (BlockMaterial | null)[],
  width: number,
  height: number
): MaterialSummary {
  const counts = new Map<string, { block: BlockMaterial; count: number }>();
  let totalBlocks = 0;
  let airBlocks = 0;

  const totalCells = width * height;
  for (let i = 0; i < totalCells; i++) {
    const cell = grid[i];
    if (!cell) {
      airBlocks++;
      continue;
    }
    totalBlocks++;
    const existing = counts.get(cell.id);
    if (existing) {
      existing.count++;
    } else {
      counts.set(cell.id, { block: cell, count: 1 });
    }
  }

  const items: MaterialRequirement[] = Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .map(({ block, count }) => {
      const stacks = Math.floor(count / 64);
      const remainder = count % 64;
      const shulkerBoxes = Number((count / (64 * 27)).toFixed(2));
      const percentage = totalBlocks > 0 ? Number(((count / totalBlocks) * 100).toFixed(1)) : 0;
      return {
        block,
        count,
        stacks,
        remainder,
        shulkerBoxes,
        percentage,
      };
    });

  return {
    totalBlocks,
    airBlocks,
    uniqueMaterials: items.length,
    totalStacks: Math.ceil(totalBlocks / 64),
    items,
  };
}

export function formatStacks(count: number): string {
  const stacks = Math.floor(count / 64);
  const rem = count % 64;
  if (stacks === 0) return `${rem} blocks`;
  if (rem === 0) return `${stacks} stack${stacks === 1 ? '' : 's'}`;
  return `${stacks}×64 + ${rem}`;
}
