import type { BlueprintResult } from './imageProcessor';
import { calculateMaterials, type MaterialRequirement, type MaterialSummary } from './materials';
import type { BlockMaterial } from './palettes';

export type LayerAxis = 'y' | 'z';
export type LayerViewMode = 'full' | 'progress' | 'focus';

export interface VoxelBlock {
  /** 0-based X (0 = left, width-1 = right) */
  x: number;
  /** 0-based Y (0 = bottom ground row, height-1 = top row) */
  y: number;
  /** 0-based Z (0 = back, thickness-1 = front face) */
  z: number;
  /** 1-based layer index along the active axis */
  layer: number;
  block: BlockMaterial;
}

export interface VoxelModelData {
  width: number;
  height: number;
  thickness: number;
  layerAxis: LayerAxis;
  totalLayers: number;
  activeLayer: number;
  totalModelBlocks: number;
  visibleBlocks: VoxelBlock[];
  selectedLayerBlockCount: number;
  selectedLayerMaterials: MaterialRequirement[];
  full3dMaterials: MaterialSummary;
}

export const MAX_3D_INSTANCES = 180_000;
export const MAX_THICKNESS_SLIDER = 16;

export function getMaxAllowedThickness(blueprint: BlueprintResult): number {
  const perLayer = Math.max(1, blueprint.materials.totalBlocks);
  return Math.max(1, Math.min(MAX_THICKNESS_SLIDER, Math.floor(MAX_3D_INSTANCES / perLayer)));
}

/**
 * Transform an existing 2D BlueprintResult into 3D voxel instances without
 * altering the 2D color-matching output. Bottom image row maps to y = 0.
 */
export function buildVoxelModel(
  blueprint: BlueprintResult,
  requestedThickness: number,
  layerAxis: LayerAxis,
  requestedLayer: number,
  layerViewMode: LayerViewMode
): VoxelModelData {
  const { width, height, grid } = blueprint;
  const maxThick = getMaxAllowedThickness(blueprint);
  const thickness = Math.max(1, Math.min(maxThick, Math.round(requestedThickness || 1)));

  const totalLayers = layerAxis === 'y' ? height : thickness;
  const activeLayer = Math.max(1, Math.min(totalLayers, Math.round(requestedLayer || totalLayers)));

  const visibleBlocks: VoxelBlock[] = [];
  const selectedLayerGrid: (BlockMaterial | null)[] = [];

  for (let gy = 0; gy < height; gy++) {
    const y = height - 1 - gy; // bottom-up Y
    const rowOffset = gy * width;

    for (let x = 0; x < width; x++) {
      const block = grid[rowOffset + x];
      if (!block) continue;

      for (let z = 0; z < thickness; z++) {
        const layer = layerAxis === 'y' ? y + 1 : z + 1;

        if (layer === activeLayer) {
          selectedLayerGrid.push(block);
        }

        const isVisible =
          layerViewMode === 'full' ||
          (layerViewMode === 'progress' && layer <= activeLayer) ||
          (layerViewMode === 'focus' && layer === activeLayer);

        if (isVisible) {
          visibleBlocks.push({ x, y, z, layer, block });
        }
      }
    }
  }

  // Selected layer material summary
  const layerSummary = calculateMaterials(
    selectedLayerGrid,
    selectedLayerGrid.length,
    1
  );

  // Full 3D materials = 2D materials multiplied cleanly by thickness
  const fullItems: MaterialRequirement[] = blueprint.materials.items.map((item) => {
    const count = item.count * thickness;
    return {
      block: item.block,
      count,
      stacks: Math.floor(count / 64),
      remainder: count % 64,
      shulkerBoxes: Number((count / (64 * 27)).toFixed(2)),
      percentage: item.percentage,
    };
  });

  const totalModelBlocks = blueprint.materials.totalBlocks * thickness;
  const full3dMaterials: MaterialSummary = {
    totalBlocks: totalModelBlocks,
    airBlocks: blueprint.materials.airBlocks * thickness,
    uniqueMaterials: fullItems.length,
    totalStacks: Math.ceil(totalModelBlocks / 64),
    items: fullItems,
  };

  return {
    width,
    height,
    thickness,
    layerAxis,
    totalLayers,
    activeLayer,
    totalModelBlocks,
    visibleBlocks,
    selectedLayerBlockCount: selectedLayerGrid.length,
    selectedLayerMaterials: layerSummary.items,
    full3dMaterials,
  };
}
