import React, { useMemo, useState } from 'react';
import { formatStacks } from '../lib/materials';

type StructureMode = 'wall' | 'hollow-box' | 'solid';

export default function MaterialCalculatorWidget() {
  const [mode, setMode] = useState<StructureMode>('wall');
  const [width, setWidth] = useState<number>(64);
  const [height, setHeight] = useState<number>(48);
  const [depth, setDepth] = useState<number>(16);
  const [wastePct, setWastePct] = useState<number>(5);

  const stats = useMemo(() => {
    const w = Math.max(1, Math.min(512, Math.round(width || 1)));
    const h = Math.max(1, Math.min(512, Math.round(height || 1)));
    const d = Math.max(1, Math.min(512, Math.round(depth || 1)));

    let baseBlocks = 0;
    if (mode === 'wall') {
      baseBlocks = w * h;
    } else if (mode === 'solid') {
      baseBlocks = w * h * d;
    } else {
      // Hollow box shell (walls + floor + ceiling without double-counting edges)
      if (w <= 2 || h <= 2 || d <= 2) {
        baseBlocks = w * h * d;
      } else {
        baseBlocks = w * h * d - (w - 2) * (h - 2) * (d - 2);
      }
    }

    const bufferBlocks = Math.ceil(baseBlocks * (Math.max(0, wastePct) / 100));
    const totalWithBuffer = baseBlocks + bufferBlocks;
    const stacks = Math.ceil(totalWithBuffer / 64);
    const shulkers = Number((totalWithBuffer / (64 * 27)).toFixed(2));
    const doubleChests = Number((totalWithBuffer / (64 * 54)).toFixed(2));

    return {
      baseBlocks,
      bufferBlocks,
      totalWithBuffer,
      stacks,
      shulkers,
      doubleChests,
      stackText: formatStacks(totalWithBuffer),
    };
  }, [mode, width, height, depth, wastePct]);

  return (
    <div className="panel" style={{ marginBottom: '24px' }}>
      <div className="panel-header">
        <h2 className="panel-title">Quick Dimension &amp; Stack Calculator</h2>
        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          1 stack = 64 blocks • 1 shulker = 1,728 blocks
        </span>
      </div>
      <div className="panel-body">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div>
            <label htmlFor="calc-mode" className="control-label">
              <span>Structure Type</span>
            </label>
            <select
              id="calc-mode"
              className="select-field"
              value={mode}
              onChange={(e) => setMode(e.target.value as StructureMode)}
            >
              <option value="wall">Flat Wall / Pixel Art (W × H)</option>
              <option value="hollow-box">Hollow Building Shell (W × H × D)</option>
              <option value="solid">Solid Volume (W × H × D)</option>
            </select>
          </div>
          <div>
            <label htmlFor="calc-w" className="control-label">
              <span>Width (Blocks)</span>
            </label>
            <input
              id="calc-w"
              type="number"
              min={1}
              max={512}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="input-field mono"
            />
          </div>
          <div>
            <label htmlFor="calc-h" className="control-label">
              <span>Height (Blocks)</span>
            </label>
            <input
              id="calc-h"
              type="number"
              min={1}
              max={512}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
              className="input-field mono"
            />
          </div>
          {mode !== 'wall' && (
            <div>
              <label htmlFor="calc-d" className="control-label">
                <span>Depth (Blocks)</span>
              </label>
              <input
                id="calc-d"
                type="number"
                min={1}
                max={512}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                className="input-field mono"
              />
            </div>
          )}
          <div>
            <label htmlFor="calc-waste" className="control-label">
              <span>Scaffolding / Spare (%)</span>
            </label>
            <input
              id="calc-waste"
              type="number"
              min={0}
              max={50}
              value={wastePct}
              onChange={(e) => setWastePct(Number(e.target.value))}
              className="input-field mono"
            />
          </div>
        </div>

        <div className="stats-strip" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <div className="stat-cell">
            <div className="stat-label">Exact Blocks</div>
            <div className="stat-value">{stats.baseBlocks.toLocaleString()}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">With {wastePct}% Buffer</div>
            <div className="stat-value">{stats.totalWithBuffer.toLocaleString()}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Stacks Needed</div>
            <div className="stat-value">{stats.stackText}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Shulker Boxes</div>
            <div className="stat-value">
              {stats.shulkers} <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>({stats.doubleChests} dbl chests)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
