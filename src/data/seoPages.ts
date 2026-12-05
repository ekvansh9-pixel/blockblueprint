import type { ColorMatchingMethod } from '../lib/imageProcessor';

export interface FaqItem {
  question: string;
  answer: string;
}

export interface SeoPageContent {
  slug: string;
  navLabel: string;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lead: string;
  studioConfig: {
    initialPaletteId: string;
    initialPresetId: string;
    initialDithering: boolean;
    initialMatchingMethod: ColorMatchingMethod;
    initialOutlineMode: boolean;
  };
  sections: {
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }[];
  relatedSlugs: string[];
  faqs: FaqItem[];
}

export const SEO_PAGES: Record<string, SeoPageContent> = {
  'image-to-minecraft-blueprint': {
    slug: 'image-to-minecraft-blueprint',
    navLabel: 'Image to Blueprint',
    title: 'Image to Minecraft Blueprint Generator | BlockBlueprint',
    description:
      'Convert JPG, PNG, or WebP images into Minecraft block blueprints privately in your browser. Includes 3D preview, step guide, CSV list, and PDF export.',
    h1: 'Image to Minecraft Blueprint Generator',
    eyebrow: 'Core Blueprint Converter',
    lead: 'Turn any uploaded image into a scaled, block-by-block Minecraft blueprint with 3D preview, row-by-row build steps, and exact survival material counts.',
    studioConfig: {
      initialPaletteId: 'standard-survival',
      initialPresetId: 'alpine-sunset',
      initialDithering: true,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: false,
    },
    sections: [
      {
        heading: 'How to prepare an image for a clean block blueprint',
        paragraphs: [
          'Not every build requires a massive 256×256 wall. High-contrast subjects like crests, signs, and landscapes read cleanly at 32×32 or 64×48 blocks—manageable for a single Survival player in under an hour.',
          'Before building in-game, enable the 16-block green chunk grid and X/Y coordinate rulers, or switch to Build Step Mode to place blocks row by row from the ground up with saved local progress.',
        ],
        bullets: [
          'Use CIELAB Perceptual matching for accurate brightness and hue balance.',
          'Lower the Quality slider slightly (65%–80%) to reduce the number of unique block types you need to gather.',
          'Switch to 3D Preview to inspect wall depth (1–16 blocks) or export a binary .GLB model.',
        ],
      },
      {
        heading: 'Choosing between survival practicality and visual detail',
        paragraphs: [
          'The Standard Survival palette focuses on Wool, Concrete, Planks, Stone, and basic Terracotta so you do not end up with a blueprint demanding dozens of rare Emerald or Diamond blocks.',
          'If you are building in Creative mode or want smoother sky transitions, switch to Full Builder Palette and keep Floyd-Steinberg dithering enabled.',
        ],
      },
    ],
    relatedSlugs: [
      'photo-to-minecraft-blocks',
      'minecraft-material-calculator',
      'minecraft-building-blueprint',
    ],
    faqs: [
      {
        question: 'Does BlockBlueprint upload my image to a server?',
        answer:
          'No. All image resizing, color matching, dithering, 3D rendering, and PDF/CSV/PNG/GLB exports run locally inside your browser.',
      },
      {
        question: 'What blueprint size should I start with?',
        answer:
          'For quick pixel art or wall banners, 32 to 48 blocks wide is fast to gather and build. For detailed landscapes or portraits, 64 to 128 blocks wide preserves recognizable shading.',
      },
      {
        question: 'Are block colors guaranteed to match every Minecraft version?',
        answer:
          'BlockBlueprint uses a curated palette calibrated to standard modern Java and Bedrock default textures. Resource packs, shaders, and directional lighting in-game can shift perceived shades.',
      },
    ],
  },

  'photo-to-minecraft-blocks': {
    slug: 'photo-to-minecraft-blocks',
    navLabel: 'Photo to Blocks',
    title: 'Photo to Minecraft Blocks Converter — CIELAB & Dithering',
    description:
      'Turn real photos, portraits, and landscapes into Minecraft block mosaics in your browser using CIELAB matching, Floyd-Steinberg dithering, and 3D preview.',
    h1: 'Photo to Minecraft Blocks Converter',
    eyebrow: 'Photographic Conversion',
    lead: 'Transform camera photos, portraits, and scenic landscapes into realistic Minecraft block mosaics without harsh color banding.',
    studioConfig: {
      initialPaletteId: 'full-builder',
      initialPresetId: 'alpine-sunset',
      initialDithering: true,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: false,
    },
    sections: [
      {
        heading: 'Why CIELAB and dithering matter for real photos',
        paragraphs: [
          'Photographs contain thousands of subtle gradients—skin highlights, clouds, foliage shadows—that simple RGB matching turns into flat, noisy color bands.',
          'CIELAB color matching compares lightness and hue closer to human vision, while Floyd-Steinberg dithering blends neighboring blocks so a limited Minecraft palette simulates smooth shading from a distance.',
        ],
        bullets: [
          'Example — Portraits (64×64): switch to Terracotta & Stone to avoid neon skin tones.',
          'Example — Scenic Horizons (96×64): keep Full Builder Palette + 75% dither strength for smooth clouds and water reflections.',
          'Use the Split Compare slider to check facial features and contrast before exporting a PDF build guide.',
        ],
      },
      {
        heading: 'Recommended viewing distance for photo mosaics',
        paragraphs: [
          'A 96×64 photo build looks crisp from roughly 40–60 blocks away. If you plan to view your build from close up inside a base, lower Dither Strength in Advanced Blueprint Settings to 40%–50% or increase Color Simplification for cleaner surfaces.',
        ],
      },
    ],
    relatedSlugs: [
      'image-to-minecraft-blueprint',
      'minecraft-block-palette',
      'minecraft-material-calculator',
    ],
    faqs: [
      {
        question: 'Why do faces sometimes look greenish or overly pink in RGB mode?',
        answer:
          'Euclidean RGB math treats green, red, and blue differences equally, even though human vision is far more sensitive to lightness and skin-tone shifts. Switching to CIELAB Perceptual mode fixes most skin-tone mismatches.',
      },
      {
        question: 'Should I turn dithering off for close-up wall art?',
        answer:
          'If you view the mural from just a few blocks away, dithering speckles can look busy. Lower Dither Strength in Advanced Settings or turn dithering off and raise resolution instead.',
      },
      {
        question: 'Can I simplify a photo so I only need 12–15 block types?',
        answer:
          'Yes. Drag the Quality vs. Simplicity slider down or increase Color Simplification in Advanced Blueprint Settings to merge similar shades before block matching.',
      },
    ],
  },

  'minecraft-pixel-art-generator': {
    slug: 'minecraft-pixel-art-generator',
    navLabel: 'Pixel Art Generator',
    title: 'Minecraft Pixel Art Generator — Sprites & Outlines',
    description:
      'Create sharp Minecraft pixel art from PNG sprites, logos, and icons with optional 1-block outline borders, transparent air cells, and Wool & Concrete.',
    h1: 'Minecraft Pixel Art Generator',
    eyebrow: 'Sprites, Logos & Icons',
    lead: 'Convert 2D sprites, crests, and logos into sharp Minecraft pixel art with optional 1-block outlines, transparent air handling, and 3D preview.',
    studioConfig: {
      initialPaletteId: 'wool-concrete',
      initialPresetId: 'emerald-creeper',
      initialDithering: false,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: false,
    },
    sections: [
      {
        heading: 'Keep pixel art razor-sharp without dithering noise',
        paragraphs: [
          'Unlike photographs, logos and retro sprites rely on crisp flat fills and clean edges. Disabling dithering and selecting the Wool & Concrete or Flat Map & Sprite Art palette preserves solid color regions.',
          'When uploading a transparent PNG sprite, keep Transparent Background set to Air (Empty) so you only place blocks where the sprite actually exists.',
        ],
        bullets: [
          'Example — Retro 32×32 Emblem: match blueprint width to native sprite width (32) for 1:1 pixel accuracy.',
          'Toggle Outline Mode in Advanced Settings to wrap transparent sprites in an automatic 1-block dark border.',
          'Switch to Build Step Mode to place complex pixel art outlines row by row without miscounting gaps.',
        ],
      },
    ],
    relatedSlugs: [
      'image-to-minecraft-blueprint',
      'minecraft-block-palette',
      'minecraft-building-blueprint',
    ],
    faqs: [
      {
        question: 'How does Outline Mode work on PNG sprites?',
        answer:
          'Outline Mode scans every opaque cell adjacent to a transparent (air) cell or grid edge and replaces that outer rim with the darkest block in your active palette, creating an instant pixel border.',
      },
      {
        question: 'Wool vs. Concrete: which is better for pixel art?',
        answer:
          'Concrete has smoother, less noisy textures and richer saturated colors, while Wool is often faster to farm in early-game survival via sheep pens. Both share the same 16 dye colors.',
      },
      {
        question: 'Can I paste pixel art directly from my clipboard?',
        answer:
          'Yes. Copy any image or screenshot to your clipboard and press Ctrl+V (or Cmd+V on macOS) anywhere on the page.',
      },
    ],
  },

  'minecraft-material-calculator': {
    slug: 'minecraft-material-calculator',
    navLabel: 'Material Calculator',
    title: 'Minecraft Material & Stack Calculator — Shulkers & CSV',
    description:
      'Calculate exact Minecraft block counts, 64-item stacks, and shulker box totals for walls, hollow rooms, or image blueprints. Export CSV & PDF.',
    h1: 'Minecraft Material & Stack Calculator',
    eyebrow: 'Resource Planning',
    lead: 'Calculate exact block quantities, 64-block stacks, double chests, and shulker box loads for custom structures or uploaded image blueprints.',
    studioConfig: {
      initialPaletteId: 'standard-survival',
      initialPresetId: 'knight-shield',
      initialDithering: false,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: true,
    },
    sections: [
      {
        heading: 'Plan inventory capacity before you start building',
        paragraphs: [
          'Running out of White Concrete halfway through a 96-block mural wastes trips back to storage. BlockBlueprint converts raw block totals into 64-item stacks, 27-slot shulker boxes, and 54-slot double chests automatically.',
          'Add a 5%–10% spare buffer on large survival builds to account for scaffolding pillars, corner alignment, and temporary framing. You can also inspect per-row material requirements inside Build Step Mode.',
        ],
        bullets: [
          '1 Stack = 64 standard building blocks.',
          '1 Shulker Box = 27 stacks = 1,728 blocks.',
          '1 Double Chest = 54 stacks = 3,456 blocks.',
        ],
      },
    ],
    relatedSlugs: [
      'image-to-minecraft-blueprint',
      'minecraft-building-blueprint',
      'minecraft-block-palette',
    ],
    faqs: [
      {
        question: 'How are shulker box counts calculated?',
        answer:
          'A standard shulker box holds 27 stacks of 64 items, totaling 1,728 blocks. BlockBlueprint divides each material total by 1,728 so you know how many boxes to pack.',
      },
      {
        question: 'Can I export my material list to Excel or Google Sheets?',
        answer:
          'Yes. Click Download CSV Materials to export a spreadsheet-ready file containing material names, hex codes, exact counts, 64-stacks, remainders, and percentages.',
      },
      {
        question: 'How can I reduce the number of different materials needed?',
        answer:
          'Lower the Quality vs. Simplicity slider or increase Color Simplification in Advanced Settings. Merging close tones cuts down inventory clutter dramatically.',
      },
    ],
  },

  'minecraft-building-blueprint': {
    slug: 'minecraft-building-blueprint',
    navLabel: 'Building Blueprint',
    title: 'Minecraft Building Blueprint, Step Mode & PDF Guide',
    description:
      'Generate coordinate-indexed Minecraft building blueprints with 16-block chunk guides, row-by-row step mode, 3D wall depth, and printable PDF sheets.',
    h1: 'Minecraft Building Blueprint & PDF Guide',
    eyebrow: 'Construction Schematics',
    lead: 'Create coordinate-indexed building schematics with 16-block chunk guides, interactive 3D depth preview, row-by-row Build Step Mode, and printable PDF sheets.',
    studioConfig: {
      initialPaletteId: 'terracotta-stone',
      initialPresetId: 'alpine-sunset',
      initialDithering: false,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: false,
    },
    sections: [
      {
        heading: 'Build large facades and murals without losing your place',
        paragraphs: [
          'Large builds fail when a single row shifts by one block. BlockBlueprint highlights every 16-block chunk boundary in green, labels X/Y edges, and offers Build Step Mode to highlight one horizontal row at a time from bottom to top.',
          'Choose between Bottom-Left or Top-Left coordinate origins, save your row progress locally in your browser, or export a multi-page Printable PDF Guide to keep beside your game.',
        ],
        bullets: [
          'Use Terracotta & Stone for warm masonry walls, roofs, and architectural reliefs.',
          'Switch to 3D Preview to extrude wall depth (1–16 blocks) or export layer-by-layer instructions.',
          'Copy blueprint dimensions in one click to share exact build footprints with teammates.',
        ],
      },
    ],
    relatedSlugs: [
      'image-to-minecraft-blueprint',
      'minecraft-material-calculator',
      'minecraft-pixel-art-generator',
    ],
    faqs: [
      {
        question: 'What is included in the Printable PDF Construction Guide?',
        answer:
          'The generated PDF includes project dimensions, total block and unique material counts, a gridded coordinate diagram, building tips, and a multi-page materials checklist with color swatches and checkboxes.',
      },
      {
        question: 'How does Build Step Mode help with tall wall blueprints?',
        answer:
          'Build Step Mode divides the blueprint into horizontal rows starting from the bottom, enlarges the current row with X coordinate ticks and run-length counts, and saves completed blocks in your browser.',
      },
      {
        question: 'Why are green grid lines spaced every 16 blocks?',
        answer:
          'Minecraft divides the world into 16×16-block chunks. Aligning major blueprint grid lines every 16 blocks makes it easy to verify alignment using the in-game debug chunk borders.',
      },
    ],
  },

  'minecraft-block-palette': {
    slug: 'minecraft-block-palette',
    navLabel: 'Block Palettes',
    title: 'Minecraft Block Palette Explorer & Hex Color Matcher',
    description:
      'Browse 90 curated Minecraft-inspired building blocks across 6 palettes with hex codes, survival ease, and a live CIELAB & RGB hex-to-block color matcher.',
    h1: 'Minecraft Block Palette Explorer & Color Matcher',
    eyebrow: 'Curated Material Sets',
    lead: 'Browse 90 curated building blocks across Concrete, Wool, Terracotta, Stone, and Wood—or match any hex color to its nearest block.',
    studioConfig: {
      initialPaletteId: 'full-builder',
      initialPresetId: 'emerald-creeper',
      initialDithering: false,
      initialMatchingMethod: 'cielab',
      initialOutlineMode: false,
    },
    sections: [
      {
        heading: 'How BlockBlueprint curates block colors honestly',
        paragraphs: [
          'Every resource pack, shader, and lighting angle in Minecraft shifts how a block looks on screen. Rather than claiming a single magic color table fits every mod and version, BlockBlueprint curates representative sRGB colors inspired by default Java and Bedrock textures.',
          'By separating blocks into focused palettes—like Standard Survival, Wool & Concrete, and Terracotta & Stone—you stay in full control of texture style and gathering effort.',
        ],
      },
    ],
    relatedSlugs: [
      'photo-to-minecraft-blocks',
      'minecraft-pixel-art-generator',
      'image-to-minecraft-blueprint',
    ],
    faqs: [
      {
        question: 'How many blocks are in the BlockBlueprint palette library?',
        answer:
          'The Full Builder Palette includes 90 distinct curated blocks across Concrete, Wool, Terracotta, Stone & Bricks, Wood & Planks, Natural blocks, and Metals & Gems.',
      },
      {
        question: 'Can I test a custom brand or hex color before uploading an image?',
        answer:
          'Yes. Use the Live Color-to-Block Matcher above to pick or type any #RRGGBB hex value and immediately see the top 3 CIELAB and RGB block matches.',
      },
      {
        question: 'Which palette is best for survival players?',
        answer:
          'Standard Survival (Balanced) excludes rare Diamond, Gold, and Emerald blocks while keeping Wool, Concrete, common Planks, Cobblestone, Sandstone, and basic Terracotta.',
      },
    ],
  },
};

export const SEO_PAGE_LIST: SeoPageContent[] = Object.values(SEO_PAGES);
