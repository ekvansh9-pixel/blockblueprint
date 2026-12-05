import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trackEvent } from '../lib/analytics';
import { renderBlueprintToCanvas } from '../lib/blueprintRenderer';
import { EXAMPLE_PRESETS, createExampleImageSource } from '../lib/examples';
import {
  loadImageFromFile,
  processImageToBlueprint,
  type BlueprintResult,
  type ColorMatchingMethod,
  type TransparentHandling,
} from '../lib/imageProcessor';
import { formatStacks } from '../lib/materials';
import { PALETTES, getPaletteById, type BlockMaterial } from '../lib/palettes';

const Blueprint3DView = lazy(() => import('./Blueprint3DView'));
const BuildStepMode = lazy(() => import('./BuildStepMode'));

export interface BlueprintStudioProps {
  initialPaletteId?: string;
  initialPresetId?: string;
  initialDithering?: boolean;
  initialMatchingMethod?: ColorMatchingMethod;
  initialOutlineMode?: boolean;
  showExampleBar?: boolean;
}

interface ActiveSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  name: string;
  previewDataUrl: string;
  cleanup?: () => void;
}

type ViewMode = 'blueprint' | '3d' | 'steps' | 'side-by-side' | 'split';
type PreviewQuality = 'standard' | 'high' | 'crisp';

export default function BlueprintStudio({
  initialPaletteId = 'full-builder',
  initialPresetId = 'alpine-sunset',
  initialDithering = true,
  initialMatchingMethod = 'cielab',
  initialOutlineMode = false,
  showExampleBar = true,
}: BlueprintStudioProps) {
  const [activeSource, setActiveSource] = useState<ActiveSource | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(initialPresetId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Core blueprint settings
  const [maxDimension, setMaxDimension] = useState<number>(256);
  const [width, setWidth] = useState<number>(64);
  const [height, setHeight] = useState<number>(48);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [paletteId, setPaletteId] = useState<string>(initialPaletteId);
  const [matchingMethod, setMatchingMethod] =
    useState<ColorMatchingMethod>(initialMatchingMethod);
  const [quality, setQuality] = useState<number>(85);

  // Advanced settings
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [colorSimplification, setColorSimplification] = useState<number>(0);
  const [dithering, setDithering] = useState<boolean>(initialDithering);
  const [ditherStrength, setDitherStrength] = useState<number>(0.75);
  const [transparentHandling, setTransparentHandling] =
    useState<TransparentHandling>('air');
  const [customBgHex, setCustomBgHex] = useState<string>('#FFFFFF');
  const [outlineMode, setOutlineMode] = useState<boolean>(initialOutlineMode);
  const [blockStyle, setBlockStyle] = useState<'shaded' | 'flat'>('shaded');
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>('high');

  // Preview state
  const [viewMode, setViewMode] = useState<ViewMode>('blueprint');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showCoords, setShowCoords] = useState<boolean>(true);
  const [previewBg, setPreviewBg] = useState<'light' | 'dark'>('light');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [splitPercent, setSplitPercent] = useState<number>(50);

  // Processing & inspection state
  const [blueprint, setBlueprint] = useState<BlueprintResult | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);
  const [selectedCoord, setSelectedCoord] = useState<{ x: number; y: number } | null>(null);
  const [materialSearch, setMaterialSearch] = useState<string>('');
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const runIdRef = useRef<number>(0);
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });

  const activePalette = useMemo(() => getPaletteById(paletteId), [paletteId]);

  const cellSize = useMemo(() => {
    const maxSide = Math.max(width, height);
    const base =
      maxSide <= 32 ? 18 : maxSide <= 64 ? 12 : maxSide <= 128 ? 8 : 5;
    if (previewQuality === 'standard') return Math.max(3, Math.round(base * 0.75));
    if (previewQuality === 'crisp') return Math.round(base * 1.4);
    return base;
  }, [width, height, previewQuality]);

  const coordPad = showCoords ? Math.max(20, Math.min(36, Math.round(cellSize * 1.4))) : 0;

  // Read optional ?palette= query param on client mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qPalette = params.get('palette');
    if (qPalette && PALETTES.some((p) => p.id === qPalette)) {
      setPaletteId(qPalette);
    }
  }, []);

  // Load initial example blueprint cleanly
  const loadExample = useCallback(
    async (presetId: string) => {
      const preset = EXAMPLE_PRESETS.find((p) => p.id === presetId) ?? EXAMPLE_PRESETS[0];
      setErrorMsg(null);
      setActivePresetId(preset.id);

      const generated = await createExampleImageSource(preset);
      const targetW = Math.min(maxDimension, preset.recommendedWidth);
      const targetH = Math.max(
        4,
        Math.round((generated.height / generated.width) * targetW)
      );

      setWidth(targetW);
      setHeight(targetH);
      setPaletteId(preset.recommendedPalette);
      setDithering(preset.dithering);
      setOutlineMode(preset.outlineMode);
      setTransparentHandling(preset.transparentHandling);
      setSelectedCoord(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });

      setActiveSource((prev) => {
        prev?.cleanup?.();
        return {
          source: generated.canvas,
          width: generated.width,
          height: generated.height,
          name: preset.title,
          previewDataUrl: generated.previewDataUrl,
          cleanup: () => {
            generated.canvas.width = 0;
            generated.canvas.height = 0;
          },
        };
      });
    },
    [maxDimension]
  );

  useEffect(() => {
    void loadExample(initialPresetId);
    return () => {
      setActiveSource((prev) => {
        prev?.cleanup?.();
        return null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle real user file upload / drop / paste
  const handleFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);
      try {
        const info = await loadImageFromFile(file);
        const ratio = info.height / info.width;
        const defaultW = Math.min(maxDimension, Math.max(16, Math.min(96, info.width)));
        const defaultH = Math.max(4, Math.min(maxDimension, Math.round(defaultW * ratio)));

        setActivePresetId(null);
        setWidth(defaultW);
        setHeight(defaultH);
        setSelectedCoord(null);
        setZoom(1);
        setPan({ x: 0, y: 0 });

        setActiveSource((prev) => {
          prev?.cleanup?.();
          return {
            source: info.bitmap,
            width: info.width,
            height: info.height,
            name: info.name,
            previewDataUrl: info.previewDataUrl,
            cleanup: () => info.bitmap.close(),
          };
        });

        trackEvent('image_uploaded', {
          width: info.width,
          height: info.height,
          mime_type: info.mimeType,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to read that image.');
      }
    },
    [maxDimension]
  );

  // Global clipboard paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFile]);

  // Run conversion engine whenever source or conversion options change
  useEffect(() => {
    if (!activeSource) return;
    const currentRunId = ++runIdRef.current;
    setIsProcessing(true);
    setProgress(5);

    const timer = window.setTimeout(async () => {
      try {
        const result = await processImageToBlueprint(
          activeSource.source,
          activeSource.width,
          activeSource.height,
          {
            width,
            height,
            paletteId,
            matchingMethod,
            dithering,
            ditherStrength,
            quality,
            colorSimplification,
            transparentHandling,
            customBgHex,
            outlineMode,
          },
          (pct) => {
            if (runIdRef.current === currentRunId) {
              setProgress(pct);
            }
          }
        );

        if (runIdRef.current === currentRunId) {
          setBlueprint(result);
          setIsProcessing(false);
          trackEvent('blueprint_generated', {
            width: result.width,
            height: result.height,
            palette: result.paletteId,
            materials: result.materials.uniqueMaterials,
          });
        }
      } catch (err) {
        if (runIdRef.current === currentRunId) {
          setIsProcessing(false);
          setErrorMsg(err instanceof Error ? err.message : 'Image conversion failed.');
        }
      }
    }, 45);

    return () => window.clearTimeout(timer);
  }, [
    activeSource,
    width,
    height,
    paletteId,
    matchingMethod,
    dithering,
    ditherStrength,
    quality,
    colorSimplification,
    transparentHandling,
    customBgHex,
    outlineMode,
  ]);

  // Draw blueprint onto canvas whenever blueprint or render flags change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !blueprint) return;
    renderBlueprintToCanvas(canvas, blueprint, {
      cellSize,
      showGrid,
      showCoordinates: showCoords,
      previewBackground: previewBg,
      blockStyle,
      hoverCoord,
      selectedCoord,
    });
  }, [
    blueprint,
    cellSize,
    showGrid,
    showCoords,
    previewBg,
    blockStyle,
    hoverCoord,
    selectedCoord,
    viewMode,
  ]);

  // Width & height setters with aspect ratio lock + maxDimension enforcement
  const updateWidth = (raw: number) => {
    if (!Number.isFinite(raw)) return;
    const clampedW = Math.max(4, Math.min(maxDimension, Math.round(raw)));
    setWidth(clampedW);
    if (lockAspect && activeSource) {
      const ratio = activeSource.height / activeSource.width;
      const nextH = Math.max(4, Math.min(maxDimension, Math.round(clampedW * ratio)));
      setHeight(nextH);
    }
  };

  const updateHeight = (raw: number) => {
    if (!Number.isFinite(raw)) return;
    const clampedH = Math.max(4, Math.min(maxDimension, Math.round(raw)));
    setHeight(clampedH);
    if (lockAspect && activeSource) {
      const ratio = activeSource.width / activeSource.height;
      const nextW = Math.max(4, Math.min(maxDimension, Math.round(clampedH * ratio)));
      setWidth(nextW);
    }
  };

  const handleMaxDimChange = (newMax: number) => {
    setMaxDimension(newMax);
    setWidth((w) => Math.min(w, newMax));
    setHeight((h) => Math.min(h, newMax));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Map pointer position on canvas to grid coordinates
  const getGridCoordFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !blueprint) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const canvasX = (clientX - rect.left) * scaleX - coordPad;
    const canvasY = (clientY - rect.top) * scaleY - coordPad;

    const gx = Math.floor(canvasX / cellSize);
    const gy = Math.floor(canvasY / cellSize);
    if (gx < 0 || gy < 0 || gx >= blueprint.width || gy >= blueprint.height) {
      return null;
    }
    return { x: gx, y: gy };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode === 'split') return;
    panDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panDragRef.current.active) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        panDragRef.current.moved = true;
        setPan({ x: panDragRef.current.origX + dx, y: panDragRef.current.origY + dy });
      }
    }
    const coord = getGridCoordFromPointer(e.clientX, e.clientY);
    setHoverCoord(coord);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasMoved = panDragRef.current.moved;
    panDragRef.current.active = false;
    if (!wasMoved) {
      const coord = getGridCoordFromPointer(e.clientX, e.clientY);
      if (coord) {
        setSelectedCoord(coord);
      }
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey && zoom <= 1) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom((z) => Math.max(0.5, Math.min(8, Number((z + delta).toFixed(2)))));
  };

  const inspectedCoord = hoverCoord ?? selectedCoord;
  const inspectedBlock: BlockMaterial | null = useMemo(() => {
    if (!blueprint || !inspectedCoord) return null;
    return blueprint.grid[inspectedCoord.y * blueprint.width + inspectedCoord.x] ?? null;
  }, [blueprint, inspectedCoord]);

  const inspectedBlockCount = useMemo(() => {
    if (!blueprint || !inspectedBlock) return 0;
    return (
      blueprint.materials.items.find((i) => i.block.id === inspectedBlock.id)?.count ?? 0
    );
  }, [blueprint, inspectedBlock]);

  const filteredMaterials = useMemo(() => {
    if (!blueprint) return [];
    const q = materialSearch.trim().toLowerCase();
    if (!q) return blueprint.materials.items;
    return blueprint.materials.items.filter(
      (item) =>
        item.block.name.toLowerCase().includes(q) ||
        item.block.category.toLowerCase().includes(q)
    );
  }, [blueprint, materialSearch]);

  const handleCopyDimensions = async () => {
    if (!blueprint) return;
    const text = `${blueprint.width} × ${blueprint.height} blocks (${blueprint.materials.totalBlocks.toLocaleString()} total, ${blueprint.materials.uniqueMaterials} materials)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
      trackEvent('copy_dimensions');
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    }
  };

  const handleExportPng = async () => {
    if (!blueprint) return;
    const { exportBlueprintPng } = await import('../lib/exporters');
    exportBlueprintPng(blueprint, {
      projectName: activeSource?.name || 'blueprint',
      showGrid,
      previewBackground: previewBg,
      blockStyle,
    });
    trackEvent('export_png', { width: blueprint.width, height: blueprint.height });
  };

  const handleExportCsv = async () => {
    if (!blueprint) return;
    const { exportMaterialsCsv } = await import('../lib/exporters');
    exportMaterialsCsv(blueprint, activeSource?.name || 'blueprint');
    trackEvent('export_csv', { materials: blueprint.materials.uniqueMaterials });
  };

  const handleExportPdf = async () => {
    if (!blueprint) return;
    const { exportConstructionGuidePdf } = await import('../lib/exporters');
    exportConstructionGuidePdf(blueprint, {
      projectName: activeSource?.name || 'Minecraft Blueprint',
      blockStyle,
    });
    trackEvent('export_pdf', { width: blueprint.width, height: blueprint.height });
  };

  return (
    <div id="generator" className="studio-wrap">
      {showExampleBar && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '14px',
            padding: '10px 14px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              Interactive Examples:
            </span>
            {EXAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`btn btn-sm ${activePresetId === preset.id ? 'btn-active' : ''}`}
                onClick={() => void loadExample(preset.id)}
              >
                {preset.title}
              </button>
            ))}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            100% local browser processing • No API key • No uploads sent to any server
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="alert-error" role="alert">
          <strong>Error:</strong> {errorMsg}
        </div>
      )}

      <div className="studio-grid">
        {/* LEFT SIDEBAR: Upload & Conversion Settings */}
        <aside className="panel" aria-label="Blueprint configuration controls">
          <div className="panel-header">
            <h2 className="panel-title">1. Image &amp; Blueprint Settings</h2>
            {isProcessing && (
              <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                {progress}%
              </span>
            )}
          </div>

          <div className="panel-body">
            {/* Upload Dropzone */}
            <div className="control-group">
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload image by clicking, dragging and dropping, or pasting from clipboard"
                className={`dropzone ${isDragging ? 'drag-over' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFile(file);
                }}
              >
                <p className="dropzone-title">Drop JPG, PNG, or WebP here</p>
                <p className="dropzone-sub">
                  Click to browse or press <kbd>Ctrl+V</kbd> to paste an image
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />
              </div>
              {activeSource && (
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '0.79rem',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Source: <strong>{activeSource.name}</strong>
                  </span>
                  <span className="mono">
                    {activeSource.width}×{activeSource.height}px
                  </span>
                </div>
              )}
            </div>

            {/* Blueprint Dimensions */}
            <div className="control-group">
              <div className="control-label">
                <span>Blueprint Size (Blocks)</span>
                <button
                  type="button"
                  className={`chip-btn ${lockAspect ? 'active' : ''}`}
                  onClick={() => setLockAspect((v) => !v)}
                  aria-pressed={lockAspect}
                  title="Maintain original image aspect ratio"
                >
                  {lockAspect ? 'Aspect Locked' : 'Aspect Free'}
                </button>
              </div>
              <div className="dim-row">
                <div>
                  <label htmlFor="bp-width" className="sr-only" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Width (blocks)
                  </label>
                  <input
                    id="bp-width"
                    type="number"
                    min={4}
                    max={maxDimension}
                    value={width}
                    onChange={(e) => updateWidth(Number(e.target.value))}
                    className="input-field mono"
                    aria-label="Blueprint width in blocks"
                  />
                </div>
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>×</span>
                <div>
                  <label htmlFor="bp-height" className="sr-only" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Height (blocks)
                  </label>
                  <input
                    id="bp-height"
                    type="number"
                    min={4}
                    max={maxDimension}
                    value={height}
                    onChange={(e) => updateHeight(Number(e.target.value))}
                    className="input-field mono"
                    aria-label="Blueprint height in blocks"
                  />
                </div>
              </div>
              <div className="preset-chips">
                {[32, 48, 64, 96, 128].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={`chip-btn ${width === sz ? 'active' : ''}`}
                    onClick={() => updateWidth(sz)}
                  >
                    {sz}w
                  </button>
                ))}
              </div>
            </div>

            {/* Palette Selection */}
            <div className="control-group">
              <label htmlFor="bp-palette" className="control-label">
                <span>Block Palette</span>
                <span className="control-hint">{activePalette.blocks.length} blocks</span>
              </label>
              <select
                id="bp-palette"
                className="select-field"
                value={paletteId}
                onChange={(e) => setPaletteId(e.target.value)}
              >
                {PALETTES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p style={{ margin: '6px 0 0', fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                {activePalette.description}
              </p>
            </div>

            {/* Color Matching Algorithm */}
            <div className="control-group">
              <label htmlFor="bp-matching" className="control-label">
                <span>Color Matching Method</span>
              </label>
              <select
                id="bp-matching"
                className="select-field"
                value={matchingMethod}
                onChange={(e) => setMatchingMethod(e.target.value as ColorMatchingMethod)}
              >
                <option value="cielab">CIELAB Perceptual (Recommended)</option>
                <option value="rgb">RGB Nearest-Color (Classic)</option>
              </select>
            </div>

            {/* Quality Slider */}
            <div className="control-group">
              <label htmlFor="bp-quality" className="control-label">
                <span>Quality vs. Simplicity</span>
                <span className="mono">{quality}%</span>
              </label>
              <input
                id="bp-quality"
                type="range"
                min={10}
                max={100}
                step={5}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                }}
              >
                <span>Fewer materials</span>
                <span>Maximum detail</span>
              </div>
            </div>

            {/* Quick Dithering Toggle */}
            <div
              className="control-group"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '6px',
                borderTop: '1px solid var(--border)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>Floyd-Steinberg Dithering</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Smooths sky gradients and skin tones
                </div>
              </div>
              <input
                id="bp-dither-quick"
                type="checkbox"
                checked={dithering}
                onChange={(e) => setDithering(e.target.checked)}
                aria-label="Enable Floyd-Steinberg dithering"
                style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Advanced Blueprint Settings */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '12px' }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: '100%', justifyContent: 'space-between' }}
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((v) => !v)}
              >
                <span>Advanced Blueprint Settings</span>
                <span className="mono">{advancedOpen ? '−' : '+'}</span>
              </button>

              {advancedOpen && (
                <div style={{ marginTop: '14px', display: 'grid', gap: '12px' }}>
                  <div>
                    <label htmlFor="adv-max-dim" className="control-label">
                      <span>Maximum Blueprint Dimensions</span>
                    </label>
                    <select
                      id="adv-max-dim"
                      className="select-field"
                      value={maxDimension}
                      onChange={(e) => handleMaxDimChange(Number(e.target.value))}
                    >
                      <option value={128}>128 × 128 blocks (Fast Mobile)</option>
                      <option value={256}>256 × 256 blocks (Standard)</option>
                      <option value={512}>512 × 512 blocks (Mega Mural)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="adv-simplify" className="control-label">
                      <span>Color Simplification</span>
                      <span className="mono">{colorSimplification}%</span>
                    </label>
                    <input
                      id="adv-simplify"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={colorSimplification}
                      onChange={(e) => setColorSimplification(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                  </div>

                  {dithering && (
                    <div>
                      <label htmlFor="adv-dither-strength" className="control-label">
                        <span>Dither Strength</span>
                        <span className="mono">{Math.round(ditherStrength * 100)}%</span>
                      </label>
                      <input
                        id="adv-dither-strength"
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={ditherStrength}
                        onChange={(e) => setDitherStrength(Number(e.target.value))}
                        style={{ width: '100%', accentColor: 'var(--accent)' }}
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="adv-transparent" className="control-label">
                      <span>Transparent Background Handling</span>
                    </label>
                    <select
                      id="adv-transparent"
                      className="select-field"
                      value={transparentHandling}
                      onChange={(e) =>
                        setTransparentHandling(e.target.value as TransparentHandling)
                      }
                    >
                      <option value="air">Leave Transparent as Air (Empty)</option>
                      <option value="white">Fill Transparent with White</option>
                      <option value="black">Fill Transparent with Black</option>
                      <option value="custom">Fill with Custom Color</option>
                    </select>
                    {transparentHandling === 'custom' && (
                      <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="color"
                          value={customBgHex}
                          onChange={(e) => setCustomBgHex(e.target.value)}
                          aria-label="Custom background fill color"
                        />
                        <span className="mono" style={{ fontSize: '0.82rem' }}>
                          {customBgHex.toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.83rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <span>Outline Mode (1-block sprite border)</span>
                    <input
                      type="checkbox"
                      checked={outlineMode}
                      onChange={(e) => setOutlineMode(e.target.checked)}
                      style={{ width: '17px', height: '17px', accentColor: 'var(--accent)' }}
                    />
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label htmlFor="adv-block-style" className="control-label">
                        <span>Block Style</span>
                      </label>
                      <select
                        id="adv-block-style"
                        className="select-field"
                        value={blockStyle}
                        onChange={(e) => setBlockStyle(e.target.value as 'shaded' | 'flat')}
                      >
                        <option value="shaded">Shaded Tiles</option>
                        <option value="flat">Flat Pixels</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adv-preview-q" className="control-label">
                        <span>Preview Quality</span>
                      </label>
                      <select
                        id="adv-preview-q"
                        className="select-field"
                        value={previewQuality}
                        onChange={(e) => setPreviewQuality(e.target.value as PreviewQuality)}
                      >
                        <option value="standard">Standard</option>
                        <option value="high">High</option>
                        <option value="crisp">Crisp HD</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT WORKSPACE: Preview, Inspector, Exports & Materials */}
        <div style={{ display: 'grid', gap: '18px', minWidth: 0 }}>
          <div className="panel">
            {/* View Mode & Canvas Controls Toolbar */}
            <div className="preview-toolbar">
              <div className="toolbar-cluster" role="tablist" aria-label="Preview view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'blueprint'}
                  className={`btn btn-sm ${viewMode === 'blueprint' ? 'btn-active' : ''}`}
                  onClick={() => setViewMode('blueprint')}
                >
                  Blueprint
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === '3d'}
                  className={`btn btn-sm ${viewMode === '3d' ? 'btn-active' : ''}`}
                  onClick={() => {
                    setViewMode('3d');
                    trackEvent('enter_3d_preview');
                  }}
                >
                  3D Preview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'steps'}
                  className={`btn btn-sm ${viewMode === 'steps' ? 'btn-active' : ''}`}
                  onClick={() => {
                    setViewMode('steps');
                    trackEvent('enter_build_step_mode');
                  }}
                >
                  Build Step Mode
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'side-by-side'}
                  className={`btn btn-sm ${viewMode === 'side-by-side' ? 'btn-active' : ''}`}
                  onClick={() => setViewMode('side-by-side')}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'split'}
                  className={`btn btn-sm ${viewMode === 'split' ? 'btn-active' : ''}`}
                  onClick={() => setViewMode('split')}
                >
                  Split Compare
                </button>
              </div>

              {viewMode !== '3d' && viewMode !== 'steps' && (
                <div className="toolbar-cluster">
                <button
                  type="button"
                  className={`btn btn-sm ${showGrid ? 'btn-active' : ''}`}
                  aria-pressed={showGrid}
                  onClick={() => setShowGrid((v) => !v)}
                >
                  Grid
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${showCoords ? 'btn-active' : ''}`}
                  aria-pressed={showCoords}
                  onClick={() => setShowCoords((v) => !v)}
                >
                  Coords
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setPreviewBg((bg) => (bg === 'light' ? 'dark' : 'light'))}
                >
                  {previewBg === 'light' ? 'Dark Canvas' : 'Light Canvas'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                >
                  −
                </button>
                <span className="mono" style={{ fontSize: '0.8rem', minWidth: '46px', textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(8, Number((z + 0.25).toFixed(2))))}
                >
                  +
                </button>
                <button type="button" className="btn btn-sm" onClick={resetView}>
                  Reset View
                </button>
              </div>
              )}
            </div>

            {viewMode === '3d' && (
              blueprint ? (
                <Suspense
                  fallback={
                    <div
                      style={{
                        minHeight: '440px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#141715',
                        color: '#eceeeb',
                        fontSize: '0.92rem',
                      }}
                    >
                      Loading 3D WebGL Blueprint Engine…
                    </div>
                  }
                >
                  <Blueprint3DView
                    blueprint={blueprint}
                    projectName={activeSource?.name || 'blueprint'}
                  />
                </Suspense>
              ) : (
                <div
                  style={{
                    minHeight: '440px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#141715',
                    color: '#9da6a0',
                  }}
                >
                  Generate a blueprint first to preview it in 3D.
                </div>
              )
            )}

            {viewMode === 'steps' && (
              blueprint ? (
                <Suspense
                  fallback={
                    <div
                      style={{
                        minHeight: '440px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#141715',
                        color: '#eceeeb',
                        fontSize: '0.92rem',
                      }}
                    >
                      Loading Build Step Mode…
                    </div>
                  }
                >
                  <BuildStepMode
                    blueprint={blueprint}
                    projectName={activeSource?.name || 'blueprint'}
                  />
                </Suspense>
              ) : (
                <div
                  style={{
                    minHeight: '440px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#141715',
                    color: '#9da6a0',
                  }}
                >
                  Generate a blueprint first to use Build Step Mode.
                </div>
              )
            )}

            {/* Canvas Viewport */}
            {viewMode === 'blueprint' && (
              <div
                ref={stageRef}
                className={`canvas-stage ${previewBg === 'dark' ? 'bg-dark' : 'bg-light'}`}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerLeave={() => {
                  panDragRef.current.active = false;
                  setHoverCoord(null);
                }}
                onWheel={handleCanvasWheel}
                style={{ cursor: panDragRef.current.active ? 'grabbing' : 'crosshair' }}
              >
                <div
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                    transition: panDragRef.current.active ? 'none' : 'transform 0.08s ease-out',
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    aria-label="Generated Minecraft block blueprint preview"
                    style={{
                      boxShadow: 'var(--shadow-md)',
                      imageRendering: 'pixelated',
                    }}
                  />
                </div>
              </div>
            )}

            {viewMode === 'side-by-side' && (
              <div
                className={`canvas-stage ${previewBg === 'dark' ? 'bg-dark' : 'bg-light'}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '16px',
                  padding: '18px',
                  overflow: 'auto',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '8px', color: previewBg === 'dark' ? '#ccc' : '#444' }}>
                    Original Image
                  </div>
                  {activeSource && (
                    <img
                      src={activeSource.previewDataUrl}
                      alt={`Original source image for ${activeSource.name}`}
                      style={{
                        marginInline: 'auto',
                        maxHeight: '380px',
                        borderRadius: '4px',
                        border: '1px solid var(--border)',
                      }}
                    />
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '8px', color: previewBg === 'dark' ? '#ccc' : '#444' }}>
                    Block Blueprint ({width}×{height})
                  </div>
                  <canvas
                    ref={canvasRef}
                    aria-label="Block blueprint comparison canvas"
                    style={{
                      marginInline: 'auto',
                      maxHeight: '380px',
                      width: 'auto',
                      height: 'auto',
                      imageRendering: 'pixelated',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>
              </div>
            )}

            {viewMode === 'split' && (
              <div
                className={`canvas-stage ${previewBg === 'dark' ? 'bg-dark' : 'bg-light'}`}
                style={{ flexDirection: 'column', gap: '12px', padding: '18px', overflow: 'auto' }}
              >
                <div className="split-compare-wrap">
                  <canvas
                    ref={canvasRef}
                    aria-label="Split comparison blueprint layer"
                    style={{ maxHeight: '400px', width: 'auto', height: 'auto', imageRendering: 'pixelated' }}
                  />
                  {activeSource && (
                    <img
                      src={activeSource.previewDataUrl}
                      alt="Original image overlay in split comparison"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'fill',
                        clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${splitPercent}%`,
                      width: '2px',
                      background: '#2E7D32',
                      pointerEvents: 'none',
                    }}
                  />
                </div>
                <div style={{ width: 'min(420px, 90%)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Original</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label="Split comparison slider"
                    style={{ flex: 1, accentColor: 'var(--accent)' }}
                  />
                  <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Blueprint</span>
                </div>
              </div>
            )}

            {/* Block Inspector Bar (2D modes) */}
            {viewMode !== '3d' && viewMode !== 'steps' && (
              <div className="inspector-bar" aria-live="polite">
                {inspectedCoord ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      X:{inspectedCoord.x + 1}, Y:{inspectedCoord.y + 1}
                    </span>
                    {inspectedBlock ? (
                      <>
                        <span
                          className="swatch-box"
                          style={{ backgroundColor: inspectedBlock.hex }}
                        />
                        <strong>{inspectedBlock.name}</strong>
                        <span style={{ color: 'var(--text-muted)' }}>
                          ({inspectedBlock.category} •{' '}
                          <span className="mono">{inspectedBlock.hex}</span> •{' '}
                          {inspectedBlockCount.toLocaleString()} in build)
                        </span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Air / Empty (Transparent cell)
                      </span>
                    )}
                  </div>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>
                    Hover or click any block in the blueprint to inspect coordinates, color, and material.
                  </span>
                )}
                {blueprint && (
                  <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Processed in {blueprint.processingMs} ms
                  </span>
                )}
              </div>
            )}

            {/* Live Summary Stats */}
            {blueprint && (
              <div className="stats-strip">
                <div className="stat-cell">
                  <div className="stat-label">Dimensions</div>
                  <div className="stat-value">
                    {blueprint.width} × {blueprint.height}
                  </div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">Total Blocks</div>
                  <div className="stat-value">
                    {blueprint.materials.totalBlocks.toLocaleString()}
                  </div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">Unique Materials</div>
                  <div className="stat-value">{blueprint.materials.uniqueMaterials}</div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">64-Block Stacks</div>
                  <div className="stat-value">
                    {blueprint.materials.totalStacks.toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            {/* Export Action Bar */}
            <div className="export-bar">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!blueprint}
                onClick={() => void handleExportPng()}
              >
                Download PNG Blueprint
              </button>
              <button
                type="button"
                className="btn"
                disabled={!blueprint}
                onClick={() => void handleExportCsv()}
              >
                Download CSV Materials
              </button>
              <button
                type="button"
                className="btn"
                disabled={!blueprint}
                onClick={() => void handleExportPdf()}
              >
                Download Printable PDF Guide
              </button>
              <button
                type="button"
                className="btn"
                disabled={!blueprint}
                onClick={() => void handleCopyDimensions()}
              >
                {copiedNotice ? 'Copied Dimensions!' : 'Copy Blueprint Dimensions'}
              </button>
            </div>
          </div>

          {/* Materials Summary Table */}
          {blueprint && (
            <div className="panel" aria-label="Material requirements list">
              <div className="panel-header" style={{ flexWrap: 'wrap' }}>
                <div>
                  <h2 className="panel-title">
                    Materials List ({blueprint.materials.uniqueMaterials} materials)
                  </h2>
                </div>
                <input
                  type="search"
                  className="input-field"
                  placeholder="Filter blocks..."
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  aria-label="Filter materials list"
                  style={{ width: '210px', height: '32px' }}
                />
              </div>

              <div className="materials-table-wrap">
                <table className="materials-table">
                  <thead>
                    <tr>
                      <th>Block Material</th>
                      <th>Category</th>
                      <th>Quantity</th>
                      <th>Stacks (64)</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMaterials.map((item) => (
                      <tr key={item.block.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              className="swatch-box"
                              style={{ backgroundColor: item.block.hex }}
                            />
                            <div>
                              <div style={{ fontWeight: 600 }}>{item.block.name}</div>
                              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                                {item.block.hex}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{item.block.category}</td>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          {item.count.toLocaleString()}
                        </td>
                        <td className="mono">{formatStacks(item.count)}</td>
                        <td className="mono">{item.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  padding: '10px 14px',
                  borderTop: '1px solid var(--border)',
                  background: 'var(--surface-alt)',
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)',
                }}
              >
                <strong>Palette Note:</strong> {activePalette.compatibilityNote}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
