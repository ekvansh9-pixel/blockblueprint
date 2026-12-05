import { jsPDF } from 'jspdf';
import { renderBlueprintToCanvas } from './blueprintRenderer';
import {
  computeRowRuns,
  getDisplayY,
  getRowCells,
  stepToImageRow,
  type OriginMode,
  type StepMaterialRow,
} from './buildSteps';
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

function escapeCsv(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportStepMaterialsCsv(
  rows: StepMaterialRow[],
  currentStep: number,
  totalSteps: number,
  projectName: string
): void {
  const headers = [
    'Material Name',
    'Block ID',
    'Category',
    'Hex Color',
    `Step ${currentStep} of ${totalSteps} Qty`,
    'Remaining Qty',
    'Total Blueprint Qty',
    'Total Stacks (64)',
  ];

  const csvRows = rows.map((r) => [
    escapeCsv(r.block.name),
    escapeCsv(r.block.id),
    escapeCsv(r.block.category),
    escapeCsv(r.block.hex),
    r.stepCount,
    r.remainingCount,
    r.totalCount,
    escapeCsv(formatStacks(r.totalCount)),
  ]);

  const csv =
    '\uFEFF' + [headers.join(','), ...csvRows.map((row) => row.join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(projectName)}-step-${currentStep}-materials.csv`);
}

export function exportStepConstructionPdf(
  blueprint: BlueprintResult,
  options: {
    projectName: string;
    currentStep: number;
    zDepth: number;
    thickness: number;
    originMode: OriginMode;
    materials: StepMaterialRow[];
  }
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const palette = getPaletteById(blueprint.paletteId);
  const totalSteps = blueprint.height;
  const imageRow = stepToImageRow(options.currentStep, blueprint.height);
  const displayY = getDisplayY(imageRow, blueprint.height, options.originMode);

  // Header
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('BlockBlueprint — Guided Build Step Sheet', margin, 11.5);

  doc.setTextColor(28, 31, 29);
  doc.setFontSize(11);
  doc.text(
    `Project: ${options.projectName}  •  STEP ${options.currentStep} OF ${totalSteps} (Row Y = ${displayY})`,
    margin,
    26
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(75, 82, 78);
  doc.text(
    `Dimensions: ${blueprint.width} × ${blueprint.height} × ${options.thickness}  |  Origin: ${options.originMode === 'bottom-left' ? 'Bottom-Left (Y=1 bottom)' : 'Top-Left (Y=1 top)'}  |  Depth Z: ${options.zDepth}`,
    margin,
    32
  );
  doc.text(`Palette: ${palette.name}`, margin, 37.5);

  // Render full color block grid with active step row highlighted
  const maxDim = Math.max(blueprint.width, blueprint.height);
  const cellSize = maxDim <= 64 ? 16 : maxDim <= 128 ? 9 : 5;
  const gridCanvas = document.createElement('canvas');
  renderBlueprintToCanvas(gridCanvas, blueprint, {
    cellSize,
    showGrid: true,
    showCoordinates: true,
    previewBackground: 'light',
    blockStyle: 'shaded',
  });

  // Highlight active row on exported canvas
  const gCtx = gridCanvas.getContext('2d');
  if (gCtx) {
    const pad = Math.max(20, Math.min(36, Math.round(cellSize * 1.4)));
    gCtx.strokeStyle = '#D92D20';
    gCtx.lineWidth = Math.max(2, cellSize * 0.2);
    gCtx.strokeRect(pad, pad + imageRow * cellSize, blueprint.width * cellSize, cellSize);
  }

  const imgData = gridCanvas.toDataURL('image/png');
  const maxImgH = 110;
  const ratio = Math.min(contentWidth / gridCanvas.width, maxImgH / gridCanvas.height);
  const drawW = gridCanvas.width * ratio;
  const drawH = gridCanvas.height * ratio;
  const drawX = margin + (contentWidth - drawW) / 2;
  const drawY = 43;

  doc.setDrawColor(200, 202, 196);
  doc.rect(drawX - 1, drawY - 1, drawW + 2, drawH + 2);
  doc.addImage(imgData, 'PNG', drawX, drawY, drawW, drawH);
  gridCanvas.width = 0;
  gridCanvas.height = 0;

  // Current step enlarged block strip + run-length instructions
  let y = drawY + drawH + 10;
  const rowCells = getRowCells(blueprint, options.currentStep, options.zDepth, options.originMode);
  const runs = computeRowRuns(rowCells);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(28, 31, 29);
  doc.text(`Step ${options.currentStep} Row Strip (X = 1 .. ${blueprint.width}, Y = ${displayY})`, margin, y);
  y += 4;

  const stripCellW = Math.min(5, contentWidth / Math.max(1, rowCells.length));
  const stripH = Math.max(4, Math.min(8, stripCellW * 1.3));
  for (let i = 0; i < rowCells.length; i++) {
    const c = rowCells[i];
    const cx = margin + i * stripCellW;
    if (c.block) {
      doc.setFillColor(c.block.rgb.r, c.block.rgb.g, c.block.rgb.b);
      doc.setDrawColor(90, 95, 92);
      doc.rect(cx, y, stripCellW, stripH, 'FD');
    } else {
      doc.setDrawColor(200, 200, 200);
      doc.rect(cx, y, stripCellW, stripH);
    }
  }
  y += stripH + 6;

  const runText = runs
    .map((r) =>
      r.block
        ? `${r.count}× ${r.block.name} (X${r.startX}${r.endX > r.startX ? `–${r.endX}` : ''})`
        : `${r.count}× Air`
    )
    .join('  →  ');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(55, 60, 57);
  const runLines = doc.splitTextToSize(`Placement sequence: ${runText}`, contentWidth);
  doc.text(runLines, margin, y);
  y += runLines.length * 4 + 6;

  // Materials Summary Table (Current Step, Remaining, Total)
  const drawMatHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(28, 31, 29);
    doc.text('Materials Summary (Current Step vs. Remaining & Total)', margin, y);
    y += 4;
    doc.setFillColor(240, 239, 233);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFontSize(8.2);
    doc.text('Color', margin + 2, y + 5);
    doc.text('Material Name', margin + 16, y + 5);
    doc.text(`Step ${options.currentStep}`, margin + 102, y + 5);
    doc.text('Remaining', margin + 128, y + 5);
    doc.text('Total Build', margin + 156, y + 5);
    y += 8.5;
  };

  if (y > pageHeight - 35) {
    doc.addPage();
    y = 18;
  }
  drawMatHeader();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const item of options.materials) {
    if (y > pageHeight - 16) {
      doc.addPage();
      y = 18;
      drawMatHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
    }
    doc.setFillColor(item.block.rgb.r, item.block.rgb.g, item.block.rgb.b);
    doc.setDrawColor(150, 150, 150);
    doc.rect(margin + 2, y + 0.8, 7, 4.2, 'FD');

    doc.setTextColor(28, 31, 29);
    doc.text(item.block.name, margin + 16, y + 4);
    doc.text(String(item.stepCount), margin + 102, y + 4);
    doc.text(item.remainingCount.toLocaleString(), margin + 128, y + 4);
    doc.text(item.totalCount.toLocaleString(), margin + 156, y + 4);

    doc.setDrawColor(232, 232, 226);
    doc.line(margin, y + 6, margin + contentWidth, y + 6);
    y += 6.4;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 125, 122);
    doc.text(
      `BlockBlueprint Guided Construction • Step ${options.currentStep}/${totalSteps} • Page ${i} of ${totalPages}`,
      margin,
      pageHeight - 8
    );
  }

  doc.save(`${sanitizeFilename(options.projectName)}-step-${options.currentStep}-guide.pdf`);
}
