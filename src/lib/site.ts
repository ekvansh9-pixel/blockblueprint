export const SITE_ORIGIN = 'https://ekvansh9-pixel.github.io';
export const BASE_PATH = (import.meta.env.BASE_URL || '/blockblueprint').replace(/\/$/, '');
export const DEPLOYMENT_HOME_URL = `${SITE_ORIGIN}${BASE_PATH}/`;

/**
 * Prefix any root-relative path with the configured Astro base path.
 */
export function withBase(path: string): string {
  if (!path || path === '/') {
    return `${BASE_PATH}/`;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PATH}${normalized}`;
}

/**
 * Return the full canonical production URL for a page or asset path.
 */
export function absoluteUrl(path: string): string {
  return `${SITE_ORIGIN}${withBase(path)}`;
}

export interface PageSeoMeta {
  path: string;
  label: string;
  title: string;
  description: string;
  h1: string;
}

export const CORE_PAGE_META: Record<'home' | 'about' | 'privacy' | 'contact', PageSeoMeta> = {
  home: {
    path: '/',
    label: 'Homepage',
    title: 'BlockBlueprint — Minecraft Image-to-Block Generator',
    description:
      'Turn any image into a Minecraft block blueprint in your browser. Includes 3D voxel preview, step-by-step build mode, stack calculator, and PDF guides.',
    h1: 'Minecraft Image-to-Block Blueprint Generator',
  },
  about: {
    path: '/about',
    label: 'About',
    title: 'About BlockBlueprint — Private Browser Blueprint Tool',
    description:
      'Learn how BlockBlueprint converts images locally in your browser using CIELAB perceptual color matching, dithering, 3D instancing, and curated palettes.',
    h1: 'About BlockBlueprint',
  },
  privacy: {
    path: '/privacy',
    label: 'Privacy Policy',
    title: 'Privacy Policy — Local Processing | BlockBlueprint',
    description:
      'All uploaded JPG, PNG, and WebP images stay on your device. Read how BlockBlueprint processes blueprints locally without server uploads or accounts.',
    h1: 'Privacy Policy',
  },
  contact: {
    path: '/contact',
    label: 'Contact',
    title: 'Contact & Palette Feedback | BlockBlueprint',
    description:
      'Share block color corrections, palette suggestions, or browser compatibility feedback with the BlockBlueprint project maintainer.',
    h1: 'Contact BlockBlueprint',
  },
};
