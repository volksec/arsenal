import { useState, useEffect, useCallback } from 'react';
import {
  Radio, Plus, Trash2, AlertTriangle, Loader2, Check,
  X, Clock, CheckCircle, AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api.js';

function statusIndicator(monitor) {
  if (!monitor.last_checked) {
    return { dot: 'bg-slate-500', label: 'Never checked', cls: 'text-slate-500' };
  }
  const age = Date.now() - new Date(monitor.last_checked).getTime();
  const overdueMs = monitor.interval_minutes * 60 * 1000 * 1.5;
  if (age > overdueMs) {
    return { dot: 'bg-yellow-400 animate-pulse', label: 'Overdue', cls: 'text-yellow-400' };
  }
  return { dot: 'bg-green-400', label: 'OK', cls: 'text-green-400' };
}

function formatRelative(ts) {
  if (!ts) return '—';
  const diff = Date.now() - new Date(ts).getTime();
  const s = Math.floor(diff / 1000);
  if (s <  60)  return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function AddMonitorForm({ onSave, onBulkSave, onCancel }) {
  const [bulk, setBulk] = useState(false);

  // Single mode state
  const [form, setForm] = useState({ name: '', url: '', interval_minutes: 60 });

  // Bulk mode state
  const [bulkUrls, setBulkUrls]     = useState('');
  const [bulkPrefix, setBulkPrefix] = useState('monitor');
  const [bulkInterval, setBulkInterval] = useState(60);

  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  function parsedBulkUrls() {
    return bulkUrls
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => (l.startsWith('http://') || l.startsWith('https://') ? l : `https://${l}`));
  }

  async function handleSubmitSingle(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.url.trim()) {
      setError('Name and URL are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ ...form, interval_minutes: Number(form.interval_minutes) || 60 });
    } catch (err) {
      setError(err.message || 'Failed to add monitor.');
      setSaving(false);
    }
  }

  async function handleSubmitBulk(e) {
    e.preventDefault();
    const urls = parsedBulkUrls();
    if (urls.length === 0) {
      setError('No valid URLs found. Each line must start with http:// or https://');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const monitors = urls.map((url) => {
        const hostname = (() => { try { return new URL(url).hostname; } catch { return url; } })();
        return {
          name: `${bulkPrefix}-${hostname}`,
          url,
          interval_minutes: Number(bulkInterval) || 60,
        };
      });
      await onBulkSave(monitors);
    } catch (err) {
      setError(err.message || 'Failed to add monitors.');
      setSaving(false);
    }
  }

  const validBulkCount = parsedBulkUrls().length;

  return (
    <div className="card border border-cyber-accent/30 bg-cyber-accent/3 p-4 animate-fade-in space-y-3">
      {/* Mode toggle */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">
          {bulk ? 'Bulk Import URLs' : 'Add Monitor'}
        </h3>
        <div className="flex items-center gap-1 bg-cyber-panel rounded-md p-0.5">
          <button
            type="button"
            onClick={() => { setBulk(false); setError(''); }}
            className={`px-3 py-1 text-xs rounded transition-colors ${!bulk ? 'bg-cyber-accent text-cyber-bg font-medium' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Single
          </button>
          <button
            type="button"
            onClick={() => { setBulk(true); setError(''); }}
            className={`px-3 py-1 text-xs rounded transition-colors ${bulk ? 'bg-cyber-accent text-cyber-bg font-medium' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Bulk Import
          </button>
        </div>
      </div>

      {!bulk ? (
        <form onSubmit={handleSubmitSingle} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-32">
            <label className="label text-xs">Name</label>
            <input
              className="input w-full text-sm"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="My Target"
              autoFocus
              disabled={saving}
            />
          </div>
          <div className="flex-[2] min-w-48">
            <label className="label text-xs">URL</label>
            <input
              className="input w-full text-sm font-mono"
              value={form.url}
              onChange={(e) => set('url', e.target.value)}
              placeholder="https://example.com"
              disabled={saving}
            />
          </div>
          <div className="min-w-28">
            <label className="label text-xs">Interval (min)</label>
            <input
              className="input w-full text-sm"
              type="number"
              min="1"
              value={form.interval_minutes}
              onChange={(e) => set('interval_minutes', e.target.value)}
              disabled={saving}
            />
          </div>
          {error && <p className="text-red-400 text-xs w-full">{error}</p>}
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" className="btn-ghost text-sm flex items-center gap-1" onClick={onCancel} disabled={saving}>
              <X className="w-4 h-4" />Cancel
            </button>
            <button type="submit" className="btn-primary text-sm flex items-center gap-1" disabled={saving || !form.name.trim() || !form.url.trim()}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Add Monitor
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmitBulk} className="space-y-3">
          <div>
            <label className="label text-xs">URLs (uma por linha — com ou sem http:// · https:// será adicionado automaticamente)</label>
            <textarea
              className="input w-full text-sm font-mono"
              rows={8}
              value={bulkUrls}
              onChange={(e) => setBulkUrls(e.target.value)}
              placeholder={'https://example.com\nhttps://target.io\nhttps://app.site.com'}
              disabled={saving}
              style={{ resize: 'vertical' }}
            />
            {validBulkCount > 0 && (
              <p className="text-xs text-cyber-accent mt-1">{validBulkCount} URL{validBulkCount !== 1 ? 's' : ''} válida{validBulkCount !== 1 ? 's' : ''} detectada{validBulkCount !== 1 ? 's' : ''}</p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-32">
              <label className="label text-xs">Prefixo do nome</label>
              <input
                className="input w-full text-sm"
                value={bulkPrefix}
                onChange={(e) => setBulkPrefix(e.target.value)}
                placeholder="monitor"
                disabled={saving}
              />
            </div>
            <div className="min-w-28">
              <label className="label text-xs">Interval (min)</label>
              <input
                className="input w-full text-sm"
                type="number"
                min="1"
                value={bulkInterval}
                onChange={(e) => setBulkInterval(e.target.value)}
                disabled={saving}
              />
            </div>
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex items-center gap-2 justify-end">
            <button type="button" className="btn-ghost text-sm flex items-center gap-1" onClick={onCancel} disabled={saving}>
              <X className="w-4 h-4" />Cancel
            </button>
            <button
              type="submit"
              className="btn-primary text-sm flex items-center gap-1"
              disabled={saving || validBulkCount === 0}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {saving ? 'Adicionando...' : `Adicionar ${validBulkCount} monitor${validBulkCount !== 1 ? 's' : ''}`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function MonitorsView() {
  const [monitors, setMonitors] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [adding,   setAdding]   = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const fetchMonitors = useCallback(async () => {
    try {
      const data = await api.getMonitors();
      setMonitors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load monitors.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMonitors();
    const interval = setInterval(fetchMonitors, 30000);
    return () => clearInterval(interval);
  }, [fetchMonitors]);

  function flash(msg) {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3000);
  }

  async function handleAdd(data) {
    await api.addMonitor(data);
    setAdding(false);
    flash('Monitor added.');
    await fetchMonitors();
  }

  async function handleBulkAdd(monitors) {
    for (const m of monitors) {
      await api.addMonitor(m);
    }
    setAdding(false);
    flash(`${monitors.length} monitor${monitors.length !== 1 ? 's' : ''} adicionado${monitors.length !== 1 ? 's' : ''}.`);
    await fetchMonitors();
  }

  async function handleDelete(monitor) {
    if (!confirm(`Delete monitor "${monitor.name}"?`)) return;
    setDeletingId(monitor.id);
    try {
      await api.deleteMonitor(monitor.id);
      flash(`Monitor "${monitor.name}" deleted.`);
      await fetchMonitors();
    } catch (err) {
      setError(err.message || 'Delete failed.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteAll() {
    if (monitors.length === 0) return;
    if (!confirm(`Remover todos os ${monitors.length} monitor${monitors.length !== 1 ? 'es' : ''}? Esta ação não pode ser desfeita.`)) return;
    setDeletingAll(true);
    setError('');
    try {
      await Promise.all(monitors.map(m => api.deleteMonitor(m.id).catch(() => {})));
      flash(`${monitors.length} monitor${monitors.length !== 1 ? 'es removidos' : ' removido'}.`);
      await fetchMonitors();
    } catch (err) {
      setError(err.message || 'Falha ao remover monitores.');
    } finally {
      setDeletingAll(false);
    }
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Radio className="w-6 h-6 text-cyber-accent" />
          <h1 className="text-xl font-bold text-slate-100">URL Monitors</h1>
          <span className="badge bg-slate-700/50 text-slate-400 border-slate-600/40 text-xs">
            {monitors.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {monitors.length > 0 && (
            <button
              className="flex items-center gap-1.5 text-sm text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg border border-red-500/30 hover:bg-red-500/10 transition-colors"
              onClick={handleDeleteAll}
              disabled={deletingAll || loading}
            >
              {deletingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Remover Todos
            </button>
          )}
          <button
            className="btn-primary flex items-center gap-1.5 text-sm"
            onClick={() => setAdding(true)}
            disabled={adding}
          >
            <Plus className="w-4 h-4" />
            Add Monitor
          </button>
        </div>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 animate-fade-in">
          <CheckCircle className="w-4 h-4 text-green-400" />
          <span className="text-green-400 text-sm">{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <span className="text-red-400 text-sm">{error}</span>
        </div>
      )}

      {/* Add form */}
      {adding && (
        <AddMonitorForm onSave={handleAdd} onBulkSave={handleBulkAdd} onCancel={() => setAdding(false)} />
      )}

      {/* Monitors list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Carregando...</span>
        </div>
      ) : monitors.length === 0 ? (
        <div className="card border border-cyber-border flex flex-col items-center justify-center py-16 text-slate-600 gap-2">
          <Radio className="w-10 h-10 opacity-30" />
          <p className="text-sm">No monitors configured.</p>
          <p className="text-xs">Add a monitor to track changes in URL file targets.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {monitors.map((monitor) => {
            const status = statusIndicator(monitor);
            return (
              <div
                key={monitor.id}
                className="card border border-cyber-border p-4 hover:border-cyber-border/80 transition-colors animate-fade-in"
              >
                <div className="flex items-start justify-between gap-3">
                  {/* Left info */}
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Status dot */}
                    <div className="flex-shrink-0 mt-1">
                      <span
                        className={`block w-2.5 h-2.5 rounded-full ${status.dot}`}
                        title={status.label}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200">{monitor.name}</span>
                        {/* Active toggle indicator */}
                        <span className={`text-xs px-1.5 py-0.5 rounded-full border ${
                          monitor.active
                            ? 'bg-green-500/10 text-green-400 border-green-500/20'
                            : 'bg-slate-700/40 text-slate-500 border-slate-600/20'
                        }`}>
                          {monitor.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-slate-500 truncate max-w-sm mt-0.5">
                        {monitor.url}
                      </p>
                    </div>
                  </div>

                  {/* Right actions */}
                  <button
                    className="btn-ghost p-1.5 text-slate-500 hover:text-red-400 flex-shrink-0"
                    onClick={() => handleDelete(monitor)}
                    disabled={deletingId === monitor.id}
                    title="Delete monitor"
                  >
                    {deletingId === monitor.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Trash2 className="w-4 h-4" />
                    }
                  </button>
                </div>

                {/* Stats row */}
                <div className="flex items-center gap-4 mt-3 pt-3 border-t border-cyber-border/60 text-xs text-slate-500 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Every {monitor.interval_minutes} min
                  </span>
                  <span className="flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Last check: {formatRelative(monitor.last_checked)}
                  </span>
                  {monitor.last_count != null && (
                    <span className="flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {monitor.last_count} entries
                    </span>
                  )}
                  <span className={`ml-auto flex items-center gap-1 font-medium ${status.cls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${status.dot.replace('animate-pulse', '')}`} />
                    {status.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
