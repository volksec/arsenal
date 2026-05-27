import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { AlertTriangle, RefreshCw, X, Search, Loader2, FileText, Download } from 'lucide-react';
import { api } from '../lib/api.js';

const FILTERS_KEY = 'pa::logs::filters';
const MAX_ENTRIES = 500;

const LEVEL_STYLES = {
  ERROR:   'bg-red-500/20 text-red-400 border-red-500/30',
  WARNING: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  WARN:    'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  INFO:    'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  DEBUG:   'bg-slate-500/20 text-slate-400 border-slate-500/30',
};

function LevelBadge({ level }) {
  const norm = (level || 'INFO').toUpperCase();
  const cls = LEVEL_STYLES[norm] || LEVEL_STYLES.INFO;
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-medium border ${cls} min-w-[3.5rem] justify-center`}>
      {norm.slice(0, 4)}
    </span>
  );
}

function formatTs(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 });
  } catch (_) { return ts; }
}

function loadFilters() {
  try {
    const raw = localStorage.getItem(FILTERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) { return {}; }
}

function saveFilters(filters) {
  try { localStorage.setItem(FILTERS_KEY, JSON.stringify(filters)); } catch (_) {}
}

export default function LogsView({ liveLog = [] }) {
  const saved = loadFilters();
  const [source,  setSource]  = useState(saved.source  || '');
  const [level,   setLevel]   = useState(saved.level   || '');
  const [search,  setSearch]  = useState(saved.search  || '');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [autoScroll, setAutoScroll] = useState(true);

  const listRef = useRef(null);
  const prevLiveLen = useRef(liveLog.length);

  // Persist filter preferences
  useEffect(() => {
    saveFilters({ source, level, search });
  }, [source, level, search]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: MAX_ENTRIES };
      if (source) params.source = source;
      if (level)  params.level  = level;
      if (search) params.search = search;
      const data = await api.getLogs(params);
      setEntries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load logs.');
    } finally {
      setLoading(false);
    }
  }, [source, level, search]);

  // Initial fetch + refetch when filters change
  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Merge live logs from WS
  useEffect(() => {
    if (liveLog.length === prevLiveLen.current) return;
    const newEntries = liveLog.slice(prevLiveLen.current);
    prevLiveLen.current = liveLog.length;
    setEntries((prev) => {
      const merged = [...prev, ...newEntries];
      return merged.slice(-MAX_ENTRIES);
    });
  }, [liveLog]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (autoScroll && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [entries, autoScroll]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(atBottom);
  }

  // Client-side filtering (for live entries that weren't re-fetched yet)
  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (source && !((e.source || '').toLowerCase().includes(source.toLowerCase()))) return false;
      if (level  && (e.level || '').toUpperCase() !== level.toUpperCase()) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !(e.message || '').toLowerCase().includes(q) &&
          !(e.source  || '').toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [entries, source, level, search]);

  // Collect unique sources for filter dropdown
  const sources = useMemo(() => {
    const set = new Set(entries.map((e) => e.source).filter(Boolean));
    return Array.from(set).sort();
  }, [entries]);

  return (
    <div className="p-6 space-y-5 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3">
        <FileText className="w-6 h-6 text-cyber-accent" />
        <h1 className="text-xl font-bold text-slate-100">System Logs</h1>
        <span className="badge bg-slate-700/50 text-slate-400 border-slate-600/40 text-xs ml-auto">
          {filtered.length} / {MAX_ENTRIES}
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Source filter */}
        <select
          className="input text-sm min-w-32"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="">All Sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        {/* Level filter */}
        <select
          className="input text-sm min-w-28"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">All Levels</option>
          {['DEBUG', 'INFO', 'WARNING', 'ERROR'].map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>

        {/* Search */}
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-full"
            placeholder="Search messages..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              onClick={() => setSearch('')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Actions */}
        <button
          className="btn-secondary flex items-center gap-1 text-sm"
          onClick={fetchLogs}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <button
          className="btn-ghost flex items-center gap-1 text-sm"
          onClick={() => setEntries([])}
        >
          <X className="w-4 h-4" />
          Clear
        </button>
        <button
          className="btn-secondary flex items-center gap-1 text-sm"
          title="Export Audit Log (admin)"
          onClick={async () => {
            try {
              const res = await api.exportAuditLog('json');
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url; a.download = 'audit_log.json'; a.click();
              URL.revokeObjectURL(url);
            } catch (e) { alert('Export failed: ' + e.message); }
          }}
        >
          <Download className="w-4 h-4" />
          Audit Log
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <span className="text-red-400 text-sm">{error}</span>
        </div>
      )}

      {/* Log table */}
      <div className="flex-1 overflow-hidden card border border-cyber-border">
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Carregando...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-600 gap-2">
            <FileText className="w-8 h-8 opacity-40" />
            <p className="text-sm">No log entries found.</p>
          </div>
        ) : (
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="overflow-y-auto h-full max-h-[60vh] font-mono text-xs"
          >
            <table className="w-full">
              <thead className="sticky top-0 bg-cyber-panel border-b border-cyber-border z-10">
                <tr className="text-left text-slate-500">
                  <th className="px-3 py-2 font-medium whitespace-nowrap w-32">Time</th>
                  <th className="px-3 py-2 font-medium w-20">Level</th>
                  <th className="px-3 py-2 font-medium w-32">Source</th>
                  <th className="px-3 py-2 font-medium">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/30">
                {filtered.map((entry, i) => {
                  const norm = (entry.level || 'INFO').toUpperCase();
                  const rowCls =
                    norm === 'ERROR' ? 'bg-red-500/3 hover:bg-red-500/8' :
                    norm === 'WARNING' || norm === 'WARN' ? 'hover:bg-yellow-500/5' :
                    'hover:bg-cyber-card/40';
                  return (
                    <tr key={i} className={`${rowCls} transition-colors`}>
                      <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap tabular-nums">
                        {formatTs(entry.ts)}
                      </td>
                      <td className="px-3 py-1.5">
                        <LevelBadge level={entry.level} />
                      </td>
                      <td className="px-3 py-1.5 text-slate-500 truncate max-w-[8rem]">
                        {entry.source || '—'}
                      </td>
                      <td className="px-3 py-1.5 text-slate-300 break-all">
                        {entry.message}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!autoScroll && (
        <button
          className="fixed bottom-6 right-6 btn-primary text-xs py-1.5 px-3 flex items-center gap-1 shadow-lg z-50"
          onClick={() => {
            setAutoScroll(true);
            if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
          }}
        >
          Scroll to bottom
        </button>
      )}
    </div>
  );
}
