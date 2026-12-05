import React, { useMemo, useState } from 'react';

export interface SeoPresetItem {
  path: string;
  label: string;
  title: string;
  description: string;
  h1: string;
  hasCanonical: boolean;
  hasOgImage: boolean;
}

export interface GoogleSearchPreviewProps {
  presets: SeoPresetItem[];
  deploymentBaseUrl: string;
  faviconUrl: string;
}

function truncateAtWord(text: string, maxChars: number): { text: string; truncated: boolean } {
  const clean = text.trim();
  if (clean.length <= maxChars) return { text: clean, truncated: false };
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice;
  return { text: `${cut} …`, truncated: true };
}

function formatGoogleBreadcrumb(deploymentBaseUrl: string, path: string): string {
  const base = deploymentBaseUrl.replace(/\/$/, '');
  const cleanPath = path.replace(/^\/|\/$/g, '');
  if (!cleanPath) return `${base}/`;
  return `${base} › ${cleanPath.split('/').join(' › ')}`;
}

export default function GoogleSearchPreview({
  presets,
  deploymentBaseUrl,
  faviconUrl,
}: GoogleSearchPreviewProps) {
  const initial = presets[0];

  const [selectedPath, setSelectedPath] = useState<string>(initial?.path ?? '/');
  const [siteName, setSiteName] = useState<string>('ekvansh9-pixel.github.io');
  const [baseUrl, setBaseUrl] = useState<string>(deploymentBaseUrl);
  const [pagePath, setPagePath] = useState<string>(initial?.path ?? '/');
  const [seoTitle, setSeoTitle] = useState<string>(initial?.title ?? '');
  const [metaDesc, setMetaDesc] = useState<string>(initial?.description ?? '');

  // Audit all pages for duplicates and missing metadata
  const auditReport = useMemo(() => {
    const titleCounts = new Map<string, number>();
    const descCounts = new Map<string, number>();

    for (const p of presets) {
      const t = p.title.trim();
      const d = p.description.trim();
      if (t) titleCounts.set(t, (titleCounts.get(t) ?? 0) + 1);
      if (d) descCounts.set(d, (descCounts.get(d) ?? 0) + 1);
    }

    return presets.map((p) => {
      const issues: string[] = [];
      if (!p.title.trim()) issues.push('Missing title');
      if (!p.description.trim()) issues.push('Missing description');
      if (!p.h1.trim()) issues.push('Missing H1');
      if (!p.hasCanonical) issues.push('Missing canonical');
      if (!p.hasOgImage) issues.push('Missing og:image');
      if ((titleCounts.get(p.title.trim()) ?? 0) > 1) issues.push('Duplicate title');
      if ((descCounts.get(p.description.trim()) ?? 0) > 1) issues.push('Duplicate description');
      if (p.title.trim().length > 60) issues.push(`Title > 60 chars (${p.title.trim().length})`);
      if (p.description.trim().length > 160) issues.push(`Desc > 160 chars (${p.description.trim().length})`);
      return { ...p, issues };
    });
  }, [presets]);

  const totalIssues = useMemo(
    () => auditReport.reduce((acc, row) => acc + row.issues.length, 0),
    [auditReport]
  );

  const handleSelectPreset = (path: string) => {
    setSelectedPath(path);
    const found = presets.find((p) => p.path === path);
    if (found) {
      setPagePath(found.path);
      setSeoTitle(found.title);
      setMetaDesc(found.description);
    }
  };

  const desktopTitle = useMemo(() => truncateAtWord(seoTitle, 60), [seoTitle]);
  const desktopDesc = useMemo(() => truncateAtWord(metaDesc, 158), [metaDesc]);
  const mobileTitle = useMemo(() => truncateAtWord(seoTitle, 55), [seoTitle]);
  const mobileDesc = useMemo(() => truncateAtWord(metaDesc, 120), [metaDesc]);
  const displayBreadcrumb = useMemo(
    () => formatGoogleBreadcrumb(baseUrl, pagePath),
    [baseUrl, pagePath]
  );

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Honest Approximation & Subdirectory Notice */}
      <div
        role="note"
        style={{
          padding: '12px 16px',
          borderRadius: '6px',
          border: '1px solid var(--accent-border)',
          background: 'var(--accent-soft)',
          fontSize: '0.88rem',
        }}
      >
        <strong>Development-Only SERP Approximation:</strong> Excluded from production builds (<code>noindex, nofollow</code>).{' '}
        This simulator uses actual page metadata to approximate desktop and mobile Google results, not Google&rsquo;s exact rendering engine (Google generates titles and snippets algorithmically).{' '}
        Because this site deploys under a GitHub Pages repository subpath (<code>/blockblueprint/</code>), Google&rsquo;s Site Name system applies to the host (<code>ekvansh9-pixel.github.io</code>) rather than subdirectories.
      </div>

      {/* Interactive Metadata Editor */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="panel-title">Live SERP Metadata Inspector</h2>
          <select
            aria-label="Select page metadata to preview"
            className="select-field"
            value={selectedPath}
            onChange={(e) => handleSelectPreset(e.target.value)}
            style={{ width: 'auto', minWidth: '260px', height: '34px' }}
          >
            {presets.map((p) => (
              <option key={p.path} value={p.path}>
                {p.label} ({p.path})
              </option>
            ))}
          </select>
        </div>

        <div className="panel-body" style={{ display: 'grid', gap: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label htmlFor="serp-sitename" className="control-label">
                <span>Displayed Host / Site Label</span>
              </label>
              <input
                id="serp-sitename"
                type="text"
                className="input-field"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="serp-domain" className="control-label">
                <span>GitHub Pages Base URL</span>
              </label>
              <input
                id="serp-domain"
                type="text"
                className="input-field mono"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="serp-path" className="control-label">
                <span>Page Path</span>
              </label>
              <input
                id="serp-path"
                type="text"
                className="input-field mono"
                value={pagePath}
                onChange={(e) => setPagePath(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="serp-title" className="control-label">
              <span>SEO Title Tag</span>
              <span
                className="mono"
                style={{
                  color: seoTitle.length > 60 || seoTitle.length === 0 ? 'var(--danger)' : 'var(--accent)',
                }}
              >
                {seoTitle.length} chars •{' '}
                {seoTitle.length === 0
                  ? 'Missing title'
                  : desktopTitle.truncated
                    ? 'Desktop/mobile may truncate'
                    : mobileTitle.truncated
                      ? 'Mobile may wrap/truncate'
                      : 'Optimal length'}
              </span>
            </label>
            <input
              id="serp-title"
              type="text"
              className="input-field"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="serp-desc" className="control-label">
              <span>Meta Description</span>
              <span
                className="mono"
                style={{
                  color: metaDesc.length > 160 || metaDesc.length === 0 ? 'var(--danger)' : 'var(--accent)',
                }}
              >
                {metaDesc.length} chars •{' '}
                {metaDesc.length === 0
                  ? 'Missing description'
                  : desktopDesc.truncated
                    ? 'Truncates on desktop & mobile'
                    : mobileDesc.truncated
                      ? 'Fits desktop; mobile truncates ~120 chars'
                      : 'Optimal length'}
              </span>
            </label>
            <textarea
              id="serp-desc"
              rows={3}
              className="input-field"
              value={metaDesc}
              onChange={(e) => setMetaDesc(e.target.value)}
              style={{ height: 'auto', padding: '8px 10px', resize: 'vertical' }}
            />
          </div>
        </div>
      </div>

      {/* Desktop & Mobile Search Previews */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
          alignItems: 'start',
        }}
      >
        {/* Desktop */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Desktop Google Search Approximation</h3>
            <span className="mono" style={{ fontSize: '0.75rem', color: desktopTitle.truncated ? 'var(--danger)' : 'var(--text-muted)' }}>
              {desktopTitle.truncated ? 'Title truncated' : 'Full title shown'}
            </span>
          </div>
          <div className="panel-body" style={{ background: '#ffffff', color: '#202124', borderRadius: '0 0 6px 6px' }}>
            <div style={{ maxWidth: '600px', fontFamily: 'Arial, sans-serif' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
                <span
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: '#f1f3f4',
                    border: '1px solid #dadce0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  <img src={faviconUrl} alt="Site favicon" width={18} height={18} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', lineHeight: '20px', color: '#202124' }}>
                    {siteName || 'ekvansh9-pixel.github.io'}
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      lineHeight: '16px',
                      color: '#4d5156',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {displayBreadcrumb}
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: '20px',
                  lineHeight: '26px',
                  color: '#1a0dab',
                  fontWeight: 400,
                  marginBottom: '4px',
                }}
              >
                {desktopTitle.text || 'Untitled Page'}
              </div>

              <div style={{ fontSize: '14px', lineHeight: '22px', color: '#4d5156' }}>
                {desktopDesc.text || 'No meta description provided.'}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Mobile Google Search Approximation</h3>
            <span className="mono" style={{ fontSize: '0.75rem', color: mobileTitle.truncated ? 'var(--danger)' : 'var(--text-muted)' }}>
              {mobileTitle.truncated ? 'Title truncated' : 'Full title shown'}
            </span>
          </div>
          <div className="panel-body" style={{ background: '#f2f2f2', borderRadius: '0 0 6px 6px' }}>
            <div
              style={{
                maxWidth: '360px',
                marginInline: 'auto',
                background: '#ffffff',
                color: '#202124',
                padding: '14px',
                borderRadius: '10px',
                border: '1px solid #e0e0e0',
                fontFamily: 'Roboto, Arial, sans-serif',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    background: '#f1f3f4',
                    border: '1px solid #dadce0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img src={faviconUrl} alt="Mobile site favicon" width={16} height={16} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', lineHeight: '18px', color: '#202124', fontWeight: 500 }}>
                    {siteName || 'ekvansh9-pixel.github.io'}
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      lineHeight: '16px',
                      color: '#4d5156',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {displayBreadcrumb}
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: '18px',
                  lineHeight: '24px',
                  color: '#1558d6',
                  marginBottom: '6px',
                }}
              >
                {mobileTitle.text || 'Untitled Page'}
              </div>

              <div style={{ fontSize: '14px', lineHeight: '20px', color: '#4d5156' }}>
                {mobileDesc.text || 'No meta description provided.'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Site-Wide Duplicate & Missing Metadata Audit Table */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            Site-Wide Metadata Audit ({auditReport.length} Pages • {totalIssues} Issues)
          </h3>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="materials-table">
            <thead>
              <tr>
                <th>Page</th>
                <th>Title (Chars)</th>
                <th>Desc (Chars)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {auditReport.map((row) => (
                <tr key={row.path}>
                  <td className="mono">
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => handleSelectPreset(row.path)}
                    >
                      {row.path}
                    </button>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.title}</div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {row.title.length} chars • H1: {row.h1}
                    </div>
                  </td>
                  <td className="mono">{row.description.length}</td>
                  <td>
                    {row.issues.length === 0 ? (
                      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Pass</span>
                    ) : (
                      <span style={{ color: 'var(--danger)', fontWeight: 600 }}>
                        {row.issues.join(', ')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
