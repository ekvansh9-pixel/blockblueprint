import { jsPDF } from 'jspdf';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BlueprintResult } from './imageProcessor';
import { formatStacks } from './materials';
import { getPaletteById, type BlockMaterial } from './palettes';
import { buildVoxelModel, type LayerAxis, type VoxelModelData } from './voxel3d';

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

/**
 * Export the current 3D voxel model as a binary .GLB file grouped by block material.
 */
export async function exportVoxelGlb(
  blueprint: BlueprintResult,
  thickness: number,
  projectName: string
): Promise<void> {
  const model = buildVoxelModel(blueprint, thickness, 'y', blueprint.height, 'full');
  const scene = new THREE.Scene();
  scene.name = sanitizeFilename(projectName);

  const byBlock = new Map<
    string,
    { block: BlockMaterial; positions: [number, number, number][] }
  >();

  const offsetX = model.width / 2 - 0.5;
  const offsetZ = model.thickness / 2 - 0.5;

  for (const v of model.visibleBlocks) {
    let entry = byBlock.get(v.block.id);
    if (!entry) {
      entry = { block: v.block, positions: [] };
      byBlock.set(v.block.id, entry);
    }
    entry.positions.push([v.x - offsetX, v.y + 0.5, v.z - offsetZ]);
  }

  const baseBox = new THREE.BoxGeometry(1, 1, 1);
  const geometriesToDispose: THREE.BufferGeometry[] = [baseBox];
  const materialsToDispose: THREE.Material[] = [];

  for (const { block, positions } of byBlock.values()) {
    const parts: THREE.BufferGeometry[] = [];
    for (const [px, py, pz] of positions) {
      const g = baseBox.clone();
      g.translate(px, py, pz);
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) continue;

    geometriesToDispose.push(merged);
    const mat = new THREE.MeshStandardMaterial({
      name: block.name,
      color: new THREE.Color(block.hex),
      roughness: 0.85,
      metalness: 0.05,
    });
    materialsToDispose.push(mat);

    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = block.id;
    scene.add(mesh);
  }

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('Expected binary GLB ArrayBuffer output.'));
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });

  for (const g of geometriesToDispose) g.dispose();
  for (const m of materialsToDispose) m.dispose();

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  triggerDownload(blob, `${sanitizeFilename(projectName)}-3d.glb`);
}

/**
 * Export every placed voxel coordinate (X, Y, Z, Layer, Material) to CSV.
 */
export function exportVoxelCoordinatesCsv(
  blueprint: BlueprintResult,
  thickness: number,
  layerAxis: LayerAxis,
  projectName: string
): void {
  const model = buildVoxelModel(
    blueprint,
    thickness,
    layerAxis,
    layerAxis === 'y' ? blueprint.height : thickness,
    'full'
  );

  const lines: string[] = [
    'X,Y,Z,Layer,Material Name,Block ID,Hex Color',
  ];

  for (const v of model.visibleBlocks) {
    lines.push(
      [
        v.x + 1,
        v.y + 1,
        v.z + 1,
        v.layer,
        escapeCsv(v.block.name),
        escapeCsv(v.block.id),
        escapeCsv(v.block.hex),
      ].join(',')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `${sanitizeFilename(projectName)}-voxel-coordinates.csv`);
}

/**
 * Export 3D material quantities scaled by the active thickness.
 */
export function export3dMaterialsCsv(
  modelData: VoxelModelData,
  projectName: string
): void {
  const headers = [
    'Material Name',
    'Block ID',
    'Category',
    'Hex Color',
    '3D Quantity',
    'Stacks (64)',
    'Remainder',
    'Shulker Boxes',
    'Share (%)',
  ];

  const rows = modelData.full3dMaterials.items.map((item) => [
    escapeCsv(item.block.name),
    escapeCsv(item.block.id),
    escapeCsv(item.block.category),
    escapeCsv(item.block.hex),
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
    modelData.totalModelBlocks,
    Math.floor(modelData.totalModelBlocks / 64),
    modelData.totalModelBlocks % 64,
    Number((modelData.totalModelBlocks / (64 * 27)).toFixed(2)),
    100,
  ]);

  const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(projectName)}-3d-materials.csv`);
}

/**
 * Export a printable multi-page Layer-by-Layer Construction Guide PDF.
 */
export function exportLayerGuidePdf(
  blueprint: BlueprintResult,
  thickness: number,
  layerAxis: LayerAxis,
  projectName: string
): void {
  const model = buildVoxelModel(
    blueprint,
    thickness,
    layerAxis,
    layerAxis === 'y' ? blueprint.height : thickness,
    'full'
  );
  const palette = getPaletteById(blueprint.paletteId);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('BlockBlueprint — Layer-by-Layer 3D Construction Guide', margin, 11.5);

  doc.setTextColor(28, 31, 29);
  doc.setFontSize(11);
  doc.text(`Project: ${projectName}`, margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 82, 78);
  doc.text(
    `3D Size: ${model.width} × ${model.height} × ${model.thickness} blocks  |  Total Cubes: ${model.totalModelBlocks.toLocaleString()}  |  Layers (${layerAxis.toUpperCase()}): ${model.totalLayers}`,
    margin,
    32
  );
  doc.text(`Palette: ${palette.name}`, margin, 37.5);

  // Group voxels by layer
  const byLayer = new Map<number, typeof model.visibleBlocks>();
  for (const v of model.visibleBlocks) {
    let arr = byLayer.get(v.layer);
    if (!arr) {
      arr = [];
      byLayer.set(v.layer, arr);
    }
    arr.push(v);
  }

  let y = 46;
  const maxY = pageHeight - 16;

  for (let layerNum = 1; layerNum <= model.totalLayers; layerNum++) {
    const voxels = byLayer.get(layerNum) ?? [];
    if (voxels.length === 0) continue;

    // Count layer materials
    const counts = new Map<string, { name: string; hex: string; count: number }>();
    for (const v of voxels) {
      const existing = counts.get(v.block.id);
      if (existing) existing.count++;
      else counts.set(v.block.id, { name: v.block.name, hex: v.block.hex, count: 1 });
    }
    const sortedMats = Array.from(counts.values()).sort((a, b) => b.count - a.count);

    // Run-length summary of first X row (bottom-up build sequence)
    const sortedVoxels = [...voxels].sort((a, b) =>
      a.z !== b.z ? a.z - b.z : a.y !== b.y ? a.y - b.y : a.x - b.x
    );
    const runs: string[] = [];
    let curName = sortedVoxels[0].block.name;
    let curLen = 0;
    let curXStart = sortedVoxels[0].x + 1;
    let prevX = sortedVoxels[0].x - 1;
    let prevY = sortedVoxels[0].y;
    let prevZ = sortedVoxels[0].z;

    for (const v of sortedVoxels) {
      const contiguous =
        v.block.name === curName && v.x === prevX + 1 && v.y === prevY && v.z === prevZ;
      if (contiguous) {
        curLen++;
      } else {
        if (curLen > 0) {
          runs.push(curLen === 1 ? `${curName} @X${curXStart}` : `${curLen}× ${curName} (X${curXStart})`);
        }
        curName = v.block.name;
        curLen = 1;
        curXStart = v.x + 1;
      }
      prevX = v.x;
      prevY = v.y;
      prevZ = v.z;
    }
    if (curLen > 0) {
      runs.push(curLen === 1 ? `${curName} @X${curXStart}` : `${curLen}× ${curName} (X${curXStart})`);
    }

    const matSummaryText = sortedMats
      .map((m) => `${m.name}: ${m.count} (${formatStacks(m.count)})`)
      .join('  •  ');
    const sequenceText = `Sequence: ${runs.slice(0, 18).join(', ')}${runs.length > 18 ? ` … (+${runs.length - 18} more runs)` : ''}`;

    const matLines = doc.splitTextToSize(matSummaryText, contentWidth - 4);
    const seqLines = doc.splitTextToSize(sequenceText, contentWidth - 4);
    const blockHeight = 9 + matLines.length * 4 + seqLines.length * 3.8 + 4;

    if (y + blockHeight > maxY) {
      doc.addPage();
      y = 18;
    }

    doc.setFillColor(242, 241, 236);
    doc.rect(margin, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(28, 31, 29);
    doc.text(
      `Layer ${layerNum} of ${model.totalLayers} (${layerAxis === 'y' ? `Height Y=${layerNum}` : `Depth Z=${layerNum}`}) — ${voxels.length.toLocaleString()} blocks`,
      margin + 2,
      y + 4.5
    );

    y += 8.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(45, 50, 47);
    doc.text(matLines, margin + 2, y);
    y += matLines.length * 4;

    doc.setFontSize(7.6);
    doc.setTextColor(92, 98, 94);
    doc.text(seqLines, margin + 2, y);
    y += seqLines.length * 3.8 + 3;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 125, 122);
    doc.text(
      `BlockBlueprint 3D Layer Guide • ${model.width}×${model.height}×${model.thickness} • Page ${i} of ${totalPages}`,
      margin,
      pageHeight - 8
    );
  }

  doc.save(`${sanitizeFilename(projectName)}-layer-guide.pdf`);
}
