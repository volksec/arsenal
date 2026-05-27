import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Play, Pause, RotateCcw, X, Target, ChevronRight,
  AlertTriangle, CheckCircle, Clock, Loader2, Zap,
  Search, Globe, Camera, Radar, Shield, Server,
  Upload, Trash2, BarChart3, Copy, Eye, Network, AlertCircle, Key, Cloud,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useWebSocket } from '../lib/useWebSocket.js';
import { checkScope } from './tools/ScopeValidator.jsx';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const ALL_STEPS = [
  { id: 'subdomain_enum',      label: 'Subdomain Enum',    icon: Globe },
  { id: 'dns_probe',           label: 'DNS Probe',         icon: Radar },
  { id: 'http_probe',          label: 'HTTP Probe',        icon: Server },
  { id: 'screenshot',          label: 'Screenshot',        icon: Camera },
  { id: 'web_discovery',       label: 'Web Discovery',     icon: Search },
  { id: 'port_scan_nmap',      label: 'Port Scan (Nmap)',  icon: Network },
  { id: 'subdomain_takeover',  label: 'Takeover Check',   icon: AlertCircle },
  { id: 'js_secret_finder',      label: 'JS Secrets',        icon: Key },
  { id: 'cloud_asset_discovery', label: 'Cloud Assets',      icon: Cloud },
  { id: 'vuln_scan_nuclei',      label: 'Nuclei Scan',       icon: Shield },
  { id: 'vuln_scan_nikto',     label: 'Nikto',             icon: AlertTriangle },
];

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const SEV_BADGE = {
  critical: 'bg-red-500/15 text-red-400 border-red-500/30',
  high:     'bg-orange-500/15 text-orange-400 border-orange-500/30',
  medium:   'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  low:      'bg-blue-500/15 text-blue-400 border-blue-500/30',
  info:     'bg-slate-500/15 text-slate-400 border-slate-500/30',
};
const SEV_BAR = {
  critical: 'bg-red-500',
  high:     'bg-orange-500',
  medium:   'bg-yellow-500',
  low:      'bg-blue-400',
  info:     'bg-slate-500',
};

const STATUS_COLORS = {
  running:   'text-cyber-accent border-cyber-accent/30 bg-cyber-accent/10',
  pending:   'text-slate-400 border-slate-600/30 bg-slate-700/10',
  paused:    'text-cyber-warning border-yellow-500/30 bg-yellow-500/10',
  completed: 'text-cyber-success border-green-500/30 bg-green-500/10',
  failed:    'text-red-400 border-red-500/30 bg-red-500/10',
  cancelled: 'text-slate-500 border-slate-600/30 bg-slate-700/10',
};
const STATUS_ICONS = {
  running:   Loader2,
  pending:   Clock,
  paused:    Pause,
  completed: CheckCircle,
  failed:    AlertTriangle,
  cancelled: X,
};

// ---------------------------------------------------------------------------
// Shared small components
// ---------------------------------------------------------------------------
function SeverityBadge({ sev }) {
  return (
    <span className={`inline-flex px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ${SEV_BADGE[sev] || SEV_BADGE.info}`}>
      {sev}
    </span>
  );
}

function StatusBadge({ status }) {
  const cls  = STATUS_COLORS[status] || STATUS_COLORS.pending;
  const Icon = STATUS_ICONS[status]  || Clock;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      <Icon className={`w-3 h-3 ${status === 'running' ? 'animate-spin' : ''}`} />
      {status}
    </span>
  );
}

function ProgressBar({ value, status }) {
  const color =
    status === 'failed'    ? 'bg-red-500'        :
    status === 'completed' ? 'bg-cyber-success'  :
    status === 'paused'    ? 'bg-yellow-500'     :
    'bg-cyber-accent';
  return (
    <div className="h-1.5 bg-slate-700/60 rounded-full overflow-hidden">
      <div
        className={`h-full ${color} transition-all duration-500 rounded-full`}
        style={{ width: `${Math.max(0, Math.min(100, value || 0))}%` }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Findings Explorer — tab content components
// ---------------------------------------------------------------------------
function SummaryTab({ subdomains, httpx, nuclei, screenshots }) {
  const counts = nuclei?.counts || {};
  const total  = nuclei?.total  || 0;

  function StatCard({ icon: Icon, label, value, color }) {
    return (
      <div className="card border border-cyber-border p-3 text-center">
        <Icon className={`w-5 h-5 mx-auto mb-1.5 ${color}`} />
        <div className={`text-2xl font-bold ${color}`}>{value}</div>
        <div className="text-xs text-slate-500 mt-0.5">{label}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        <StatCard icon={Globe}   label="Subdomínios"      value={subdomains?.count ?? 0} color="text-cyber-accent" />
        <StatCard icon={Server}  label="Hosts Ativos"     value={httpx?.count ?? 0}      color="text-green-400" />
        <StatCard icon={Shield}  label="Vulnerabilidades" value={total}                  color={total > 0 ? 'text-red-400' : 'text-slate-500'} />
        <StatCard icon={Camera}  label="Screenshots"      value={screenshots?.total ?? 0} color="text-purple-400" />
      </div>

      {total > 0 && (
        <div className="card border border-cyber-border p-4">
          <h4 className="text-sm font-semibold text-slate-200 mb-3">Distribuição por Severidade</h4>
          <div className="space-y-2">
            {['critical', 'high', 'medium', 'low', 'info'].map(sev => {
              const count = counts[sev] || 0;
              if (!count) return null;
              const pct = total > 0 ? (count / total) * 100 : 0;
              return (
                <div key={sev} className="flex items-center gap-3">
                  <SeverityBadge sev={sev} />
                  <div className="flex-1 bg-slate-700/50 rounded-full h-2 overflow-hidden">
                    <div className={`h-full ${SEV_BAR[sev]} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-xs font-mono text-slate-400 w-5 text-right">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {nuclei?.findings?.length > 0 && (
        <div className="card border border-cyber-border p-4">
          <h4 className="text-sm font-semibold text-slate-200 mb-3">Principais Achados</h4>
          <div className="space-y-2">
            {[...nuclei.findings]
              .sort((a, b) => (SEV_ORDER[a.severity] ?? 4) - (SEV_ORDER[b.severity] ?? 4))
              .slice(0, 5)
              .map((f, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <SeverityBadge sev={f.severity} />
                  <span className="text-slate-300 font-medium truncate">{f.name || f.template || f.raw || 'Unknown'}</span>
                  {f.host && <span className="text-slate-600 font-mono truncate ml-auto shrink-0">{f.host}</span>}
                </div>
              ))}
          </div>
        </div>
      )}

      {total === 0 && !subdomains?.count && !httpx?.count && !screenshots?.total && (
        <div className="text-center py-10 text-slate-600">
          <BarChart3 className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhum dado disponível ainda — aguarde o scan finalizar.</p>
        </div>
      )}
    </div>
  );
}

function SubdomainsTab({ data }) {
  const [search, setSearch] = useState('');
  const subs     = data?.subdomains || [];
  const filtered = search ? subs.filter(s => s.includes(search.toLowerCase())) : subs;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          className="input flex-1 text-sm"
          placeholder="Filtrar subdomínio..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <button
          className="btn-ghost flex items-center gap-1.5 text-xs px-3 py-2"
          onClick={() => navigator.clipboard.writeText(subs.join('\n')).catch(() => {})}
        >
          <Copy className="w-3.5 h-3.5" /> Copiar todos
        </button>
        <span className="text-xs text-slate-500">{filtered.length}/{subs.length}</span>
      </div>

      {subs.length === 0 ? (
        <div className="text-center py-10 text-slate-600 text-sm">Nenhum subdomínio encontrado</div>
      ) : (
        <div className="divide-y divide-cyber-border/20">
          {filtered.slice(0, 300).map((s, i) => (
            <div key={i} className="px-2 py-1.5 hover:bg-cyber-card/60 rounded flex items-center justify-between group">
              <span className="font-mono text-xs text-slate-300">{s}</span>
              <button
                onClick={() => navigator.clipboard.writeText(s).catch(() => {})}
                className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-cyber-accent transition-all"
                title="Copiar"
              >
                <Copy className="w-3 h-3" />
              </button>
            </div>
          ))}
          {filtered.length > 300 && (
            <div className="text-xs text-slate-600 text-center py-2 italic">
              +{filtered.length - 300} mais (use a busca para filtrar)
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HttpxTab({ data }) {
  const [search, setSearch] = useState('');
  const hosts    = data?.hosts || [];
  const filtered = search ? hosts.filter(h => h.toLowerCase().includes(search.toLowerCase())) : hosts;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          className="input flex-1 text-sm"
          placeholder="Filtrar..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <button
          className="btn-ghost flex items-center gap-1.5 text-xs px-3 py-2"
          onClick={() => navigator.clipboard.writeText(hosts.join('\n')).catch(() => {})}
        >
          <Copy className="w-3.5 h-3.5" /> Copiar todos
        </button>
        <span className="text-xs text-slate-500">{filtered.length}/{hosts.length}</span>
      </div>

      {hosts.length === 0 ? (
        <div className="text-center py-10 text-slate-600 text-sm">Nenhum host ativo encontrado</div>
      ) : (
        <div className="divide-y divide-cyber-border/20">
          {filtered.slice(0, 300).map((h, i) => {
            const urlMatch   = h.match(/^(https?:\/\/[^\s\[]+)/);
            const statusMatch = h.match(/\[(\d{3})\]/);
            const status     = statusMatch ? parseInt(statusMatch[1]) : null;
            const statusColor = status
              ? status < 300 ? 'text-green-400'
              : status < 400 ? 'text-yellow-400'
              : status < 500 ? 'text-orange-400'
              : 'text-red-400'
              : 'text-slate-400';

            return (
              <div key={i} className="px-2 py-1.5 hover:bg-cyber-card/60 rounded flex items-center gap-2 group">
                {status && (
                  <span className={`text-[10px] font-bold w-8 shrink-0 ${statusColor}`}>{status}</span>
                )}
                {urlMatch ? (
                  <a
                    href={urlMatch[1]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-cyber-accent hover:underline truncate"
                  >
                    {urlMatch[1]}
                  </a>
                ) : (
                  <span className="font-mono text-xs text-slate-300 truncate">{h}</span>
                )}
                {h.replace(urlMatch?.[0] || '', '').replace(/\[\d{3}\]/, '').trim() && (
                  <span className="text-slate-600 text-[10px] truncate ml-auto">
                    {h.replace(urlMatch?.[0] || '', '').replace(/\[\d{3}\]/, '').trim()}
                  </span>
                )}
              </div>
            );
          })}
          {filtered.length > 300 && (
            <div className="text-xs text-slate-600 text-center py-2 italic">+{filtered.length - 300} mais</div>
          )}
        </div>
      )}
    </div>
  );
}

function NucleiTab({ data }) {
  const [filter, setFilter] = useState('all');
  const findings = data?.findings || [];
  const counts   = data?.counts   || {};

  const visible  = filter === 'all' ? findings : findings.filter(f => f.severity === filter);
  const sorted   = [...visible].sort((a, b) => (SEV_ORDER[a.severity] ?? 4) - (SEV_ORDER[b.severity] ?? 4));

  const filters = [
    { id: 'all',      label: 'Todos',    count: data?.total },
    { id: 'critical', label: 'Critical', count: counts.critical },
    { id: 'high',     label: 'High',     count: counts.high },
    { id: 'medium',   label: 'Medium',   count: counts.medium },
    { id: 'low',      label: 'Low',      count: counts.low },
    { id: 'info',     label: 'Info',     count: counts.info },
  ].filter(f => f.id === 'all' || (f.count && f.count > 0));

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 flex-wrap">
        {filters.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
              filter === f.id
                ? f.id === 'all'
                  ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                  : `${SEV_BADGE[f.id]}`
                : 'border-cyber-border text-slate-500 hover:text-slate-300 hover:border-slate-500'
            }`}
          >
            {f.label}
            {f.count > 0 && <span className="ml-1 opacity-70">{f.count}</span>}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <div className="text-center py-10 text-slate-600">
          <Shield className="w-8 h-8 mx-auto mb-2 opacity-20" />
          <p className="text-sm">Nenhuma vulnerabilidade encontrada</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sorted.map((f, i) => (
            <div key={i} className="card border border-cyber-border p-3 space-y-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <SeverityBadge sev={f.severity} />
                <span className="text-sm font-medium text-slate-200 truncate">
                  {f.name || f.template || 'Unknown'}
                </span>
              </div>
              {f.host && (
                <div className="font-mono text-xs text-slate-400 flex items-center gap-1">
                  <Globe className="w-3 h-3 shrink-0" />
                  <span className="truncate">{f.host}</span>
                </div>
              )}
              {f.matched && f.matched !== f.host && (
                <div className="font-mono text-[11px] text-cyber-accent/70 truncate">{f.matched}</div>
              )}
              {f.template && f.name && (
                <div className="text-[10px] text-slate-600 font-mono">{f.template}</div>
              )}
              {f.raw && !f.name && (
                <div className="font-mono text-xs text-slate-400 break-all">{f.raw}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ScreenshotsTab({ data, target }) {
  const [preview, setPreview] = useState(null);
  const screenshots = data?.screenshots || [];

  return (
    <>
      {screenshots.length === 0 ? (
        <div className="text-center py-10 text-slate-600">
          <Camera className="w-8 h-8 mx-auto mb-2 opacity-20" />
          <p className="text-sm">Nenhum screenshot encontrado</p>
        </div>
      ) : (
        <div className="space-y-3">
          <span className="text-xs text-slate-500">{data.total} screenshot(s)</span>
          <div className="grid grid-cols-3 gap-2">
            {screenshots.map((filename, i) => {
              const url = api.screenshotUrl(target, filename);
              return (
                <div
                  key={i}
                  className="relative group cursor-pointer rounded-lg overflow-hidden border border-cyber-border hover:border-cyber-accent/40 transition-colors bg-cyber-bg"
                  onClick={() => setPreview(url)}
                >
                  <img
                    src={url}
                    alt={filename}
                    className="w-full h-28 object-cover object-top"
                    loading="lazy"
                    onError={e => { e.target.parentElement.style.display = 'none'; }}
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                    <Eye className="w-5 h-5 text-white drop-shadow" />
                  </div>
                  <div className="px-2 py-1 text-[10px] font-mono text-slate-500 truncate border-t border-cyber-border/50">
                    {filename}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-6"
          onClick={() => setPreview(null)}
        >
          <div className="relative max-w-5xl max-h-full" onClick={e => e.stopPropagation()}>
            <img src={preview} alt="Screenshot" className="max-w-full max-h-[88vh] rounded-lg shadow-2xl" />
            <button
              className="absolute top-2 right-2 bg-black/60 hover:bg-black text-white rounded-full p-1.5 transition-colors"
              onClick={() => setPreview(null)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Findings Explorer — main panel
// ---------------------------------------------------------------------------
const FINDER_TABS = [
  { id: 'summary',     label: 'Resumo',           Icon: BarChart3 },
  { id: 'subdomains',  label: 'Subdomínios',      Icon: Globe },
  { id: 'httpx',       label: 'HTTP Probe',        Icon: Server },
  { id: 'nuclei',      label: 'Vulnerabilidades', Icon: Shield },
  { id: 'screenshots', label: 'Screenshots',      Icon: Camera },
];

function FindingsExplorer() {
  const [targets, setTargets]         = useState([]);
  const [selected, setSelected]       = useState(null);
  const [search, setSearch]           = useState('');
  const [activeTab, setActiveTab]     = useState('summary');
  const [loading, setLoading]         = useState(false);
  const [data, setData]               = useState(null);
  const [checkedTargets, setChecked]  = useState(new Set());
  const [deletingTarget, setDeletingTarget] = useState(false);

  const fetchTargets = useCallback(async () => {
    try {
      const list = await api.getReportTargets();
      setTargets(Array.isArray(list) ? list : []);
    } catch (_) {}
  }, []);

  useEffect(() => { fetchTargets(); }, [fetchTargets]);

  function selectTarget(target) {
    if (selected === target) return;
    setSelected(target);
    setActiveTab('summary');
    setData(null);
    setLoading(true);
    Promise.all([
      api.getSubdomains(target).catch(() => ({ subdomains: [], count: 0 })),
      api.getHttpx(target).catch(() => ({ hosts: [], count: 0 })),
      api.getNuclei(target).catch(() => ({ findings: [], counts: {}, total: 0 })),
      api.getScreenshots(target, 1, 50).catch(() => ({ screenshots: [], total: 0 })),
    ]).then(([subdomains, httpx, nuclei, screenshots]) => {
      setData({ subdomains, httpx, nuclei, screenshots });
    }).finally(() => setLoading(false));
  }

  async function handleDeleteTarget(target) {
    if (!confirm(`Excluir todos os dados de scan de "${target}"?`)) return;
    setDeletingTarget(true);
    try {
      await api.deleteReportTarget(target);
      if (selected === target) { setSelected(null); setData(null); }
      setChecked(prev => { const n = new Set(prev); n.delete(target); return n; });
      await fetchTargets();
    } catch (_) {}
    finally { setDeletingTarget(false); }
  }

  async function handleDeleteChecked() {
    if (checkedTargets.size === 0) return;
    if (!confirm(`Excluir dados de ${checkedTargets.size} alvo(s) selecionado(s)?`)) return;
    setDeletingTarget(true);
    try {
      await Promise.all([...checkedTargets].map(t => api.deleteReportTarget(t).catch(() => {})));
      if (checkedTargets.has(selected)) { setSelected(null); setData(null); }
      setChecked(new Set());
      await fetchTargets();
    } finally { setDeletingTarget(false); }
  }

  function toggleCheck(target, e) {
    e.stopPropagation();
    setChecked(prev => { const n = new Set(prev); n.has(target) ? n.delete(target) : n.add(target); return n; });
  }

  const filtered = targets.filter(t => t.toLowerCase().includes(search.toLowerCase()));

  if (targets.length === 0) return null;

  function tabCount(id) {
    if (!data) return null;
    if (id === 'subdomains')  return data.subdomains?.count  || null;
    if (id === 'httpx')       return data.httpx?.count       || null;
    if (id === 'nuclei')      return data.nuclei?.total      || null;
    if (id === 'screenshots') return data.screenshots?.total || null;
    return null;
  }

  const hasCritical = data?.nuclei?.counts?.critical > 0;
  const hasHigh     = data?.nuclei?.counts?.high > 0;

  return (
    <div className="card border border-cyber-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-cyber-border bg-cyber-panel/40">
        <BarChart3 className="w-4 h-4 text-cyber-accent" />
        <h2 className="text-base font-semibold text-slate-200">Findings Explorer</h2>
        <span className="text-xs px-2 py-0.5 rounded-full bg-cyber-accent/15 text-cyber-accent border border-cyber-accent/20">
          {targets.length} {targets.length === 1 ? 'alvo' : 'alvos'}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {checkedTargets.size > 0 && (
            <button
              className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 px-2.5 py-1 rounded border border-red-500/30 hover:bg-red-500/10 transition-colors"
              onClick={handleDeleteChecked}
              disabled={deletingTarget}
            >
              {deletingTarget ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
              Excluir {checkedTargets.size}
            </button>
          )}
          <button
            className="btn-ghost p-1.5 text-slate-500 hover:text-cyber-accent"
            onClick={fetchTargets}
            title="Atualizar lista"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex" style={{ minHeight: '500px' }}>
        {/* Left: domain list */}
        <div className="w-52 shrink-0 border-r border-cyber-border flex flex-col bg-cyber-bg/20">
          <div className="p-2 border-b border-cyber-border/50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600" />
              <input
                className="input w-full text-xs py-1.5 pl-7"
                placeholder="Buscar domínio..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filtered.length === 0 && (
              <div className="text-xs text-slate-600 text-center py-6">Nenhum resultado</div>
            )}
            {filtered.map(target => (
              <div
                key={target}
                className={`group flex items-center border-b border-cyber-border/20 border-l-2 transition-colors ${
                  selected === target
                    ? 'border-l-cyber-accent bg-cyber-accent/8'
                    : checkedTargets.has(target)
                    ? 'border-l-red-500/50 bg-red-500/5'
                    : 'border-l-transparent hover:bg-cyber-card/40'
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-cyan-400 shrink-0 ml-2"
                  checked={checkedTargets.has(target)}
                  onChange={e => toggleCheck(target, e)}
                  onClick={e => e.stopPropagation()}
                />
                <button
                  className="flex-1 text-left px-2 py-2.5 min-w-0"
                  onClick={() => selectTarget(target)}
                >
                  <div className={`font-mono text-xs truncate ${selected === target ? 'text-slate-200' : 'text-slate-400 group-hover:text-slate-300'}`}>
                    {target}
                  </div>
                  {selected === target && data && (
                    <div className="flex items-center gap-1 mt-0.5">
                      {data.nuclei?.counts?.critical > 0 && <span className="w-1.5 h-1.5 rounded-full bg-red-500" />}
                      {data.nuclei?.counts?.high > 0     && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                      {data.nuclei?.counts?.medium > 0   && <span className="w-1.5 h-1.5 rounded-full bg-yellow-500" />}
                      {data.subdomains?.count > 0 && <span className="text-[9px] text-slate-600">{data.subdomains.count} subs</span>}
                    </div>
                  )}
                </button>
                <button
                  className="shrink-0 mr-1.5 opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all p-1"
                  onClick={e => { e.stopPropagation(); handleDeleteTarget(target); }}
                  disabled={deletingTarget}
                  title="Excluir dados"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: content */}
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-slate-600">
            <div className="text-center space-y-2">
              <Target className="w-10 h-10 mx-auto opacity-15" />
              <p className="text-sm">Selecione um domínio para explorar os achados</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Domain breadcrumb */}
            <div className="px-4 py-2 border-b border-cyber-border/50 bg-cyber-bg/10 flex items-center gap-2 shrink-0">
              <Target className="w-3 h-3 text-cyber-accent" />
              <span className="font-mono text-sm text-slate-200">{selected}</span>
              {data?.nuclei?.total > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${
                  hasCritical ? SEV_BADGE.critical : hasHigh ? SEV_BADGE.high : SEV_BADGE.medium
                }`}>
                  {data.nuclei.total} vuln{data.nuclei.total !== 1 ? 's' : ''}
                </span>
              )}
              <button
                className="ml-auto flex items-center gap-1 text-[11px] text-slate-600 hover:text-red-400 transition-colors px-2 py-1 rounded border border-transparent hover:border-red-500/30 hover:bg-red-500/5"
                onClick={() => handleDeleteTarget(selected)}
                disabled={deletingTarget}
                title="Excluir todos os dados deste alvo"
              >
                {deletingTarget ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                Excluir dados
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-cyber-border shrink-0 overflow-x-auto">
              {FINDER_TABS.map(tab => {
                const count   = tabCount(tab.id);
                const danger  = tab.id === 'nuclei' && (hasCritical || hasHigh);
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap flex items-center gap-1.5 border-b-2 transition-colors ${
                      activeTab === tab.id
                        ? 'border-cyber-accent text-cyber-accent'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <tab.Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    {count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        danger
                          ? 'bg-red-500/20 text-red-400'
                          : 'bg-cyber-accent/15 text-cyber-accent'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Carregando dados de {selected}...</span>
                </div>
              ) : data ? (
                <>
                  {activeTab === 'summary'     && <SummaryTab {...data} />}
                  {activeTab === 'subdomains'  && <SubdomainsTab data={data.subdomains} />}
                  {activeTab === 'httpx'       && <HttpxTab data={data.httpx} />}
                  {activeTab === 'nuclei'      && <NucleiTab data={data.nuclei} />}
                  {activeTab === 'screenshots' && <ScreenshotsTab data={data.screenshots} target={selected} />}
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Completed jobs panel (with delete)
// ---------------------------------------------------------------------------
function CompletedJobsPanel({ jobs, onViewReport, onDeleted }) {
  const [selected, setSelected] = useState(new Set());
  const [deleting, setDeleting] = useState(false);

  const allSelected = jobs.length > 0 && selected.size === jobs.length;

  function toggleOne(id) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(jobs.map(j => j.id)));
  }

  async function handleDelete(ids) {
    const label = ids.length === 0
      ? 'Limpar todos os jobs concluídos?'
      : `Excluir ${ids.length} job(s) selecionado(s)?`;
    if (!confirm(label)) return;
    setDeleting(true);
    try {
      await api.deleteCompletedJobs(ids);
      setSelected(new Set());
      await onDeleted();
    } catch (_) {}
    finally { setDeleting(false); }
  }

  return (
    <div className="card border border-cyber-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-cyber-success" />
          Concluídos Recentemente
        </h2>
        <div className="flex items-center gap-1.5">
          {selected.size > 0 && (
            <button
              className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded border border-red-500/30 hover:bg-red-500/10 transition-colors"
              onClick={() => handleDelete([...selected])}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
              Excluir {selected.size}
            </button>
          )}
          <button
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-400 px-2 py-1 rounded border border-cyber-border hover:border-red-500/30 transition-colors"
            onClick={() => handleDelete([])}
            disabled={deleting}
            title="Limpar todos"
          >
            <Trash2 className="w-3 h-3" /> Limpar tudo
          </button>
        </div>
      </div>

      {/* Select all */}
      <label className="flex items-center gap-2 text-xs text-slate-500 mb-2 cursor-pointer hover:text-slate-300 select-none">
        <input
          type="checkbox"
          className="accent-cyan-400"
          checked={allSelected}
          onChange={toggleAll}
        />
        Selecionar todos
      </label>

      <div className="space-y-1.5">
        {jobs.map(job => (
          <div
            key={job.id}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors ${
              selected.has(job.id)
                ? 'border-red-500/30 bg-red-500/5'
                : 'bg-cyber-card/60 border-cyber-border/60 hover:border-cyber-border'
            }`}
          >
            <input
              type="checkbox"
              className="accent-cyan-400 shrink-0"
              checked={selected.has(job.id)}
              onChange={() => toggleOne(job.id)}
            />
            <CheckCircle className="w-3.5 h-3.5 text-cyber-success flex-shrink-0" />
            <span className="font-mono text-sm text-slate-300 truncate flex-1">{job.target}</span>
            <span className="text-xs text-slate-500 shrink-0 hidden sm:block">
              {job.completed_at ? new Date(job.completed_at).toLocaleString() : ''}
            </span>
            <button
              className="btn-ghost text-xs py-0.5 px-2 shrink-0"
              onClick={() => onViewReport && onViewReport(job.target)}
            >
              View
            </button>
            <button
              className="shrink-0 text-slate-600 hover:text-red-400 transition-colors p-1"
              onClick={() => handleDelete([job.id])}
              disabled={deleting}
              title="Excluir"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Job card
// ---------------------------------------------------------------------------
function JobCard({ job, onViewReport }) {
  const [actioning, setActioning] = useState(false);

  async function handlePause()  { setActioning(true); try { await api.pauseJob(job.id);  } catch (_) {} finally { setActioning(false); } }
  async function handleResume() { setActioning(true); try { await api.resumeJob(job.id); } catch (_) {} finally { setActioning(false); } }
  async function handleCancel() {
    if (!confirm(`Cancel scan for ${job.target}?`)) return;
    setActioning(true);
    try { await api.cancelJob(job.id); } catch (_) {}
    finally { setActioning(false); }
  }

  return (
    <div className="card border border-cyber-border p-4 space-y-3 animate-fade-in">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Target className="w-4 h-4 text-cyber-accent flex-shrink-0" />
          <span className="font-mono text-sm text-slate-200 truncate">{job.target}</span>
        </div>
        <StatusBadge status={job.status} />
      </div>

      <ProgressBar value={job.progress} status={job.status} />

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{job.current_step || 'Waiting...'}</span>
        <span>{Math.round(job.progress || 0)}%</span>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button className="btn-ghost text-xs py-1 px-2 flex items-center gap-1" onClick={() => onViewReport(job.target)}>
          <ChevronRight className="w-3 h-3" /> View Report
        </button>
        {job.status === 'running' && (
          <button className="btn-secondary text-xs py-1 px-2 flex items-center gap-1" onClick={handlePause} disabled={actioning}>
            <Pause className="w-3 h-3" /> Pause
          </button>
        )}
        {job.status === 'paused' && (
          <button className="btn-secondary text-xs py-1 px-2 flex items-center gap-1" onClick={handleResume} disabled={actioning}>
            <RotateCcw className="w-3 h-3" /> Resume
          </button>
        )}
        {(job.status === 'running' || job.status === 'paused' || job.status === 'pending') && (
          <button className="btn-danger text-xs py-1 px-2 flex items-center gap-1 ml-auto" onClick={handleCancel} disabled={actioning}>
            <X className="w-3 h-3" /> Cancel
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main AutoRecon component
// ---------------------------------------------------------------------------
export default function AutoRecon({ user, onViewReport }) {
  const [target, setTarget]     = useState('');
  const [selectedSteps, setSelectedSteps] = useState(() =>
    ALL_STEPS.reduce((acc, s) => ({ ...acc, [s.id]: true }), {})
  );
  const [timeout, setTimeout_]  = useState('');
  const [wordlist, setWordlist]  = useState('');
  const [wordlistInfo, setWordlistInfo]   = useState(null);
  const [wordlistLoading, setWordlistLoading] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError]   = useState('');
  const [launchSuccess, setLaunchSuccess] = useState('');
  const [scopeWarning, setScopeWarning] = useState('');

  const [wordlists, setWordlists]         = useState([]);
  const [loadingWordlists, setLoadingWordlists] = useState(false);
  const [uploadingWordlist, setUploadingWordlist] = useState(false);
  const [uploadError, setUploadError]     = useState('');
  const fileInputRef = useRef(null);

  const [activeJobs, setActiveJobs]       = useState([]);
  const [completedJobs, setCompletedJobs] = useState([]);
  const [loadingJobs, setLoadingJobs]     = useState(true);

  const fetchJobs = useCallback(async () => {
    try {
      const [active, completed] = await Promise.all([
        api.getJobs(),
        api.getCompletedJobs().catch(() => []),
      ]);
      setActiveJobs(Array.isArray(active) ? active : []);
      setCompletedJobs(Array.isArray(completed) ? completed.slice(0, 5) : []);
    } catch (_) {}
    finally { setLoadingJobs(false); }
  }, []);

  useEffect(() => {
    fetchJobs();
    const iv = setInterval(fetchJobs, 5000);
    return () => clearInterval(iv);
  }, [fetchJobs]);

  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'job_update' && msg.data) {
      const updated = msg.data;
      setActiveJobs(prev => {
        const idx = prev.findIndex(j => j.id === updated.id);
        if (['completed', 'cancelled', 'failed'].includes(updated.status)) {
          if (updated.status === 'completed') setCompletedJobs(c => [updated, ...c].slice(0, 10));
          return prev.filter(j => j.id !== updated.id);
        }
        if (idx >= 0) { const n = [...prev]; n[idx] = updated; return n; }
        return [updated, ...prev];
      });
    }
  }, []);

  useWebSocket(handleWsMessage);

  const fetchWordlists = useCallback(async () => {
    setLoadingWordlists(true);
    try { setWordlists(Array.isArray(await api.getWordlists()) ? await api.getWordlists() : []); }
    catch (_) { setWordlists([]); }
    finally { setLoadingWordlists(false); }
  }, []);

  useEffect(() => { fetchWordlists(); }, [fetchWordlists]);

  async function fetchWordlistInfo(path) {
    if (!path?.trim()) { setWordlistInfo(null); return; }
    setWordlistLoading(true); setWordlistInfo(null);
    try   { setWordlistInfo(await api.getWordlistInfo(path.trim())); }
    catch (_) { setWordlistInfo({ exists: false, path, lines: 0, preview: [] }); }
    finally { setWordlistLoading(false); }
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadError(''); setUploadingWordlist(true);
    try {
      const result = await api.uploadWordlist(file);
      const fresh  = await api.getWordlists();
      setWordlists(Array.isArray(fresh) ? fresh : []);
      setWordlist(result.path);
      fetchWordlistInfo(result.path);
    } catch (err) {
      setUploadError(err.message || 'Erro ao fazer upload.');
    } finally { setUploadingWordlist(false); }
  }

  async function handleDeleteWordlist(name) {
    if (!confirm(`Remover wordlist "${name}"?`)) return;
    try {
      await api.deleteWordlist(name);
      if (wordlist.includes(name)) { setWordlist(''); setWordlistInfo(null); }
      const fresh = await api.getWordlists();
      setWordlists(Array.isArray(fresh) ? fresh : []);
    } catch (_) {}
  }

  function toggleStep(id) { setSelectedSteps(prev => ({ ...prev, [id]: !prev[id] })); }

  async function handleLaunch(e) {
    e.preventDefault();
    if (!target.trim()) return;
    const steps = ALL_STEPS.filter(s => selectedSteps[s.id]).map(s => s.id);
    if (!steps.length) { setLaunchError('Selecione pelo menos um step.'); return; }
    setLaunching(true); setLaunchError(''); setLaunchSuccess('');
    const options = {};
    if (timeout) options.timeout = parseInt(timeout, 10);
    if (wordlist.trim()) options.wordlist = wordlist.trim();
    try {
      const job = await api.createJob(target.trim(), steps, options);
      setLaunchSuccess(`Scan iniciado para ${job.target} (ID: ${job.id})`);
      setTarget(''); setWordlist(''); setTimeout_('');
      await fetchJobs();
    } catch (err) {
      setLaunchError(err.message || 'Falha ao iniciar scan.');
    } finally { setLaunching(false); }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Zap className="w-6 h-6 text-cyber-accent" />
        <h1 className="text-xl font-bold text-slate-100">Auto Recon</h1>
      </div>

      {/* Top grid: launch + active jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Launch form */}
        <div className="card border border-cyber-border p-5">
          <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
            <Target className="w-4 h-4 text-cyber-accent" />
            Launch New Scan
          </h2>

          <form onSubmit={handleLaunch} className="space-y-4">
            {/* Target */}
            <div>
              <label className="label">Target Domain</label>
              <input
                className="input w-full font-mono"
                type="text"
                value={target}
                onChange={e => {
                  setTarget(e.target.value)
                  if (e.target.value.trim()) {
                    const sc = checkScope(e.target.value.trim())
                    setScopeWarning(!sc.inScope ? sc.reason : '')
                  } else {
                    setScopeWarning('')
                  }
                }}
                placeholder="example.com"
                disabled={launching}
              />
              {scopeWarning && (
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-yellow-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Fora do escopo: {scopeWarning}</span>
                </div>
              )}
            </div>

            {/* Steps */}
            <div>
              <label className="label mb-2 block">Pipeline Steps</label>
              <div className="grid grid-cols-2 gap-2">
                {ALL_STEPS.map(step => {
                  const Icon    = step.icon;
                  const checked = selectedSteps[step.id];
                  return (
                    <label
                      key={step.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors select-none text-sm ${
                        checked
                          ? 'border-cyber-accent/40 bg-cyber-accent/5 text-slate-200'
                          : 'border-cyber-border bg-cyber-card text-slate-500 hover:border-slate-500'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="accent-cyan-400 w-3.5 h-3.5"
                        checked={checked}
                        onChange={() => toggleStep(step.id)}
                        disabled={launching}
                      />
                      <Icon className={`w-3.5 h-3.5 ${checked ? 'text-cyber-accent' : 'text-slate-600'}`} />
                      {step.label}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Timeout */}
            <div>
              <label className="label">Timeout (s)</label>
              <input
                className="input w-full"
                type="number"
                min="0"
                value={timeout}
                onChange={e => setTimeout_(e.target.value)}
                placeholder="300"
                disabled={launching}
              />
            </div>

            {/* Wordlist */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label mb-0">Wordlist</label>
                <label className={`flex items-center gap-1.5 text-xs cursor-pointer transition-colors ${
                  launching || uploadingWordlist ? 'text-slate-600 cursor-not-allowed' : 'text-slate-400 hover:text-cyber-accent'
                }`}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.lst,.csv,text/plain"
                    className="hidden"
                    onChange={handleUpload}
                    disabled={launching || uploadingWordlist}
                  />
                  {uploadingWordlist ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {uploadingWordlist ? 'Enviando...' : 'Upload wordlist'}
                </label>
              </div>

              {uploadError && (
                <div className="mb-2 text-xs text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> {uploadError}
                </div>
              )}

              {loadingWordlists ? (
                <div className="flex items-center gap-1.5 text-xs text-slate-500 py-2">
                  <Loader2 className="w-3 h-3 animate-spin" /> Carregando...
                </div>
              ) : wordlists.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-4 rounded-lg border border-dashed border-cyber-border/40 text-slate-600 text-xs gap-1">
                  <Upload className="w-5 h-5 opacity-40" />
                  <span>Nenhuma wordlist. Faça upload acima.</span>
                </div>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                  {wordlists.map(wl => {
                    const isSelected = wordlist === wl.path;
                    return (
                      <div
                        key={wl.name}
                        onClick={() => { if (launching) return; setWordlist(wl.path); fetchWordlistInfo(wl.path); }}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-colors text-xs ${
                          isSelected
                            ? 'border-cyber-accent/40 bg-cyber-accent/5 text-slate-200'
                            : 'border-cyber-border bg-cyber-card/40 text-slate-400 hover:border-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isSelected
                            ? <CheckCircle className="w-3 h-3 text-cyber-accent flex-shrink-0" />
                            : <div className="w-3 h-3 rounded-full border border-slate-600 flex-shrink-0" />}
                          <span className="font-mono truncate">{wl.name}</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <span className="text-slate-500">
                            {wl.size_bytes < 1048576 ? `${(wl.size_bytes / 1024).toFixed(0)} KB` : `${(wl.size_bytes / 1048576).toFixed(1)} MB`}
                          </span>
                          <button
                            type="button"
                            className="text-slate-600 hover:text-red-400 transition-colors p-0.5"
                            onClick={e => { e.stopPropagation(); handleDeleteWordlist(wl.name); }}
                            disabled={launching}
                            title="Remover"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {wordlistLoading && (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                  <Loader2 className="w-3 h-3 animate-spin" /> Verificando...
                </div>
              )}
              {wordlistInfo?.exists && (
                <div className="mt-2 rounded-lg border border-cyber-accent/20 bg-cyber-accent/5 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-cyber-accent font-medium flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" /> Wordlist pronta
                    </span>
                    <span className="text-slate-400 font-mono">
                      {wordlistInfo.lines.toLocaleString()} linhas
                      {wordlistInfo.size_bytes > 0 && ` · ${(wordlistInfo.size_bytes / 1048576).toFixed(1)} MB`}
                    </span>
                  </div>
                  {wordlistInfo.preview.length > 0 && (
                    <div className="bg-cyber-bg/60 rounded p-2 font-mono text-slate-400 space-y-0.5 max-h-20 overflow-y-auto">
                      {wordlistInfo.preview.map((line, i) => <div key={i} className="truncate">{line}</div>)}
                      {wordlistInfo.lines > wordlistInfo.preview.length && (
                        <div className="text-slate-600 italic">... +{(wordlistInfo.lines - wordlistInfo.preview.length).toLocaleString()} mais</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {launchError && (
              <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-sm">
                <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span className="text-red-400">{launchError}</span>
              </div>
            )}
            {launchSuccess && (
              <div className="flex items-start gap-2 bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-sm">
                <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                <span className="text-green-400">{launchSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full flex items-center justify-center gap-2"
              disabled={launching || !target.trim()}
            >
              {launching ? <><Loader2 className="w-4 h-4 animate-spin" /> Iniciando...</> : <><Play className="w-4 h-4" /> Launch Scan</>}
            </button>
          </form>
        </div>

        {/* Active jobs */}
        <div className="space-y-4">
          <div className="card border border-cyber-border p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2">
                <Radar className="w-4 h-4 text-cyber-accent" />
                Active Jobs
                {activeJobs.length > 0 && (
                  <span className="badge bg-cyber-accent/20 text-cyber-accent border-cyber-accent/30 text-xs">{activeJobs.length}</span>
                )}
              </h2>
            </div>

            {loadingJobs ? (
              <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Carregando...</span>
              </div>
            ) : activeJobs.length === 0 ? (
              <div className="text-center py-8 text-slate-600">
                <Target className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">Nenhum scan ativo</p>
                <p className="text-xs mt-1">Lance um scan usando o formulário</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeJobs.map(job => (
                  <JobCard key={job.id} job={job} onViewReport={onViewReport || (() => {})} />
                ))}
              </div>
            )}
          </div>

          {completedJobs.length > 0 && (
            <CompletedJobsPanel
              jobs={completedJobs}
              onViewReport={onViewReport}
              onDeleted={fetchJobs}
            />
          )}
        </div>
      </div>

      {/* Findings Explorer — full width below */}
      <FindingsExplorer />
    </div>
  );
}
