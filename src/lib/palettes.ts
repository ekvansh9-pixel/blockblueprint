import { hexToRgb, srgbToLab, type LAB, type RGB } from './color';

export type BlockCategory =
  | 'Concrete'
  | 'Wool'
  | 'Terracotta'
  | 'Stone & Bricks'
  | 'Wood & Planks'
  | 'Natural'
  | 'Metals & Gems';

export interface BlockMaterial {
  id: string;
  name: string;
  hex: string;
  category: BlockCategory;
  rgb: RGB;
  lab: LAB;
  survivalEase: 'Easy' | 'Moderate' | 'Rare';
}

export interface BlockPalette {
  id: string;
  name: string;
  shortName: string;
  description: string;
  recommendedFor: string;
  compatibilityNote: string;
  blocks: BlockMaterial[];
}

interface RawBlockDef {
  id: string;
  name: string;
  hex: string;
  category: BlockCategory;
  survivalEase: 'Easy' | 'Moderate' | 'Rare';
}

const RAW_BLOCKS: RawBlockDef[] = [
  // Concrete (16 standard colors)
  { id: 'white_concrete', name: 'White Concrete', hex: '#CFD5D6', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'light_gray_concrete', name: 'Light Gray Concrete', hex: '#7D7D73', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'gray_concrete', name: 'Gray Concrete', hex: '#36393D', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'black_concrete', name: 'Black Concrete', hex: '#080A0F', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'brown_concrete', name: 'Brown Concrete', hex: '#603B1F', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'red_concrete', name: 'Red Concrete', hex: '#8E2020', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'orange_concrete', name: 'Orange Concrete', hex: '#E06100', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'yellow_concrete', name: 'Yellow Concrete', hex: '#F0AF15', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'lime_concrete', name: 'Lime Concrete', hex: '#5EA818', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'green_concrete', name: 'Green Concrete', hex: '#495B24', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'cyan_concrete', name: 'Cyan Concrete', hex: '#157788', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'light_blue_concrete', name: 'Light Blue Concrete', hex: '#2389C6', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'blue_concrete', name: 'Blue Concrete', hex: '#2C2E8F', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'purple_concrete', name: 'Purple Concrete', hex: '#641F9C', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'magenta_concrete', name: 'Magenta Concrete', hex: '#A9309F', category: 'Concrete', survivalEase: 'Easy' },
  { id: 'pink_concrete', name: 'Pink Concrete', hex: '#D5658E', category: 'Concrete', survivalEase: 'Easy' },

  // Wool (16 standard colors)
  { id: 'white_wool', name: 'White Wool', hex: '#E9ECEC', category: 'Wool', survivalEase: 'Easy' },
  { id: 'light_gray_wool', name: 'Light Gray Wool', hex: '#8E8E86', category: 'Wool', survivalEase: 'Easy' },
  { id: 'gray_wool', name: 'Gray Wool', hex: '#3E4447', category: 'Wool', survivalEase: 'Easy' },
  { id: 'black_wool', name: 'Black Wool', hex: '#141519', category: 'Wool', survivalEase: 'Easy' },
  { id: 'brown_wool', name: 'Brown Wool', hex: '#724728', category: 'Wool', survivalEase: 'Easy' },
  { id: 'red_wool', name: 'Red Wool', hex: '#A02722', category: 'Wool', survivalEase: 'Easy' },
  { id: 'orange_wool', name: 'Orange Wool', hex: '#F07613', category: 'Wool', survivalEase: 'Easy' },
  { id: 'yellow_wool', name: 'Yellow Wool', hex: '#F8C527', category: 'Wool', survivalEase: 'Easy' },
  { id: 'lime_wool', name: 'Lime Wool', hex: '#70B919', category: 'Wool', survivalEase: 'Easy' },
  { id: 'green_wool', name: 'Green Wool', hex: '#546D1B', category: 'Wool', survivalEase: 'Easy' },
  { id: 'cyan_wool', name: 'Cyan Wool', hex: '#158991', category: 'Wool', survivalEase: 'Easy' },
  { id: 'light_blue_wool', name: 'Light Blue Wool', hex: '#3AAFD9', category: 'Wool', survivalEase: 'Easy' },
  { id: 'blue_wool', name: 'Blue Wool', hex: '#35399D', category: 'Wool', survivalEase: 'Easy' },
  { id: 'purple_wool', name: 'Purple Wool', hex: '#792AAC', category: 'Wool', survivalEase: 'Easy' },
  { id: 'magenta_wool', name: 'Magenta Wool', hex: '#BD44B3', category: 'Wool', survivalEase: 'Easy' },
  { id: 'pink_wool', name: 'Pink Wool', hex: '#ED8DAC', category: 'Wool', survivalEase: 'Easy' },

  // Terracotta (17 tones)
  { id: 'terracotta', name: 'Plain Terracotta', hex: '#985D43', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'white_terracotta', name: 'White Terracotta', hex: '#D1B2A1', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'light_gray_terracotta', name: 'Light Gray Terracotta', hex: '#876A61', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'gray_terracotta', name: 'Gray Terracotta', hex: '#392A23', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'black_terracotta', name: 'Black Terracotta', hex: '#251610', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'brown_terracotta', name: 'Brown Terracotta', hex: '#4D3323', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'red_terracotta', name: 'Red Terracotta', hex: '#8F3D2E', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'orange_terracotta', name: 'Orange Terracotta', hex: '#A15325', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'yellow_terracotta', name: 'Yellow Terracotta', hex: '#BA8523', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'lime_terracotta', name: 'Lime Terracotta', hex: '#677534', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'green_terracotta', name: 'Green Terracotta', hex: '#4C532A', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'cyan_terracotta', name: 'Cyan Terracotta', hex: '#565B5B', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'light_blue_terracotta', name: 'Light Blue Terracotta', hex: '#716C89', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'blue_terracotta', name: 'Blue Terracotta', hex: '#4A3B5B', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'purple_terracotta', name: 'Purple Terracotta', hex: '#764656', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'magenta_terracotta', name: 'Magenta Terracotta', hex: '#95586C', category: 'Terracotta', survivalEase: 'Moderate' },
  { id: 'pink_terracotta', name: 'Pink Terracotta', hex: '#A14E4E', category: 'Terracotta', survivalEase: 'Moderate' },

  // Stone & Bricks
  { id: 'stone', name: 'Stone', hex: '#7D7D7D', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'cobblestone', name: 'Cobblestone', hex: '#7F7F7F', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'smooth_stone', name: 'Smooth Stone', hex: '#9E9E9E', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'andesite', name: 'Polished Andesite', hex: '#888889', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'diorite', name: 'Polished Diorite', hex: '#C0C1C3', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'granite', name: 'Polished Granite', hex: '#9A6B59', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'deepslate', name: 'Deepslate Bricks', hex: '#47474A', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'blackstone', name: 'Polished Blackstone', hex: '#2A242B', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'bricks', name: 'Red Bricks', hex: '#966153', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'sandstone', name: 'Smooth Sandstone', hex: '#DFD6AA', category: 'Stone & Bricks', survivalEase: 'Easy' },
  { id: 'red_sandstone', name: 'Red Sandstone', hex: '#BA631D', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'quartz_block', name: 'Smooth Quartz', hex: '#ECE6DF', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'prismarine_bricks', name: 'Prismarine Bricks', hex: '#63AB9E', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'dark_prismarine', name: 'Dark Prismarine', hex: '#335B4C', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'nether_bricks', name: 'Nether Bricks', hex: '#2C161A', category: 'Stone & Bricks', survivalEase: 'Moderate' },
  { id: 'end_stone_bricks', name: 'End Stone Bricks', hex: '#DAE0A2', category: 'Stone & Bricks', survivalEase: 'Moderate' },

  // Wood & Planks
  { id: 'oak_planks', name: 'Oak Planks', hex: '#A2824E', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'spruce_planks', name: 'Spruce Planks', hex: '#725430', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'birch_planks', name: 'Birch Planks', hex: '#C0AF79', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'jungle_planks', name: 'Jungle Planks', hex: '#A07350', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'acacia_planks', name: 'Acacia Planks', hex: '#A85A32', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'dark_oak_planks', name: 'Dark Oak Planks', hex: '#422B14', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'mangrove_planks', name: 'Mangrove Planks', hex: '#753630', category: 'Wood & Planks', survivalEase: 'Moderate' },
  { id: 'cherry_planks', name: 'Cherry Planks', hex: '#E2B2AC', category: 'Wood & Planks', survivalEase: 'Moderate' },
  { id: 'bamboo_planks', name: 'Bamboo Planks', hex: '#C1AD4D', category: 'Wood & Planks', survivalEase: 'Easy' },
  { id: 'warped_planks', name: 'Warped Planks', hex: '#2B6863', category: 'Wood & Planks', survivalEase: 'Moderate' },
  { id: 'crimson_planks', name: 'Crimson Planks', hex: '#653046', category: 'Wood & Planks', survivalEase: 'Moderate' },

  // Natural
  { id: 'snow_block', name: 'Snow Block', hex: '#F9FEFE', category: 'Natural', survivalEase: 'Easy' },
  { id: 'sand', name: 'Sand', hex: '#DBD3A0', category: 'Natural', survivalEase: 'Easy' },
  { id: 'dirt', name: 'Coarse Dirt', hex: '#77553B', category: 'Natural', survivalEase: 'Easy' },
  { id: 'moss_block', name: 'Moss Block', hex: '#596E2D', category: 'Natural', survivalEase: 'Easy' },
  { id: 'packed_ice', name: 'Packed Ice', hex: '#8DB4FA', category: 'Natural', survivalEase: 'Moderate' },
  { id: 'blue_ice', name: 'Blue Ice', hex: '#74A7FD', category: 'Natural', survivalEase: 'Moderate' },
  { id: 'obsidian', name: 'Obsidian', hex: '#14121E', category: 'Natural', survivalEase: 'Moderate' },

  // Metals & Gems
  { id: 'iron_block', name: 'Block of Iron', hex: '#DCDCDC', category: 'Metals & Gems', survivalEase: 'Moderate' },
  { id: 'gold_block', name: 'Block of Gold', hex: '#F6D03D', category: 'Metals & Gems', survivalEase: 'Rare' },
  { id: 'diamond_block', name: 'Block of Diamond', hex: '#62EDE4', category: 'Metals & Gems', survivalEase: 'Rare' },
  { id: 'emerald_block', name: 'Block of Emerald', hex: '#2AC962', category: 'Metals & Gems', survivalEase: 'Rare' },
  { id: 'lapis_block', name: 'Lapis Lazuli Block', hex: '#1E438C', category: 'Metals & Gems', survivalEase: 'Moderate' },
  { id: 'redstone_block', name: 'Block of Redstone', hex: '#AF1B13', category: 'Metals & Gems', survivalEase: 'Moderate' },
  { id: 'copper_block', name: 'Oxidized Copper', hex: '#52A284', category: 'Metals & Gems', survivalEase: 'Moderate' },
];

function hydrateBlock(raw: RawBlockDef): BlockMaterial {
  const rgb = hexToRgb(raw.hex);
  const lab = srgbToLab(rgb.r, rgb.g, rgb.b);
  return { ...raw, rgb, lab };
}

export const ALL_BLOCKS: BlockMaterial[] = RAW_BLOCKS.map(hydrateBlock);
const BLOCK_MAP = new Map<string, BlockMaterial>(ALL_BLOCKS.map((b) => [b.id, b]));

function pickBlocks(ids: string[]): BlockMaterial[] {
  return ids
    .map((id) => BLOCK_MAP.get(id))
    .filter((b): b is BlockMaterial => Boolean(b));
}

export const PALETTES: BlockPalette[] = [
  {
    id: 'full-builder',
    name: 'Full Builder Palette (All Curated Blocks)',
    shortName: 'Full Builder',
    description:
      'Combines Concrete, Wool, Terracotta, Stone, Wood Planks, Natural blocks, and Metal accents for maximum color accuracy on photos and detailed builds.',
    recommendedFor: 'Photos, portraits, detailed landscapes, and creative-mode builds',
    compatibilityNote:
      'Colors represent averaged standard-edition block textures (inspired by Java & Bedrock 1.20+ defaults). Resource packs and shaders alter in-game appearance.',
    blocks: ALL_BLOCKS,
  },
  {
    id: 'standard-survival',
    name: 'Standard Survival (Balanced & Practical)',
    shortName: 'Survival Balanced',
    description:
      'Prioritizes easy-to-farm survival materials like Wool, Concrete, Oak/Spruce/Birch Planks, Stone, Sandstone, and basic Terracotta without rare ore blocks.',
    recommendedFor: 'Survival worlds where gathering efficiency matters',
    compatibilityNote:
      'Uses accessible survival blocks common across modern Java and Bedrock editions; exact shades assume default textures without shaders.',
    blocks: pickBlocks([
      'white_wool', 'light_gray_wool', 'gray_wool', 'black_wool', 'brown_wool',
      'red_wool', 'orange_wool', 'yellow_wool', 'lime_wool', 'green_wool',
      'cyan_wool', 'light_blue_wool', 'blue_wool', 'purple_wool', 'magenta_wool', 'pink_wool',
      'white_concrete', 'black_concrete', 'red_concrete', 'blue_concrete', 'yellow_concrete',
      'terracotta', 'white_terracotta', 'orange_terracotta', 'red_terracotta',
      'stone', 'cobblestone', 'smooth_stone', 'andesite', 'diorite', 'granite', 'deepslate',
      'sandstone', 'bricks', 'oak_planks', 'spruce_planks', 'birch_planks',
      'dark_oak_planks', 'acacia_planks', 'snow_block', 'sand', 'dirt', 'moss_block',
    ]),
  },
  {
    id: 'wool-concrete',
    name: 'Wool & Concrete (Vibrant Pixel Art)',
    shortName: 'Wool & Concrete',
    description:
      'Clean, saturated 16-color Concrete and Wool spectrum with minimal texture noise. Ideal for crisp logos, cartoons, sprites, and bright murals.',
    recommendedFor: 'Pixel art, logos, anime sprites, and vibrant illustrations',
    compatibilityNote:
      'Based on the 16 standard dye colors for Wool and Concrete in modern Minecraft editions.',
    blocks: ALL_BLOCKS.filter((b) => b.category === 'Concrete' || b.category === 'Wool'),
  },
  {
    id: 'terracotta-stone',
    name: 'Terracotta & Stone (Natural & Architectural)',
    shortName: 'Terracotta & Stone',
    description:
      'Warm skin tones, muted earth colors, stone masonry, and natural timber shades. Prevents overly saturated neon blocks in portraits and architectural facades.',
    recommendedFor: 'Portraits, statues, medieval walls, and realistic architectural builds',
    compatibilityNote:
      'Includes stained terracotta, masonry, and wood plank shades calibrated to default flat-lit textures.',
    blocks: ALL_BLOCKS.filter(
      (b) =>
        b.category === 'Terracotta' ||
        b.category === 'Stone & Bricks' ||
        b.category === 'Wood & Planks'
    ),
  },
  {
    id: 'pixel-art-flat',
    name: 'Flat Map & Sprite Art (Low Texture Noise)',
    shortName: 'Flat Pixel Art',
    description:
      'Smooth, uniform-surface blocks (Concrete, Snow, Smooth Quartz, Obsidian, and solid Metal/Gem blocks) to avoid noisy grain up close.',
    recommendedFor: 'Clean flat pixel art and minimalist emblems',
    compatibilityNote:
      'Selects low-grain blocks from standard editions; rare blocks like Gold or Diamond can be substituted with Yellow/Light Blue Concrete in survival.',
    blocks: pickBlocks([
      'white_concrete', 'light_gray_concrete', 'gray_concrete', 'black_concrete',
      'brown_concrete', 'red_concrete', 'orange_concrete', 'yellow_concrete',
      'lime_concrete', 'green_concrete', 'cyan_concrete', 'light_blue_concrete',
      'blue_concrete', 'purple_concrete', 'magenta_concrete', 'pink_concrete',
      'snow_block', 'quartz_block', 'obsidian', 'gold_block', 'diamond_block',
      'emerald_block', 'lapis_block', 'redstone_block', 'copper_block',
    ]),
  },
  {
    id: 'monochrome',
    name: 'Monochrome & Grayscale',
    shortName: 'Monochrome',
    description:
      '12 calibrated neutral blocks ranging from pure Snow White down to Black Concrete for noir photography, sketches, and stone reliefs.',
    recommendedFor: 'Black-and-white photos, line art, and stone sculptures',
    compatibilityNote:
      'Calibrated luminance steps across default neutral blocks.',
    blocks: pickBlocks([
      'snow_block', 'white_wool', 'quartz_block', 'white_concrete',
      'diorite', 'smooth_stone', 'light_gray_wool', 'light_gray_concrete',
      'stone', 'deepslate', 'gray_wool', 'gray_concrete',
      'blackstone', 'black_wool', 'black_concrete',
    ]),
  },
];

export function getPaletteById(id: string): BlockPalette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
