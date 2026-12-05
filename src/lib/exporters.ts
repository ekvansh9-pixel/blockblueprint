import { jsPDF } from 'jspdf';
import { renderBlueprintToCanvas } from './blueprintRenderer';
import type { BlueprintResult } from './imageProcessor';
import { formatStacks } from './materials';
import { getPaletteById } from './palettes';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'blockblueprint'
  );
}

export function exportBlueprintPng(
  blueprint: BlueprintResult,
  options: {
    projectName: string;
    showGrid: boolean;
    previewBackground: 'light' | 'dark';
    blockStyle: 'shaded' | 'flat';
  }
): void {
  const maxDim = Math.max(blueprint.width, blueprint.height);
  // Pick a crisp cell size capped to avoid exceeding browser canvas limits
  const cellSize = maxDim <= 48 ? 24 : maxDim <= 96 ? 16 : maxDim <= 192 ? 10 : 6;

  const gridCanvas = document.createElement('canvas');
  renderBlueprintToCanvas(gridCanvas, blueprint, {
    cellSize,
    showGrid: options.showGrid,
    showCoordinates: true,
    previewBackground: options.previewBackground,
    blockStyle: options.blockStyle,
  });

  const footerHeight = 52;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = Math.max(gridCanvas.width, 640);
  exportCanvas.height = gridCanvas.height + footerHeight;

  const ctx = exportCanvas.getContext('2d');
  if (!ctx) return;

  const isDark = options.previewBackground === 'dark';
  ctx.fillStyle = isDark ? '#141715' : '#FAF9F5';
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

  const offsetX = Math.floor((exportCanvas.width - gridCanvas.width) / 2);
  ctx.drawImage(gridCanvas, offsetX, 0);

  // Clean footer bar
  ctx.fillStyle = isDark ? '#1E2220' : '#EFECE4';
  ctx.fillRect(0, gridCanvas.height, exportCanvas.width, footerHeight);

  const palette = getPaletteById(blueprint.paletteId);
  ctx.fillStyle = isDark ? '#E8ECE9' : '#1C1F1D';
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `BlockBlueprint — ${blueprint.width} × ${blueprint.height} blocks (${blueprint.materials.totalBlocks.toLocaleString()} total, ${blueprint.materials.uniqueMaterials} materials)`,
    16,
    gridCanvas.height + 19
  );
  ctx.fillStyle = isDark ? '#9DA5A0' : '#5A605C';
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Palette: ${palette.shortName} | Generated locally in browser with BlockBlueprint`,
    16,
    gridCanvas.height + 37
  );

  exportCanvas.toBlob((blob) => {
    if (blob) {
      triggerDownload(blob, `${sanitizeFilename(options.projectName)}-blueprint.png`);
    }
    gridCanvas.width = 0;
    gridCanvas.height = 0;
    exportCanvas.width = 0;
    exportCanvas.height = 0;
  }, 'image/png');
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportMaterialsCsv(blueprint: BlueprintResult, projectName: string): void {
  const headers = [
    'Material Name',
    'Block ID',
    'Category',
    'Hex Color',
    'Quantity',
    'Stacks (64)',
    'Remainder',
    'Shulker Boxes',
    'Share (%)',
  ];

  const rows = blueprint.materials.items.map((item) => [
    escapeCsvField(item.block.name),
    escapeCsvField(item.block.id),
    escapeCsvField(item.block.category),
    escapeCsvField(item.block.hex),
    item.count,
    item.stacks,
    item.remainder,
    item.shulkerBoxes,
    item.percentage,
  ]);

  rows.push([
    'TOTAL',
    '',
    '',
    '',
    blueprint.materials.totalBlocks,
    Math.floor(blueprint.materials.totalBlocks / 64),
    blueprint.materials.totalBlocks % 64,
    Number((blueprint.materials.totalBlocks / (64 * 27)).toFixed(2)),
    100,
  ]);

  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(projectName)}-materials.csv`);
}

export function exportConstructionGuidePdf(
  blueprint: BlueprintResult,
  options: {
    projectName: string;
    blockStyle: 'shaded' | 'flat';
  }
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const palette = getPaletteById(blueprint.paletteId);

  // Header
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('BlockBlueprint — Printable Construction Guide', margin, 11.5);

  // Metadata summary box
  doc.setTextColor(28, 31, 29);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`Project: ${options.projectName}`, margin, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 82, 78);
  doc.text(
    `Dimensions: ${blueprint.width} × ${blueprint.height} blocks   |   Total Blocks: ${blueprint.materials.totalBlocks.toLocaleString()}   |   Unique Materials: ${blueprint.materials.uniqueMaterials}`,
    margin,
    33
  );
  doc.text(`Palette: ${palette.name}`, margin, 38.5);
  doc.setFontSize(8);
  doc.text(palette.compatibilityNote, margin, 43.5, { maxWidth: contentWidth });

  // Render crisp diagram onto offscreen canvas to embed
  const maxDim = Math.max(blueprint.width, blueprint.height);
  const cellSize = maxDim <= 64 ? 18 : maxDim <= 128 ? 10 : 6;
  const diagramCanvas = document.createElement('canvas');
  renderBlueprintToCanvas(diagramCanvas, blueprint, {
    cellSize,
    showGrid: true,
    showCoordinates: true,
    previewBackground: 'light',
    blockStyle: options.blockStyle,
  });

  const imgData = diagramCanvas.toDataURL('image/png');
  const maxImgW = contentWidth;
  const maxImgH = 145;
  const ratio = Math.min(maxImgW / diagramCanvas.width, maxImgH / diagramCanvas.height);
  const drawW = diagramCanvas.width * ratio;
  const drawH = diagramCanvas.height * ratio;
  const drawX = margin + (contentWidth - drawW) / 2;
  const drawY = 51;

  doc.setDrawColor(210, 212, 206);
  doc.rect(drawX - 1, drawY - 1, drawW + 2, drawH + 2);
  doc.addImage(imgData, 'PNG', drawX, drawY, drawW, drawH);

  diagramCanvas.width = 0;
  diagramCanvas.height = 0;

  // Build Strategy Tips
  const tipY = drawY + drawH + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(28, 31, 29);
  doc.text('Recommended Building Workflow', margin, tipY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(65, 70, 67);
  const tips = [
    '1. Gather materials using the checklist on the next page (64-block stack counts included).',
    '2. Build from bottom row up (or anchor a 16×16 green chunk grid frame first for large builds).',
    '3. Use temporary scaffolding blocks (dirt/sand) when aligning floating or irregular silhouettes.',
  ];
  tips.forEach((line, idx) => {
    doc.text(line, margin, tipY + 6 + idx * 5);
  });

  // Page 2+: Materials Checklist
  doc.addPage();
  let y = 20;

  const drawTableHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(28, 31, 29);
    doc.text('Materials Checklist & Stack Requirements', margin, 14);

    doc.setFillColor(240, 239, 233);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 44, 42);
    doc.text('Done', margin + 2, y + 5.5);
    doc.text('Color', margin + 14, y + 5.5);
    doc.text('Block Material', margin + 28, y + 5.5);
    doc.text('Category', margin + 88, y + 5.5);
    doc.text('Blocks', margin + 124, y + 5.5);
    doc.text('Stacks (64)', margin + 146, y + 5.5);
    doc.text('Share', margin + 173, y + 5.5);
    y += 9;
  };

  drawTableHeader();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);

  for (const item of blueprint.materials.items) {
    if (y > pageHeight - 18) {
      doc.addPage();
      y = 20;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
    }

    // Checkbox
    doc.setDrawColor(130, 136, 132);
    doc.rect(margin + 3.5, y + 1.2, 3.5, 3.5);

    // Color swatch
    doc.setFillColor(item.block.rgb.r, item.block.rgb.g, item.block.rgb.b);
    doc.setDrawColor(160, 160, 160);
    doc.rect(margin + 14, y + 0.8, 7, 4.5, 'FD');

    doc.setTextColor(28, 31, 29);
    doc.text(item.block.name, margin + 28, y + 4.3);

    doc.setTextColor(90, 96, 92);
    doc.text(item.block.category, margin + 88, y + 4.3);

    doc.setTextColor(28, 31, 29);
    doc.text(item.count.toLocaleString(), margin + 124, y + 4.3);
    doc.text(formatStacks(item.count), margin + 146, y + 4.3);
    doc.text(`${item.percentage}%`, margin + 173, y + 4.3);

    doc.setDrawColor(232, 232, 226);
    doc.line(margin, y + 6.4, margin + contentWidth, y + 6.4);
    y += 6.8;
  }

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 125, 122);
    doc.text(
      `BlockBlueprint • ${blueprint.width}×${blueprint.height} • Page ${i} of ${totalPages}`,
      margin,
      pageHeight - 8
    );
  }

  doc.save(`${sanitizeFilename(options.projectName)}-construction-guide.pdf`);
}
