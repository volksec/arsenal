import { useState, useEffect, useCallback } from 'react';
import {
  Camera, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  AlertTriangle, Loader2, ExternalLink,
} from 'lucide-react';
import { api } from '../lib/api.js';

const PAGE_SIZES = [10, 20, 50];

function Pagination({ page, pages, total, pageSize, onPage }) {
  if (pages <= 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end   = Math.min(page * pageSize, total);
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-slate-500">
        {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-0.5 ml-1">
        <button className="btn-ghost p-1.5" onClick={() => onPage(1)} disabled={page === 1} title="First">
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button className="btn-ghost p-1.5" onClick={() => onPage(page - 1)} disabled={page === 1} title="Previous">
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="text-xs text-slate-400 px-3 py-1.5 rounded border border-cyber-border bg-cyber-card tabular-nums">
          {page} / {pages}
        </span>
        <button className="btn-ghost p-1.5" onClick={() => onPage(page + 1)} disabled={page === pages} title="Next">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button className="btn-ghost p-1.5" onClick={() => onPage(pages)} disabled={page === pages} title="Last">
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function ScreenshotsGallery({ target: targetProp }) {
  const [target,   setTarget]   = useState(targetProp || '');
  const [pageSize, setPageSize] = useState(20);
  const [page,     setPage]     = useState(1);
  const [data,     setData]     = useState(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const load = useCallback(async (p, ps, tgt) => {
    const t = tgt !== undefined ? tgt : target;
    if (!t.trim()) return;
    setLoading(true);
    setError('');
    try {
      const result = await api.getScreenshots(t.trim(), p, ps);
      setData(result);
      setPage(p);
    } catch (err) {
      setError(err.message || 'Failed to load screenshots.');
    } finally {
      setLoading(false);
    }
  }, [target]);

  // Initial load when targetProp changes
  useEffect(() => {
    if (targetProp) {
      setTarget(targetProp);
      load(1, pageSize, targetProp);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetProp]);

  function handlePageSize(ps) {
    setPageSize(ps);
    load(1, ps);
  }

  function handlePage(p) {
    load(p, pageSize);
  }

  function handleTargetSearch(e) {
    e.preventDefault();
    setPage(1);
    load(1, pageSize, target);
  }

  const pagination = data ? (
    <Pagination
      page={data.page || page}
      pages={data.pages || 1}
      total={data.total || 0}
      pageSize={pageSize}
      onPage={handlePage}
    />
  ) : null;

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Camera className="w-6 h-6 text-cyber-accent" />
        <h1 className="text-xl font-bold text-slate-100">Screenshots Gallery</h1>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Target selector (shown when no targetProp) */}
        {!targetProp && (
          <form onSubmit={handleTargetSearch} className="flex items-center gap-2 flex-1 min-w-48">
            <input
              className="input font-mono flex-1"
              placeholder="target.com"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <button type="submit" className="btn-primary text-sm py-2" disabled={!target.trim() || loading}>
              Load
            </button>
          </form>
        )}

        {/* Page size */}
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 whitespace-nowrap">Per page:</label>
          <select
            className="input text-sm py-1.5 min-w-16"
            value={pageSize}
            onChange={(e) => handlePageSize(Number(e.target.value))}
          >
            {PAGE_SIZES.map((ps) => (
              <option key={ps} value={ps}>{ps}</option>
            ))}
          </select>
        </div>

        {/* Pagination info (top) */}
        {pagination}
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-4">
          <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Carregando...</span>
        </div>
      ) : !data && !error ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-600 gap-2">
          <Camera className="w-10 h-10 opacity-30" />
          <p className="text-sm">Enter a target domain to load screenshots.</p>
        </div>
      ) : data?.screenshots?.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-600 gap-2">
          <Camera className="w-10 h-10 opacity-30" />
          <p className="text-sm">No screenshots found for this target.</p>
        </div>
      ) : data?.screenshots ? (
        <>
          {/* Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {data.screenshots.map((filename) => {
              const imgUrl = api.screenshotUrl(target || targetProp, filename);
              return (
                <div
                  key={filename}
                  className="card border border-cyber-border overflow-hidden group cursor-pointer hover:border-cyber-accent/50 transition-all hover:shadow-lg"
                  style={{ '--tw-shadow-color': 'rgba(34,211,238,0.1)' }}
                  onClick={() => window.open(imgUrl, '_blank')}
                >
                  {/* Thumbnail */}
                  <div className="relative aspect-video bg-slate-800 overflow-hidden">
                    <img
                      src={imgUrl}
                      alt={filename}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.nextElementSibling.style.display = 'flex';
                      }}
                    />
                    <div
                      className="absolute inset-0 items-center justify-center text-slate-600 text-xs hidden"
                      style={{ display: 'none' }}
                    >
                      <Camera className="w-6 h-6 opacity-40" />
                    </div>
                    {/* Overlay */}
                    <div className="absolute inset-0 bg-cyber-accent/0 group-hover:bg-cyber-accent/5 transition-colors flex items-center justify-center">
                      <ExternalLink className="w-6 h-6 text-cyber-accent opacity-0 group-hover:opacity-80 transition-opacity" />
                    </div>
                  </div>
                  {/* Filename */}
                  <div className="px-2 py-1.5 bg-cyber-panel/60">
                    <p className="text-xs text-slate-500 font-mono truncate" title={filename}>
                      {filename}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom pagination */}
          <div className="flex justify-center pt-2">
            {pagination}
          </div>
        </>
      ) : null}
    </div>
  );
}
