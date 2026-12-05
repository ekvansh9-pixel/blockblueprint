import React, { useMemo, useState } from 'react';
import { hexToRgb, labDistanceSq, rgbDistanceSq, srgbToLab } from '../lib/color';
import { PALETTES, getPaletteById, type BlockCategory } from '../lib/palettes';

const CATEGORIES: ('All' | BlockCategory)[] = [
  'All',
  'Concrete',
  'Wool',
  'Terracotta',
  'Stone & Bricks',
  'Wood & Planks',
  'Natural',
  'Metals & Gems',
];

export default function PaletteExplorer() {
  const [selectedPaletteId, setSelectedPaletteId] = useState<string>('full-builder');
  const [category, setCategory] = useState<'All' | BlockCategory>('All');
  const [search, setSearch] = useState<string>('');
  const [testHex, setTestHex] = useState<string>('#3B873E');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const palette = useMemo(() => getPaletteById(selectedPaletteId), [selectedPaletteId]);

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return palette.blocks.filter((b) => {
      if (category !== 'All' && b.category !== category) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.hex.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [palette, category, search]);

  const nearestMatches = useMemo(() => {
    const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(testHex) ? testHex : '#3B873E';
    const rgb = hexToRgb(cleanHex);
    const lab = srgbToLab(rgb.r, rgb.g, rgb.b);

    const byLab = [...palette.blocks]
      .map((b) => ({ block: b, dist: Math.sqrt(labDistanceSq(lab, b.lab)) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);

    const byRgb = [...palette.blocks]
      .map((b) => ({
        block: b,
        dist: Math.round(Math.sqrt(rgbDistanceSq(rgb.r, rgb.g, rgb.b, b.rgb.r, b.rgb.g, b.rgb.b))),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);

    return { byLab, byRgb };
  }, [palette, testHex]);

  const copyHex = async (id: string, hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Interactive Color Matcher */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="panel-title">Live Color-to-Block Matcher</h2>
          <a
            href={`${(import.meta.env.BASE_URL || '/').replace(/\/$/, '')}/?palette=${palette.id}#generator`}
            className="btn btn-primary btn-sm"
          >
            Open &ldquo;{palette.shortName}&rdquo; in Generator
          </a>
        </div>
        <div className="panel-body">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '14px',
              marginBottom: '16px',
            }}
          >
            <label htmlFor="pal-color-pick" style={{ fontWeight: 600, fontSize: '0.88rem' }}>
              Test any target color:
            </label>
            <input
              id="pal-color-pick"
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(testHex) ? testHex : '#3B873E'}
              onChange={(e) => setTestHex(e.target.value.toUpperCase())}
              style={{ width: '44px', height: '34px', padding: 0, border: '1px solid var(--border)', cursor: 'pointer' }}
            />
            <input
              type="text"
              value={testHex}
              onChange={(e) => setTestHex(e.target.value.toUpperCase())}
              aria-label="Hex color code to match"
              className="input-field mono"
              style={{ width: '120px', height: '34px' }}
            />
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Comparing against <strong>{palette.blocks.length}</strong> blocks in {palette.shortName}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '14px',
            }}
          >
            <div className="flat-item">
              <h3 style={{ fontSize: '0.88rem', marginBottom: '10px' }}>
                Top CIELAB Perceptual Matches
              </h3>
              <div style={{ display: 'grid', gap: '8px' }}>
                {nearestMatches.byLab.map((m, idx) => (
                  <div
                    key={m.block.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.84rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>#{idx + 1}</span>
                      <span className="swatch-box" style={{ backgroundColor: m.block.hex }} />
                      <strong>{m.block.name}</strong>
                    </div>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      ΔE {m.dist.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flat-item">
              <h3 style={{ fontSize: '0.88rem', marginBottom: '10px' }}>
                Top RGB Euclidean Matches
              </h3>
              <div style={{ display: 'grid', gap: '8px' }}>
                {nearestMatches.byRgb.map((m, idx) => (
                  <div
                    key={m.block.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.84rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>#{idx + 1}</span>
                      <span className="swatch-box" style={{ backgroundColor: m.block.hex }} />
                      <strong>{m.block.name}</strong>
                    </div>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      dist {m.dist}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filterable Palette Swatch Grid */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <label htmlFor="pal-select" className="sr-only" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              Palette:
            </label>
            <select
              id="pal-select"
              className="select-field"
              value={selectedPaletteId}
              onChange={(e) => setSelectedPaletteId(e.target.value)}
              style={{ width: 'auto', minWidth: '240px', height: '34px' }}
            >
              {PALETTES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by block category"
              className="select-field"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'All' | BlockCategory)}
              style={{ width: 'auto', height: '34px' }}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <input
            type="search"
            className="input-field"
            placeholder="Search block name or hex..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search curated block palette"
            style={{ width: '220px', height: '34px' }}
          />
        </div>

        <div className="panel-body">
          <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {palette.description} <strong>Compatibility:</strong> {palette.compatibilityNote}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: '10px',
            }}
          >
            {filteredBlocks.map((block) => (
              <div
                key={block.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '10px',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  background: 'var(--surface-alt)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <span
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '4px',
                      backgroundColor: block.hex,
                      border: '1px solid rgba(0,0,0,0.22)',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {block.name}
                    </div>
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {block.hex} • {block.survivalEase}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void copyHex(block.id, block.hex)}
                  title={`Copy ${block.hex}`}
                >
                  {copiedId === block.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
