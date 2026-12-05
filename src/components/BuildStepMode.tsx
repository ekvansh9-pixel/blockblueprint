import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trackEvent } from '../lib/analytics';
import {
  calculateStepMaterials,
  clearProgressFromStorage,
  computeRowRuns,
  getBlueprintFingerprint,
  getDisplayY,
  getRowCells,
  imageRowToStep,
  loadProgressFromStorage,
  saveProgressToStorage,
  stepToImageRow,
  type OriginMode,
  type SavedBuildProgress,
  type StepBlockCell,
} from '../lib/buildSteps';
import { isDarkColor } from '../lib/color';
import type { BlueprintResult } from '../lib/imageProcessor';
import { getMaxAllowedThickness } from '../lib/voxel3d';

const Step3DProgressView = lazy(() => import('./Step3DProgressView'));

export interface BuildStepModeProps {
  blueprint: BlueprintResult;
  projectName: string;
}

export default function BuildStepMode({
  blueprint,
  projectName,
}: BuildStepModeProps) {
  const fingerprint = useMemo(() => getBlueprintFingerprint(blueprint), [blueprint]);
  const totalSteps = blueprint.height;
  const maxThickness = useMemo(() => getMaxAllowedThickness(blueprint), [blueprint]);

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [originMode, setOriginMode] = useState<OriginMode>('bottom-left');
  const [thickness, setThickness] = useState<number>(1);
  const [activeZLayer, setActiveZLayer] = useState<number>(1);
  const [completedGridSet, setCompletedGridSet] = useState<Set<number>>(() => new Set());
  const [undoStack, setUndoStack] = useState<number[][]>([]);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [restoredNotice, setRestoredNotice] = useState<boolean>(false);

  const [inspectedCell, setInspectedCell] = useState<StepBlockCell | null>(null);
  const [clickMarksBlock, setClickMarksBlock] = useState<boolean>(true);
  const [show3DProgress, setShow3DProgress] = useState<boolean>(false);
  const [showFutureGhost3D, setShowFutureGhost3D] = useState<boolean>(true);
  const [goToInput, setGoToInput] = useState<string>('1');

  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedFingerprintRef = useRef<string>('');

  // Load saved progress whenever blueprint fingerprint changes
  useEffect(() => {
    const saved = loadProgressFromStorage(fingerprint);
    if (saved && saved.width === blueprint.width && saved.height === blueprint.height) {
      setCurrentStep(Math.max(1, Math.min(totalSteps, saved.currentStep || 1)));
      setOriginMode(saved.originMode === 'top-left' ? 'top-left' : 'bottom-left');
      setCompletedGridSet(new Set(saved.completedGridIndices));
      setRestoredNotice(saved.completedGridIndices.length > 0);
    } else {
      setCurrentStep(1);
      setCompletedGridSet(new Set());
      setRestoredNotice(false);
    }
    setUndoStack([]);
    setConfirmReset(false);
    setInspectedCell(null);
    setThickness(1);
    setActiveZLayer(1);
    hydratedFingerprintRef.current = fingerprint;
  }, [fingerprint, blueprint.width, blueprint.height, totalSteps]);

  useEffect(() => {
    setGoToInput(String(currentStep));
  }, [currentStep]);

  // Persist progress automatically to localStorage
  useEffect(() => {
    if (hydratedFingerprintRef.current !== fingerprint) return;
    const completedSteps: number[] = [];
    for (let step = 1; step <= totalSteps; step++) {
      const gy = stepToImageRow(step, blueprint.height);
      let rowHasBlock = false;
      let rowDone = true;
      for (let x = 0; x < blueprint.width; x++) {
        const idx = gy * blueprint.width + x;
        if (blueprint.grid[idx]) {
          rowHasBlock = true;
          if (!completedGridSet.has(idx)) {
            rowDone = false;
            break;
          }
        }
      }
      if (rowHasBlock && rowDone) completedSteps.push(step);
    }

    const payload: SavedBuildProgress = {
      version: 1,
      fingerprint,
      width: blueprint.width,
      height: blueprint.height,
      currentStep,
      completedSteps,
      completedGridIndices: Array.from(completedGridSet),
      originMode,
      updatedAt: new Date().toISOString(),
    };
    saveProgressToStorage(payload);
  }, [fingerprint, blueprint, currentStep, completedGridSet, originMode, totalSteps]);

  const rowCells = useMemo(
    () => getRowCells(blueprint, currentStep, activeZLayer, originMode),
    [blueprint, currentStep, activeZLayer, originMode]
  );

  const rowRuns = useMemo(() => computeRowRuns(rowCells), [rowCells]);

  const stepMaterials = useMemo(
    () => calculateStepMaterials(blueprint, currentStep, completedGridSet, thickness),
    [blueprint, currentStep, completedGridSet, thickness]
  );

  const currentStepMaterials = useMemo(
    () => stepMaterials.filter((m) => m.stepCount > 0),
    [stepMaterials]
  );

  const currentImageRow = stepToImageRow(currentStep, blueprint.height);
  const currentDisplayY = getDisplayY(currentImageRow, blueprint.height, originMode);

  // Progress counts
  const progressStats = useMemo(() => {
    let placedCount = 0;
    let stepNonAir = 0;
    let stepDoneCount = 0;

    for (let i = 0; i < blueprint.grid.length; i++) {
      if (blueprint.grid[i] && completedGridSet.has(i)) {
        placedCount++;
      }
    }
    for (const c of rowCells) {
      if (c.block) {
        stepNonAir++;
        if (completedGridSet.has(c.gridIndex)) {
          stepDoneCount++;
        }
      }
    }

    const totalNonAir = Math.max(1, blueprint.materials.totalBlocks);
    const pct = Math.min(100, Math.round((placedCount / totalNonAir) * 100));
    const isRowComplete = stepNonAir > 0 ? stepDoneCount === stepNonAir : true;

    return {
      placedCount,
      totalNonAir: blueprint.materials.totalBlocks,
      pct,
      stepNonAir,
      stepDoneCount,
      isRowComplete,
    };
  }, [blueprint, completedGridSet, rowCells]);

  const pushUndo = useCallback((prevSet: Set<number>) => {
    setUndoStack((stack) => [...stack.slice(-24), Array.from(prevSet)]);
  }, []);

  const handleToggleCell = useCallback(
    (cell: StepBlockCell) => {
      setInspectedCell(cell);
      if (!clickMarksBlock || !cell.block) return;

      setCompletedGridSet((prev) => {
        pushUndo(prev);
        const next = new Set(prev);
        if (next.has(cell.gridIndex)) {
          next.delete(cell.gridIndex);
        } else {
          next.add(cell.gridIndex);
        }
        return next;
      });
    },
    [clickMarksBlock, pushUndo]
  );

  const handleMarkRowComplete = useCallback(
    (advanceAfter: boolean) => {
      setCompletedGridSet((prev) => {
        pushUndo(prev);
        const next = new Set(prev);
        for (const c of rowCells) {
          if (c.block) next.add(c.gridIndex);
        }
        return next;
      });
      if (advanceAfter && currentStep < totalSteps) {
        setCurrentStep((s) => Math.min(totalSteps, s + 1));
      }
      trackEvent('build_step_row_complete', { step: currentStep, total: totalSteps });
    },
    [rowCells, currentStep, totalSteps, pushUndo]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const last = stack[stack.length - 1];
      setCompletedGridSet(new Set(last));
      return stack.slice(0, -1);
    });
  }, []);

  const handleResetProgress = () => {
    setCompletedGridSet(new Set());
    setUndoStack([]);
    setCurrentStep(1);
    setConfirmReset(false);
    setRestoredNotice(false);
    clearProgressFromStorage(fingerprint);
    setStatusMessage('Construction progress reset.');
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const jumpToStep = useCallback(
    (target: number) => {
      if (!Number.isFinite(target)) return;
      const clamped = Math.max(1, Math.min(totalSteps, Math.round(target)));
      setCurrentStep(clamped);
    },
    [totalSteps]
  );

  // Keyboard arrow navigation when focused inside Build Step Mode
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag && ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      jumpToStep(currentStep + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      jumpToStep(currentStep - 1);
    }
  };

  // Draw Enlarged Current Row Canvas
  useEffect(() => {
    const canvas = rowCanvasRef.current;
    if (!canvas) return;

    const cellSize = blueprint.width <= 32 ? 32 : blueprint.width <= 64 ? 26 : 20;
    const rulerTop = 22;
    const w = blueprint.width * cellSize;
    const h = rulerTop + cellSize + 8;

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#141715';
    ctx.fillRect(0, 0, w, h);

    // Coordinate X markers along top
    ctx.fillStyle = '#9da6a0';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tickStep = blueprint.width <= 40 ? 2 : 5;
    for (let i = 0; i < rowCells.length; i++) {
      const xCoord = i + 1;
      if (xCoord === 1 || xCoord === blueprint.width || xCoord % tickStep === 0) {
        ctx.fillText(String(xCoord), i * cellSize + cellSize / 2, rulerTop / 2);
      }
    }

    for (let i = 0; i < rowCells.length; i++) {
      const c = rowCells[i];
      const px = i * cellSize;
      const py = rulerTop;
      const isDone = c.block !== null && completedGridSet.has(c.gridIndex);

      if (!c.block) {
        ctx.fillStyle = i % 2 === 0 ? '#1b201d' : '#222824';
        ctx.fillRect(px, py, cellSize, cellSize);
      } else {
        ctx.fillStyle = c.block.hex;
        ctx.fillRect(px, py, cellSize, cellSize);

        // Bevel shading
        const b = Math.max(1, Math.floor(cellSize * 0.1));
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(px, py, cellSize, b);
        ctx.fillRect(px, py, b, cellSize);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(px, py + cellSize - b, cellSize, b);
        ctx.fillRect(px + cellSize - b, py, b, cellSize);

        if (isDone) {
          ctx.fillStyle = 'rgba(16, 24, 18, 0.42)';
          ctx.fillRect(px, py, cellSize, cellSize);
          ctx.strokeStyle = '#66bb6a';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px + cellSize * 0.25, py + cellSize * 0.52);
          ctx.lineTo(px + cellSize * 0.44, py + cellSize * 0.72);
          ctx.lineTo(px + cellSize * 0.76, py + cellSize * 0.3);
          ctx.stroke();
        }
      }

      // Cell border
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, cellSize - 1, cellSize - 1);

      // Inspected highlight
      if (inspectedCell && inspectedCell.col === c.col) {
        ctx.strokeStyle = c.block && isDarkColor(c.block.rgb.r, c.block.rgb.g, c.block.rgb.b) ? '#FFFFFF' : '#4CAF50';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px + 1.5, py + 1.5, cellSize - 3, cellSize - 3);
      }
    }
  }, [blueprint.width, rowCells, completedGridSet, inspectedCell]);

  // Draw Full Blueprint Progress Map (highlights active row, dims future rows)
  useEffect(() => {
    const canvas = fullCanvasRef.current;
    if (!canvas) return;
    const { width, height, grid } = blueprint;
    const maxDim = Math.max(width, height);
    const cell = maxDim <= 48 ? 8 : maxDim <= 96 ? 5 : 3;
    const canvasW = width * cell;
    const canvasH = height * cell;
    if (canvas.width !== canvasW) canvas.width = canvasW;
    if (canvas.height !== canvasH) canvas.height = canvasH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#111412';
    ctx.fillRect(0, 0, canvasW, canvasH);

    for (let gy = 0; gy < height; gy++) {
      const stepNum = imageRowToStep(gy, height);
      const isCurrent = stepNum === currentStep;
      const isFuture = stepNum > currentStep;
      const py = gy * cell;

      for (let x = 0; x < width; x++) {
        const idx = gy * width + x;
        const block = grid[idx];
        const px = x * cell;

        if (!block) {
          ctx.fillStyle = (x + gy) % 2 === 0 ? '#171b18' : '#1d221f';
          ctx.fillRect(px, py, cell, cell);
          continue;
        }

        ctx.fillStyle = block.hex;
        ctx.globalAlpha = isFuture && !completedGridSet.has(idx) ? 0.28 : 1;
        ctx.fillRect(px, py, cell, cell);
        ctx.globalAlpha = 1;

        if (completedGridSet.has(idx) && !isCurrent && cell >= 4) {
          ctx.fillStyle = 'rgba(76, 175, 80, 0.28)';
          ctx.fillRect(px, py, cell, cell);
        }
      }
    }

    // Highlight active row cleanly
    const activeY = currentImageRow * cell;
    ctx.strokeStyle = '#4CAF50';
    ctx.lineWidth = Math.max(2, cell * 0.35);
    ctx.strokeRect(1, activeY + 0.5, canvasW - 2, Math.max(2, cell - 1));
  }, [blueprint, currentStep, currentImageRow, completedGridSet]);

  const handleRowCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = rowCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cellSize = canvas.width / blueprint.width;
    const col = Math.floor(relX / cellSize);
    if (col >= 0 && col < rowCells.length) {
      handleToggleCell(rowCells[col]);
    }
  };

  const handleFullCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = fullCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.height === 0) return;
    const relY = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const cell = canvas.height / blueprint.height;
    const gy = Math.max(0, Math.min(blueprint.height - 1, Math.floor(relY / cell)));
    jumpToStep(imageRowToStep(gy, blueprint.height));
  };

  const handleExportProgressJson = () => {
    const payload: SavedBuildProgress = {
      version: 1,
      fingerprint,
      width: blueprint.width,
      height: blueprint.height,
      currentStep,
      completedSteps: [],
      completedGridIndices: Array.from(completedGridSet),
      originMode,
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blockblueprint-progress-${blueprint.width}x${blueprint.height}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportProgressJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SavedBuildProgress;
      if (
        !parsed ||
        parsed.version !== 1 ||
        parsed.width !== blueprint.width ||
        parsed.height !== blueprint.height ||
        !Array.isArray(parsed.completedGridIndices)
      ) {
        setStatusMessage(
          `Progress file does not match current blueprint dimensions (${blueprint.width}×${blueprint.height}).`
        );
        return;
      }
      pushUndo(completedGridSet);
      setCurrentStep(Math.max(1, Math.min(totalSteps, parsed.currentStep || 1)));
      setOriginMode(parsed.originMode === 'top-left' ? 'top-left' : 'bottom-left');
      setCompletedGridSet(new Set(parsed.completedGridIndices));
      setStatusMessage('Progress imported successfully.');
      setTimeout(() => setStatusMessage(null), 2500);
    } catch {
      setStatusMessage('Invalid progress JSON file.');
    }
  };

  const handleExportCsv = async () => {
    const { exportStepMaterialsCsv } = await import('../lib/exportersSteps');
    exportStepMaterialsCsv(stepMaterials, currentStep, totalSteps, projectName);
    trackEvent('build_step_export_csv', { step: currentStep });
  };

  const handleExportPdf = async () => {
    const { exportStepConstructionPdf } = await import('../lib/exportersSteps');
    exportStepConstructionPdf(blueprint, {
      projectName,
      currentStep,
      zDepth: activeZLayer,
      thickness,
      originMode,
      materials: stepMaterials,
    });
    trackEvent('build_step_export_pdf', { step: currentStep });
  };

  return (
    <div
      className="voxel3d-panel"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      aria-label="Build Step Mode guided construction workspace"
      style={{ outline: 'none' }}
    >
      {/* Top Progress & Step Headline Banner */}
      <div
        style={{
          padding: '14px 16px',
          borderBottom: '1px solid #2b322e',
          background: '#191d1b',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '10px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span
                className="mono"
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: '#81c784',
                  background: '#1a2d1c',
                  border: '1px solid #3b873e',
                  padding: '2px 8px',
                  borderRadius: '4px',
                }}
              >
                STEP {currentStep} OF {totalSteps}
              </span>
              <strong style={{ fontSize: '1.05rem' }}>
                Build Row Y = {currentDisplayY}
                {thickness > 1 ? ` • Depth Z = ${activeZLayer}/${thickness}` : ''}
              </strong>
              {progressStats.isRowComplete && (
                <span
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: '#a5d6a7',
                    background: '#1e3821',
                    padding: '2px 7px',
                    borderRadius: '4px',
                  }}
                >
                  Row Complete ✓
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#9da6a0', marginTop: '4px' }}>
              {progressStats.placedCount.toLocaleString()} of {progressStats.totalNonAir.toLocaleString()} blocks placed ({progressStats.pct}% complete)
              {restoredNotice ? ' • Restored saved local progress' : ''}
            </div>
          </div>

          {/* Origin & Optional Depth Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <label htmlFor="bs-origin" style={{ fontSize: '0.78rem', color: '#9da6a0' }}>
              Origin:
            </label>
            <select
              id="bs-origin"
              className="select-field"
              value={originMode}
              onChange={(e) => setOriginMode(e.target.value as OriginMode)}
              style={{ width: 'auto', height: '32px', background: '#1f2421', color: '#eceeeb', borderColor: '#343c37', fontSize: '0.8rem' }}
            >
              <option value="bottom-left">Bottom-Left (Y=1 bottom)</option>
              <option value="top-left">Top-Left (Y=1 top)</option>
            </select>

            <label htmlFor="bs-thickness" style={{ fontSize: '0.78rem', color: '#9da6a0' }}>
              Depth:
            </label>
            <select
              id="bs-thickness"
              className="select-field mono"
              value={thickness}
              onChange={(e) => {
                const nextT = Number(e.target.value);
                setThickness(nextT);
                setActiveZLayer((z) => Math.min(z, nextT));
              }}
              style={{ width: 'auto', height: '32px', background: '#1f2421', color: '#eceeeb', borderColor: '#343c37', fontSize: '0.8rem' }}
            >
              {Array.from({ length: Math.min(8, maxThickness) }, (_, i) => i + 1).map((t) => (
                <option key={t} value={t}>
                  {t} block{t > 1 ? 's' : ''}
                </option>
              ))}
            </select>

            {thickness > 1 && (
              <select
                aria-label="Active depth layer Z"
                className="select-field mono"
                value={activeZLayer}
                onChange={(e) => setActiveZLayer(Number(e.target.value))}
                style={{ width: 'auto', height: '32px', background: '#1f2421', color: '#eceeeb', borderColor: '#343c37', fontSize: '0.8rem' }}
              >
                {Array.from({ length: thickness }, (_, i) => i + 1).map((z) => (
                  <option key={z} value={z}>
                    Z = {z}/{thickness}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={progressStats.pct}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{
            height: '6px',
            borderRadius: '3px',
            background: '#262c28',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progressStats.pct}%`,
              height: '100%',
              background: '#4CAF50',
              transition: 'width 0.18s ease',
            }}
          />
        </div>
      </div>

      {/* Smart Navigation & Step Actions */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '10px 16px',
          borderBottom: '1px solid #2b322e',
          background: '#161a18',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={currentStep <= 1}
            onClick={() => jumpToStep(1)}
          >
            First Row
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={currentStep <= 1}
            onClick={() => jumpToStep(currentStep - 1)}
          >
            Prev Step
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={currentStep >= totalSteps}
            onClick={() => jumpToStep(currentStep + 1)}
          >
            Next Step
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={currentStep >= totalSteps}
            onClick={() => jumpToStep(totalSteps)}
          >
            Last Row
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              jumpToStep(Number(goToInput));
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}
          >
            <label htmlFor="bs-goto" style={{ fontSize: '0.78rem', color: '#9da6a0' }}>
              Go to:
            </label>
            <input
              id="bs-goto"
              type="number"
              min={1}
              max={totalSteps}
              value={goToInput}
              onChange={(e) => setGoToInput(e.target.value)}
              className="input-field mono"
              style={{ width: '64px', height: '30px', background: '#1f2421', color: '#eceeeb', borderColor: '#343c37' }}
            />
            <button type="submit" className="btn btn-sm">
              Go
            </button>
          </form>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleMarkRowComplete(true)}
          >
            Mark Row Complete
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          >
            Undo
          </button>
          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-sm"
              disabled={progressStats.placedCount === 0 && currentStep === 1}
              onClick={() => setConfirmReset(true)}
            >
              Reset Progress
            </button>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: '#b42318', borderColor: '#b42318', color: '#fff' }}
                onClick={handleResetProgress}
              >
                Confirm Reset
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </span>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          style={{
            padding: '8px 16px',
            background: '#1a2d1c',
            borderBottom: '1px solid #3b873e',
            fontSize: '0.82rem',
            color: '#a5d6a7',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Step Slider */}
      <div style={{ padding: '10px 16px', borderBottom: '1px solid #2b322e', background: '#141715' }}>
        <input
          type="range"
          min={1}
          max={totalSteps}
          value={currentStep}
          onChange={(e) => jumpToStep(Number(e.target.value))}
          aria-label="Construction step slider"
          style={{ width: '100%', accentColor: '#4CAF50' }}
        />
      </div>

      {/* Main Construction Area: Enlarged Row Guide + Required Materials + Full Map / 3D Sync */}
      <div style={{ padding: '16px', display: 'grid', gap: '16px', minWidth: 0 }}>
        {/* Current Step Required Summary */}
        <div
          style={{
            padding: '12px',
            borderRadius: '6px',
            border: '1px solid #2b322e',
            background: '#191d1b',
            minWidth: 0,
            maxWidth: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginBottom: '8px',
            }}
          >
            <strong style={{ fontSize: '0.88rem' }}>
              Required for Step {currentStep} ({progressStats.stepNonAir} blocks • {progressStats.stepDoneCount} marked done):
            </strong>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#b7c0ba', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={clickMarksBlock}
                onChange={(e) => setClickMarksBlock(e.target.checked)}
                style={{ accentColor: '#4CAF50' }}
              />
              Click block in row strip to mark complete
            </label>
          </div>

          {currentStepMaterials.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: '#9da6a0' }}>
              This row has no solid blocks (all Air / Empty).
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
              {currentStepMaterials.map((item) => (
                <span
                  key={item.block.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 9px',
                    borderRadius: '4px',
                    border: '1px solid #313834',
                    background: '#141715',
                    fontSize: '0.8rem',
                  }}
                >
                  <span
                    className="swatch-box"
                    style={{ width: '12px', height: '12px', backgroundColor: item.block.hex }}
                  />
                  <span>{item.block.name}</span>
                  <strong className="mono" style={{ color: '#81c784' }}>
                    ×{item.stepCount}
                  </strong>
                </span>
              ))}
            </div>
          )}

          {/* Enlarged Row Strip Canvas */}
          <div style={{ overflowX: 'auto', paddingBottom: '6px', maxWidth: '100%' }}>
            <canvas
              ref={rowCanvasRef}
              onClick={handleRowCanvasClick}
              aria-label={`Enlarged block row for step ${currentStep}`}
              style={{ cursor: 'pointer', imageRendering: 'pixelated', maxWidth: 'none' }}
            />
          </div>

          {/* Inspected Block Readout & Run-Length Sequence */}
          <div
            style={{
              marginTop: '8px',
              paddingTop: '8px',
              borderTop: '1px solid #2b322e',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: '0.8rem',
            }}
          >
            {inspectedCell ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="mono" style={{ color: '#81c784', fontWeight: 700 }}>
                  X:{inspectedCell.x} Y:{inspectedCell.y} Z:{inspectedCell.z}
                </span>
                {inspectedCell.block ? (
                  <>
                    <span
                      className="swatch-box"
                      style={{ width: '13px', height: '13px', backgroundColor: inspectedCell.block.hex }}
                    />
                    <strong>{inspectedCell.block.name}</strong>
                    <span className="mono" style={{ color: '#9da6a0' }}>
                      ({inspectedCell.block.hex})
                    </span>
                  </>
                ) : (
                  <span style={{ color: '#9da6a0' }}>Air / Empty</span>
                )}
              </div>
            ) : (
              <span style={{ color: '#9da6a0' }}>
                Click any block in the enlarged row above to inspect coordinates or mark it complete. Use Left/Right arrow keys to step.
              </span>
            )}
          </div>

          {/* Run-Length Count Helper */}
          <div style={{ marginTop: '8px', fontSize: '0.77rem', color: '#b7c0ba' }}>
            <strong style={{ color: '#9da6a0' }}>Row Sequence:</strong>{' '}
            {rowRuns
              .map((r) =>
                r.block
                  ? `${r.count}× ${r.block.name} (X${r.startX}${r.endX > r.startX ? `–${r.endX}` : ''})`
                  : `${r.count}× Air`
              )
              .join('  →  ')}
          </div>
        </div>

        {/* Full Blueprint Visual Overview + Optional Synchronized 3D View */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: show3DProgress ? 'repeat(auto-fit, minmax(260px, 1fr))' : 'minmax(0, 1fr)',
            gap: '14px',
            minWidth: 0,
          }}
        >
          <div
            style={{
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #2b322e',
              background: '#191d1b',
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: '10px',
              }}
            >
              <div>
                <strong style={{ fontSize: '0.86rem' }}>Full Blueprint Progress Map</strong>
                <div style={{ fontSize: '0.75rem', color: '#9da6a0' }}>
                  Bright green outline = current step • Dimmed = future rows • Click any row to jump
                </div>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${show3DProgress ? 'btn-active' : ''}`}
                aria-pressed={show3DProgress}
                onClick={() => setShow3DProgress((v) => !v)}
              >
                {show3DProgress ? 'Hide 3D Progress' : 'Show 3D Construction View'}
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', overflow: 'auto', maxHeight: '320px' }}>
              <canvas
                ref={fullCanvasRef}
                onClick={handleFullCanvasClick}
                aria-label="Full blueprint progress overview"
                style={{ cursor: 'pointer', imageRendering: 'pixelated', maxHeight: '310px', width: 'auto', height: 'auto' }}
              />
            </div>
          </div>

          {show3DProgress && (
            <div
              style={{
                padding: '12px',
                borderRadius: '6px',
                border: '1px solid #2b322e',
                background: '#191d1b',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                }}
              >
                <strong style={{ fontSize: '0.86rem' }}>3D Wall Construction Progress</strong>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: '#b7c0ba', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showFutureGhost3D}
                    onChange={(e) => setShowFutureGhost3D(e.target.checked)}
                    style={{ accentColor: '#4CAF50' }}
                  />
                  Ghost future rows
                </label>
              </div>
              <Suspense
                fallback={
                  <div style={{ height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9da6a0' }}>
                    Loading 3D construction preview…
                  </div>
                }
              >
                <Step3DProgressView
                  blueprint={blueprint}
                  currentStep={currentStep}
                  thickness={thickness}
                  activeZLayer={activeZLayer}
                  completedGridSet={completedGridSet}
                  showFutureGhost={showFutureGhost3D}
                />
              </Suspense>
            </div>
          )}
        </div>

        {/* Step & Remaining Material Calculator Table */}
        <div
          style={{
            borderRadius: '6px',
            border: '1px solid #2b322e',
            background: '#191d1b',
            overflow: 'hidden',
            minWidth: 0,
            maxWidth: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '10px 14px',
              borderBottom: '1px solid #2b322e',
            }}
          >
            <strong style={{ fontSize: '0.88rem' }}>
              Step Material Calculator (Step {currentStep} vs. Remaining &amp; Total)
            </strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleExportPdf()}>
                Export Printable Step Guide (.PDF)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handleExportCsv()}>
                Download Step Materials (.CSV)
              </button>
              <button type="button" className="btn btn-sm" onClick={handleExportProgressJson}>
                Export Progress (.JSON)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => importInputRef.current?.click()}
              >
                Import Progress
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportProgressJson(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div style={{ maxHeight: '260px', overflow: 'auto' }}>
            <table className="materials-table" style={{ color: '#eceeeb' }}>
              <thead>
                <tr>
                  <th style={{ background: '#141715', color: '#9da6a0', borderColor: '#2b322e' }}>Material</th>
                  <th style={{ background: '#141715', color: '#9da6a0', borderColor: '#2b322e' }}>Step {currentStep}</th>
                  <th style={{ background: '#141715', color: '#9da6a0', borderColor: '#2b322e' }}>Remaining</th>
                  <th style={{ background: '#141715', color: '#9da6a0', borderColor: '#2b322e' }}>Total Blueprint</th>
                </tr>
              </thead>
              <tbody>
                {stepMaterials.map((row) => (
                  <tr key={row.block.id}>
                    <td style={{ borderColor: '#262c28' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          className="swatch-box"
                          style={{ backgroundColor: row.block.hex }}
                        />
                        <span>{row.block.name}</span>
                      </div>
                    </td>
                    <td className="mono" style={{ borderColor: '#262c28', color: row.stepCount > 0 ? '#81c784' : '#7a827d', fontWeight: 700 }}>
                      {row.stepCount}
                    </td>
                    <td className="mono" style={{ borderColor: '#262c28' }}>
                      {row.remainingCount.toLocaleString()}
                    </td>
                    <td className="mono" style={{ borderColor: '#262c28', color: '#9da6a0' }}>
                      {row.totalCount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
