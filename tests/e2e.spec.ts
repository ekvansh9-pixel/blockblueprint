import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4321/blockblueprint';
const PROD_BASE = 'https://ekvansh9-pixel.github.io/blockblueprint';

// Minimal valid 2x2 RGBA PNG generator (pure Node, zero external deps)
function createTestPngBuffer(width = 64, height = 48): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = width * 4 + 1;
  const raw = Buffer.alloc(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * rowStride;
    raw[rowOff] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const p = rowOff + 1 + x * 4;
      raw[p] = Math.round((x / width) * 255);
      raw[p + 1] = Math.round((y / height) * 255);
      raw[p + 2] = 180;
      // Leave a transparent border for transparency/outline testing
      raw[p + 3] = x < 2 || y < 2 ? 0 : 255;
    }
  }
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const ROUTES = [
  '/',
  '/image-to-minecraft-blueprint',
  '/photo-to-minecraft-blocks',
  '/minecraft-pixel-art-generator',
  '/minecraft-material-calculator',
  '/minecraft-building-blueprint',
  '/minecraft-block-palette',
  '/about',
  '/privacy',
  '/contact',
];

test.describe('BlockBlueprint SEO, Routes & Assets', () => {
  test('all routes load cleanly with unique SEO metadata and zero console errors', async ({ page }) => {
    const seenTitles = new Set<string>();
    const seenDescs = new Set<string>();

    for (const route of ROUTES) {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      expect(res?.status(), `HTTP status for ${route}`).toBe(200);

      const title = await page.title();
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      const h1Count = await page.locator('h1').count();

      expect(title.length).toBeGreaterThan(15);
      expect(title.length, `Title too long on ${route}: ${title}`).toBeLessThanOrEqual(60);
      expect(seenTitles.has(title), `Duplicate title on ${route}: ${title}`).toBe(false);
      seenTitles.add(title);

      expect(desc && desc.length).toBeGreaterThan(40);
      expect(desc!.length, `Description too long on ${route}`).toBeLessThanOrEqual(160);
      expect(seenDescs.has(desc!), `Duplicate meta description on ${route}`).toBe(false);
      seenDescs.add(desc!);

      expect(canonical).toContain(PROD_BASE);
      expect(canonical).not.toMatch(/localhost|127\.0\.0\.1|blockblueprint\.com/i);
      expect(h1Count).toBe(1);
      expect(consoleErrors, `Console errors on ${route}`).toEqual([]);
      expect(pageErrors, `Page errors on ${route}`).toEqual([]);

      page.removeAllListeners('console');
      page.removeAllListeners('pageerror');
    }
  });

  test('favicons, og-image, WebSite schema, and production dev-route exclusion are verified', async ({ page, request }) => {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });

    // Check WebSite structured data on homepage
    const jsonLds = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((e) => JSON.parse(e.textContent || '{}')));
    const websiteSchema = jsonLds.find((j) => j['@type'] === 'WebSite');
    expect(websiteSchema).toBeTruthy();
    expect(websiteSchema.name).toBe('BlockBlueprint');
    expect(websiteSchema.url).toBe(`${PROD_BASE}/`);

    // Verify all favicons & OG image return HTTP 200 under base path
    for (const asset of ['/favicon-48.png', '/favicon-96.png', '/favicon.svg', '/apple-touch-icon.png', '/og-image.png']) {
      const res = await request.get(`${BASE_URL}${asset}`);
      expect(res.status(), `Asset ${asset}`).toBe(200);
    }

    // Verify development-only preview route is NOT exposed in production build
    const devRes = await request.get(`${BASE_URL}/dev-seo-preview`);
    expect(devRes.status()).toBe(404);
  });

  test('sitemap.xml and robots.txt are accessible and valid', async ({ request }) => {
    const robots = await request.get(`${BASE_URL}/robots.txt`);
    expect(robots.status()).toBe(200);
    const robotsTxt = await robots.text();
    expect(robotsTxt).toContain(`Sitemap: ${PROD_BASE}/sitemap.xml`);
    expect(robotsTxt).not.toContain('blockblueprint.com');

    const sitemap = await request.get(`${BASE_URL}/sitemap.xml`);
    expect(sitemap.status()).toBe(200);
    const sitemapXml = await sitemap.text();
    expect(sitemapXml).not.toContain('blockblueprint.com');
    expect(sitemapXml).not.toContain('dev-seo-preview');
    for (const route of ROUTES) {
      const expected = route === '/' ? `${PROD_BASE}/` : `${PROD_BASE}${route}`;
      expect(sitemapXml).toContain(`<loc>${expected}</loc>`);
    }
  });
});

test.describe('Core Blueprint Studio Interactions & Exports', () => {
  test('upload, palette switching, dimensions, inspector, advanced settings, and exports all work', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });

    // Wait for initial example blueprint to render
    await expect(page.locator('.stats-strip')).toBeVisible();
    await expect(page.locator('.materials-table tbody tr').first()).toBeVisible();

    // Test uploading a large/custom PNG buffer
    const pngBuf = createTestPngBuffer(320, 240);
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'gradient-test.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    await expect(page.getByText('Source: gradient-test.png')).toBeVisible();
    await expect(page.getByText('320×240px')).toBeVisible();

    // Test dimension changes with aspect lock
    const widthInput = page.locator('#bp-width');
    const heightInput = page.locator('#bp-height');
    await widthInput.fill('48');
    await expect(heightInput).toHaveValue('36');

    // Verify all 6 palettes update cleanly without error
    const paletteOptions = await page
      .locator('#bp-palette option')
      .evaluateAll((els) => els.map((el) => (el as HTMLOptionElement).value));
    expect(paletteOptions.length).toBeGreaterThanOrEqual(6);
    for (const palId of paletteOptions) {
      await page.locator('#bp-palette').selectOption(palId);
      await page.waitForTimeout(120);
      const rows = await page.locator('.materials-table tbody tr').count();
      expect(rows).toBeGreaterThan(0);
    }

    // Test Advanced Blueprint Settings
    await page.getByRole('button', { name: /Advanced Blueprint Settings/i }).click();
    await expect(page.locator('#adv-max-dim')).toBeVisible();
    await page.locator('#adv-transparent').selectOption('air');
    await page.getByLabel(/Outline Mode/i).check();
    await page.waitForTimeout(150);

    // Test view modes: Side-by-Side & Split Compare & back to Blueprint
    await page.getByRole('tab', { name: 'Side-by-Side' }).click();
    await expect(page.getByText('Original Image')).toBeVisible();
    await page.getByRole('tab', { name: 'Split Compare' }).click();
    await expect(page.getByLabel('Split comparison slider')).toBeVisible();
    await page.getByRole('tab', { name: 'Blueprint' }).click();

    // Test toolbar buttons: Grid, Coords, Dark Canvas, Zoom, Reset View
    await page.getByRole('button', { name: 'Grid' }).click();
    await page.getByRole('button', { name: 'Dark Canvas' }).click();
    await expect(page.getByRole('button', { name: 'Light Canvas' })).toBeVisible();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.getByText('125%', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset View' }).click();
    await expect(page.getByText('100%', { exact: true })).toBeVisible();

    // Test clicking canvas to inspect a block
    const canvas = page.locator('canvas[aria-label="Generated Minecraft block blueprint preview"]');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.locator('.inspector-bar')).toContainText(/X:\d+, Y:\d+/);

    // Test Copy Blueprint Dimensions
    await page.getByRole('button', { name: 'Copy Blueprint Dimensions' }).click();
    await expect(page.getByRole('button', { name: 'Copied Dimensions!' })).toBeVisible();

    // Test PNG download
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PNG Blueprint' }).click(),
    ]);
    expect(pngDownload.suggestedFilename()).toMatch(/-blueprint\.png$/);
    const pngPath = await pngDownload.path();
    expect(fs.statSync(pngPath!).size).toBeGreaterThan(500);

    // Test CSV download
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download CSV Materials' }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/-materials\.csv$/);
    const csvPath = await csvDownload.path();
    const csvText = fs.readFileSync(csvPath!, 'utf8');
    expect(csvText).toContain('Material Name,Block ID,Category,Hex Color,Quantity');
    expect(csvText).toContain('TOTAL');

    // Test PDF download
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Printable PDF Guide' }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/-construction-guide\.pdf$/);
    const pdfPath = await pdfDownload.path();
    const pdfHeader = fs.readFileSync(pdfPath!).subarray(0, 5).toString('ascii');
    expect(pdfHeader).toBe('%PDF-');

    // Test invalid file error handling
    await fileInput.setInputFiles({
      name: 'not-an-image.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    });
    await expect(page.getByRole('alert')).toContainText(/Unsupported file format/i);

    expect(consoleErrors).toEqual([]);
  });

  test('theme toggle persists across browser refresh & mobile layout has no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });

    // Check zero horizontal overflow on mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    // Toggle dark mode and reload
    await page.locator('#theme-toggle-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('specialized widgets work on Material Calculator and Palette Explorer pages', async ({ page }) => {
    await page.goto(`${BASE_URL}/minecraft-material-calculator`, { waitUntil: 'networkidle' });
    await page.locator('#calc-mode').selectOption('hollow-box');
    await page.locator('#calc-w').fill('20');
    await page.locator('#calc-h').fill('10');
    await page.locator('#calc-d').fill('20');
    await expect(page.locator('.stats-strip').first()).toContainText('1,408');

    await page.goto(`${BASE_URL}/minecraft-block-palette`, { waitUntil: 'networkidle' });
    await page.locator('#pal-select').selectOption('wool-concrete');
    await expect(page.getByText('Top CIELAB Perceptual Matches')).toBeVisible();
  });

  test('keyboard navigation reaches header links, theme toggle, and dropzone cleanly', async ({ page }) => {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    const firstFocusedTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(firstFocusedTag).toBe('A');

    // Focus dropzone and verify it can receive keyboard focus
    const dropzone = page.locator('.dropzone');
    await dropzone.focus();
    await expect(dropzone).toBeFocused();
  });

  test('3D Preview mode renders voxels, thickness, layers, inspector, exports, and large 128x128 builds', async ({ page }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await expect(page.locator('.stats-strip')).toBeVisible();

    // Switch to 3D Preview tab
    await page.getByRole('tab', { name: '3D Preview' }).click();
    const canvas3d = page.locator('canvas[aria-label="Interactive 3D Minecraft voxel blueprint"]');
    await expect(canvas3d).toBeVisible({ timeout: 15000 });

    // Verify initial 1-block-thick Alpine Sunset (64x48 = 3,072 cubes)
    await expect(page.locator('.voxel3d-panel')).toContainText('3,072 visible cubes (64×48×1)');

    // Test camera presets & scene toggles
    for (const label of ['Front', 'Side', 'Top', 'Isometric', 'Reset Camera']) {
      await page.locator('.voxel3d-panel').getByRole('button', { name: label }).click();
    }
    await page.locator('.voxel3d-panel').getByRole('button', { name: 'Outlines' }).click();
    await page.locator('.voxel3d-panel').getByRole('button', { name: 'Outlines' }).click();
    await page.locator('.voxel3d-panel').getByRole('button', { name: 'Lighting' }).click();
    await page.locator('.voxel3d-panel').getByRole('button', { name: 'Lighting' }).click();

    // Adjust Block Thickness to 3
    const thickSlider = page.locator('#v3d-thickness');
    await thickSlider.fill('3');
    await expect(page.locator('.voxel3d-panel')).toContainText('9,216 visible cubes (64×48×3)');

    // Test Construction View (Focus Current Layer) + Exploded View
    await page.locator('#v3d-view-mode').selectOption('focus');
    await expect(page.locator('.voxel3d-panel')).toContainText('Layer Viewer: 48 / 48');
    await page.locator('#v3d-exploded').check();
    await page.locator('#v3d-view-mode').selectOption('full');
    await expect(page.locator('.voxel3d-panel')).toContainText('9,216 visible cubes (64×48×3)');

    // Unexplode and frame Front view, then click center of 3D canvas to inspect a voxel cube
    await page.locator('#v3d-exploded').uncheck();
    await page.locator('.voxel3d-panel').getByRole('button', { name: 'Front' }).click();
    await page.waitForTimeout(150);
    const box = await canvas3d.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.locator('.voxel3d-panel')).toContainText(/X:\d+ Y:\d+ Z:\d+ • Layer \d+\/48/);

    // Reset thickness to 1 for fast export verification
    await thickSlider.fill('1');

    // Export 3D Model (.GLB)
    const [glbDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export 3D Model (.GLB)' }).click(),
    ]);
    expect(glbDownload.suggestedFilename()).toMatch(/-3d\.glb$/);
    const glbPath = await glbDownload.path();
    const glbMagic = fs.readFileSync(glbPath!).subarray(0, 4).toString('ascii');
    expect(glbMagic).toBe('glTF');

    // Export Block Coordinates (.CSV)
    const [coordsDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export Block Coords (.CSV)' }).click(),
    ]);
    expect(coordsDownload.suggestedFilename()).toMatch(/-voxel-coordinates\.csv$/);
    const coordsCsv = fs.readFileSync((await coordsDownload.path())!, 'utf8');
    expect(coordsCsv).toContain('X,Y,Z,Layer,Material Name,Block ID,Hex Color');

    // Export Layer Guide (.PDF)
    const [layerPdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export Layer Guide (.PDF)' }).click(),
    ]);
    expect(layerPdfDownload.suggestedFilename()).toMatch(/-layer-guide\.pdf$/);
    const pdfMagic = fs.readFileSync((await layerPdfDownload.path())!).subarray(0, 5).toString('ascii');
    expect(pdfMagic).toBe('%PDF-');

    // Switch back to 2D Blueprint tab and confirm 2D canvas remains intact
    await page.getByRole('tab', { name: 'Blueprint' }).click();
    await expect(page.locator('canvas[aria-label="Generated Minecraft block blueprint preview"]')).toBeVisible();

    // Test large 128x128 blueprint in 3D mode
    await page.getByRole('button', { name: 'Aspect Locked' }).click();
    await page.locator('#bp-width').fill('128');
    await page.locator('#bp-height').fill('128');
    await expect(page.locator('.stats-strip')).toContainText('16,384');
    await page.getByRole('tab', { name: '3D Preview' }).click();
    await expect(page.locator('.voxel3d-panel')).toContainText('16,384 visible cubes (128×128×1)');

    // Check mobile viewport responsiveness in 3D Preview
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Build Step Mode supports row navigation, origin switch, 3D sync, progress persistence, and PDF/CSV exports', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Build Step Mode' }).click();

    const stepPanel = page.locator('[aria-label="Build Step Mode guided construction workspace"]');
    await expect(stepPanel).toBeVisible();
    await expect(stepPanel).toContainText('STEP 1 OF 48');
    await expect(stepPanel).toContainText('Build Row Y = 1');

    // Switch coordinate origin to Top-Left and back
    await page.locator('#bs-origin').selectOption('top-left');
    await expect(stepPanel).toContainText('Build Row Y = 48');
    await page.locator('#bs-origin').selectOption('bottom-left');
    await expect(stepPanel).toContainText('Build Row Y = 1');

    // Smart navigation: Next Step, Go to Step 12, ArrowRight -> Step 13
    await stepPanel.getByRole('button', { name: 'Next Step' }).click();
    await expect(stepPanel).toContainText('STEP 2 OF 48');
    await page.locator('#bs-goto').fill('12');
    await stepPanel.getByRole('button', { name: 'Go', exact: true }).click();
    await expect(stepPanel).toContainText('STEP 12 OF 48');
    await stepPanel.focus();
    await page.keyboard.press('ArrowRight');
    await expect(stepPanel).toContainText('STEP 13 OF 48');

    // Mark individual block in enlarged row canvas
    const rowCanvas = stepPanel.locator('canvas[aria-label="Enlarged block row for step 13"]');
    await rowCanvas.scrollIntoViewIfNeeded();
    await rowCanvas.click({ position: { x: 20, y: 34 } });
    await expect(stepPanel).toContainText(/X:\d+ Y:13 Z:1/);

    // Mark row complete -> advances to Step 14 & persists to localStorage
    await stepPanel.getByRole('button', { name: 'Mark Row Complete' }).click();
    await expect(stepPanel).toContainText('STEP 14 OF 48');

    // Undo and re-mark
    await stepPanel.getByRole('button', { name: 'Undo' }).click();
    await stepPanel.getByRole('button', { name: 'Mark Row Complete' }).click();

    // Open optional synchronized 3D construction view
    await stepPanel.getByRole('button', { name: 'Show 3D Construction View' }).click();
    await expect(stepPanel.locator('canvas[aria-label="Synchronized 3D wall construction progress"]')).toBeVisible({ timeout: 15000 });
    await expect(stepPanel).toContainText('3D Step Sync • Green frame = Step 15');

    // Export Step Materials CSV, Printable Step Guide PDF, and Progress JSON
    const [csvDl] = await Promise.all([
      page.waitForEvent('download'),
      stepPanel.getByRole('button', { name: 'Download Step Materials (.CSV)' }).click(),
    ]);
    expect(csvDl.suggestedFilename()).toMatch(/-step-15-materials\.csv$/);

    const [pdfDl] = await Promise.all([
      page.waitForEvent('download'),
      stepPanel.getByRole('button', { name: 'Export Printable Step Guide (.PDF)' }).click(),
    ]);
    expect(pdfDl.suggestedFilename()).toMatch(/-step-15-guide\.pdf$/);
    expect(fs.readFileSync((await pdfDl.path())!).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const [jsonDl] = await Promise.all([
      page.waitForEvent('download'),
      stepPanel.getByRole('button', { name: 'Export Progress (.JSON)' }).click(),
    ]);
    expect(jsonDl.suggestedFilename()).toMatch(/^blockblueprint-progress-64x48\.json$/);

    // Reload browser and confirm saved progress restores cleanly
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Build Step Mode' }).click();
    await expect(stepPanel).toContainText('STEP 15 OF 48');
    await expect(stepPanel).toContainText('Restored saved local progress');

    // Confirm Reset Progress works
    await stepPanel.getByRole('button', { name: 'Reset Progress' }).click();
    await stepPanel.getByRole('button', { name: 'Confirm Reset' }).click();
    await expect(stepPanel).toContainText('STEP 1 OF 48');
    await expect(stepPanel).toContainText('0 of 3,072 blocks placed');

    // Mobile overflow check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
