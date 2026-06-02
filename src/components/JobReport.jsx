import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft, Download, RefreshCw, AlertTriangle, Loader2,
  Globe, Server, Shield, Camera, Terminal, LayoutDashboard,
  Copy, CheckCircle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Filter, SortAsc, SortDesc, Search, ExternalLink, GitCompare,
  Plus, Minus, Sparkles, Cloud, FileInput, Cpu, Share2,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { uid } from '../lib/utils.js';

const TABS = [
  { id: 'overview',     label: 'Overview',        icon: LayoutDashboard },
  { id: 'subdomains',   label: 'Subdomains',       icon: Globe },
  { id: 'livehosts',    label: 'Live Hosts',       icon: Server },
  { id: 'vulns',        label: 'Vulnerabilities',  icon: Shield },
  { id: 'ports',        label: 'Ports',            icon: Cpu },
  { id: 'screenshots',  label: 'Screenshots',      icon: Camera },
  { id: 'commands',     label: 'Commands',         icon: Terminal },
  { id: 'cloud',        label: 'Cloud Assets',     icon: Cloud },
  { id: 'diff',         label: 'Diff',             icon: GitCompare },
];

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

function SeverityBadge({ severity }) {
  const cls = {
    critical: 'severity-critical',
    high:     'severity-high',
    medium:   'severity-medium',
    low:      'severity-low',
    info:     'severity-info',
  }[severity?.toLowerCase()] || 'severity-info';
  return <span className={`badge ${cls} capitalize`}>{severity}</span>;
}

function CopyButton({ text, label = '' }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <button className="btn-ghost text-xs py-1 px-2 flex items-center gap-1" onClick={copy}>
      {copied ? <CheckCircle className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
      {label || (copied ? 'Copied' : 'Copy')}
    </button>
  );
}

function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-1">
      <button className="btn-ghost p-1" onClick={() => onPage(1)} disabled={page === 1}>
        <ChevronsLeft className="w-4 h-4" />
      </button>
      <button className="btn-ghost p-1" onClick={() => onPage(page - 1)} disabled={page === 1}>
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="text-xs text-slate-400 px-2">
        Page {page} / {pages}
      </span>
      <button className="btn-ghost p-1" onClick={() => onPage(page + 1)} disabled={page === pages}>
        <ChevronRight className="w-4 h-4" />
      </button>
      <button className="btn-ghost p-1" onClick={() => onPage(pages)} disabled={page === pages}>
        <ChevronsRight className="w-4 h-4" />
      </button>
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({ target, job, nucleiData, subData, httpxData, onExport, exporting }) {
  const counts = nucleiData?.counts || {};
  return (
    <div className="space-y-5">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card border border-cyber-border p-4 text-center">
          <p className="text-2xl font-bold text-cyber-accent">{subData?.count ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">Subdomains</p>
        </div>
        <div className="card border border-cyber-border p-4 text-center">
          <p className="text-2xl font-bold text-cyber-accent">{httpxData?.count ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">Live Hosts</p>
        </div>
        <div className="card border border-cyber-border p-4 text-center">
          <p className="text-2xl font-bold text-red-400">{(counts.critical ?? 0) + (counts.high ?? 0)}</p>
          <p className="text-xs text-slate-500 mt-1">Critical / High</p>
        </div>
        <div className="card border border-cyber-border p-4 text-center">
          <p className="text-2xl font-bold text-yellow-400">{(counts.medium ?? 0) + (counts.low ?? 0)}</p>
          <p className="text-xs text-slate-500 mt-1">Medium / Low</p>
        </div>
      </div>

      {/* Severity breakdown */}
      {nucleiData && (
        <div className="card border border-cyber-border p-4">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Vulnerability Severity Breakdown</h3>
          <div className="flex flex-wrap gap-3">
            {['critical', 'high', 'medium', 'low', 'info'].map((sev) => (
              <div key={sev} className="flex items-center gap-2">
                <SeverityBadge severity={sev} />
                <span className="text-sm font-mono text-slate-300">{counts[sev] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Job info */}
      {job && (
        <div className="card border border-cyber-border p-4">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Job Status</h3>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Status</span>
              <span className="text-slate-300 capitalize">{job.status}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Progress</span>
              <span className="text-slate-300">{Math.round(job.progress || 0)}%</span>
            </div>
            {job.current_step && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Current Step</span>
                <span className="text-slate-300">{job.current_step}</span>
              </div>
            )}
            {job.created_at && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Started</span>
                <span className="text-slate-300">{new Date(job.created_at).toLocaleString()}</span>
              </div>
            )}
          </div>
          <div className="mt-3 h-2 bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyber-accent transition-all duration-500 rounded-full"
              style={{ width: `${job.progress || 0}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <button
          className="btn-primary flex items-center gap-2"
          onClick={onExport}
          disabled={exporting}
        >
          {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Export JSON
        </button>
      </div>
    </div>
  );
}

// ── Subdomains Tab ────────────────────────────────────────────────────────────
function SubdomainsTab({ target }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    api.getSubdomains(target)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  // Backend returns { subdomains: [...], count: N }
  const allSubs = data?.subdomains || data?.lines || [];

  const filtered = useMemo(() => {
    if (!allSubs.length) return [];
    if (!search.trim()) return allSubs;
    const q = search.toLowerCase();
    return allSubs.filter((l) => l.toLowerCase().includes(q));
  }, [allSubs, search]);

  function downloadTxt() {
    const blob = new Blob([filtered.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${target}-subdomains.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!allSubs.length) return <EmptyState message="No subdomains found." />;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-full"
            placeholder="Filter subdomains..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <CopyButton text={filtered.join('\n')} label="Copy All" />
        <button className="btn-secondary flex items-center gap-1 text-sm" onClick={downloadTxt}>
          <Download className="w-3.5 h-3.5" />
          .txt
        </button>
      </div>
      <p className="text-xs text-slate-500">{filtered.length} subdomains</p>
      <div className="code-block max-h-[60vh] overflow-y-auto text-xs space-y-0.5">
        {filtered.map((line, i) => (
          <div key={i} className="py-0.5 hover:text-cyber-accent transition-colors font-mono">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Live Hosts Tab ────────────────────────────────────────────────────────────
function LiveHostsTab({ target }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    api.getHttpx(target)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  // Backend returns { hosts: [...], count: N }
  // httpx output format: "https://host.com [200] [Title Here] [tech1,tech2]"
  const allHosts = data?.hosts || data?.lines || [];

  const rows = useMemo(() => {
    if (!allHosts.length) return [];
    return allHosts
      .filter((l) => l)
      .map((line) => {
        if (typeof line === 'object') return line;
        // Try JSON first (httpx -json mode)
        try { return JSON.parse(line); } catch (_) {}
        // Parse httpx text format: URL [status] [title] [tech1,tech2]
        const ansi = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
        const clean = line.replace(ansi, '').trim();
        const urlMatch = clean.match(/^(https?:\/\/[^\s[]+)/);
        const url = urlMatch ? urlMatch[1] : clean;
        const brackets = [...clean.matchAll(/\[([^\]]*)\]/g)].map(m => m[1]);
        const statusCode = brackets.find(b => /^\d{3}$/.test(b.trim()));
        const techBracket = brackets.find(b => b.includes(',') || brackets.indexOf(b) >= 2);
        const titleBracket = brackets.find(b => b !== statusCode && b !== techBracket && b.length > 0);
        return {
          url,
          status_code: statusCode ? parseInt(statusCode) : null,
          title: titleBracket || null,
          tech: techBracket ? techBracket.split(',').map(t => t.trim()).filter(Boolean) : [],
          raw: clean,
        };
      })
      .filter((r) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return JSON.stringify(r).toLowerCase().includes(q);
      });
  }, [allHosts, search]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!allHosts.length) return <EmptyState message="No live hosts found." />;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-full"
            placeholder="Filter hosts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap">{rows.length} hosts</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-cyber-border text-left text-xs text-slate-500">
              <th className="pb-2 pr-4 font-medium">URL</th>
              <th className="pb-2 pr-4 font-medium">Status</th>
              <th className="pb-2 pr-4 font-medium">Title</th>
              <th className="pb-2 font-medium">Tech</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cyber-border/40">
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-cyber-card/50 transition-colors">
                <td className="py-2 pr-4 font-mono text-xs text-cyber-accent max-w-xs truncate">
                  <a href={row.url} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1">
                    {row.url}
                    <ExternalLink className="w-3 h-3 opacity-50" />
                  </a>
                </td>
                <td className="py-2 pr-4">
                  {row.status_code != null ? (
                    <span className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                      row.status_code < 300 ? 'bg-green-500/20 text-green-400' :
                      row.status_code < 400 ? 'bg-yellow-500/20 text-yellow-400' :
                      'bg-red-500/20 text-red-400'
                    }`}>
                      {row.status_code}
                    </span>
                  ) : <span className="text-slate-600">—</span>}
                </td>
                <td className="py-2 pr-4 text-slate-300 text-xs max-w-xs truncate">
                  {row.title || row.webserver || '—'}
                </td>
                <td className="py-2 text-xs text-slate-500">
                  {row.tech
                    ? (Array.isArray(row.tech) ? row.tech : [row.tech]).map((t, ti) => (
                        <span key={ti} className="chip mr-1">{t}</span>
                      ))
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Vulnerabilities Tab ───────────────────────────────────────────────────────
function VulnsTab({ target }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sevFilter, setSevFilter] = useState('all');
  const [sortField, setSortField] = useState('severity');
  const [sortDir, setSortDir] = useState('asc');
  const [storedFindings, setStoredFindings] = useLocalStorage('pa::findings', []);
  const [activeProject] = useLocalStorage('pa::active_project', 'all');
  const [importResult, setImportResult] = useState(null);

  useEffect(() => {
    setLoading(true);
    api.getNuclei(target)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  function toggleSort(field) {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
  }

  function importToFindings() {
    if (!data?.findings?.length) return;
    const now = new Date().toISOString();
    const existingKeys = new Set(storedFindings.map(f => `${f.title}__${f.url}`));
    let added = 0, dupes = 0;
    const newFindings = [];
    for (const nf of data.findings) {
      const key = `${nf.title || nf.name}__${nf.url || nf.host || ''}`;
      if (existingKeys.has(key)) { dupes++; continue; }
      existingKeys.add(key);
      added++;
      newFindings.push({
        id: uid('find'),
        title: nf.title || nf.name || 'Unnamed',
        severity: (nf.severity || 'info').toLowerCase(),
        status: 'open',
        scope: 'web',
        vuln_type: nf.template || 'Custom',
        url: nf.url || nf.host || '',
        description: nf.description || nf.info?.description || '',
        steps_to_reproduce: [
          `Template: ${nf.template || '—'}`,
          `Host: ${nf.host || '—'}`,
          `URL: ${nf.url || '—'}`,
          nf.matcher_name ? `Matcher: ${nf.matcher_name}` : '',
        ].filter(Boolean).join('\n'),
        impact: '',
        recommendation: '',
        cwe: nf.info?.classification?.cwe_id ? [nf.info.classification.cwe_id] : [],
        cve: nf.info?.classification?.cve_id ? [nf.info.classification.cve_id] : [],
        cvss: nf.info?.classification?.cvss_score ?? null,
        poc: [],
        notes: `Importado do scan Auto Recon — alvo: ${target}`,
        tags: [nf.template || ''].filter(Boolean),
        createdAt: now,
        updatedAt: now,
        project_id: activeProject !== 'all' ? activeProject : null,
      });
    }
    if (added > 0) setStoredFindings(prev => [...newFindings, ...prev]);
    setImportResult({ added, dupes });
    setTimeout(() => setImportResult(null), 4000);
  }

  const findings = useMemo(() => {
    if (!data?.findings) return [];
    let list = [...data.findings];
    if (sevFilter !== 'all') list = list.filter((f) => f.severity?.toLowerCase() === sevFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((f) =>
        (f.title || '').toLowerCase().includes(q) ||
        (f.url  || '').toLowerCase().includes(q) ||
        (f.template || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      let va, vb;
      if (sortField === 'severity') {
        va = SEVERITY_ORDER[a.severity?.toLowerCase()] ?? 99;
        vb = SEVERITY_ORDER[b.severity?.toLowerCase()] ?? 99;
      } else {
        va = (a[sortField] || '').toString().toLowerCase();
        vb = (b[sortField] || '').toString().toLowerCase();
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ?  1 : -1;
      return 0;
    });
    return list;
  }, [data, sevFilter, search, sortField, sortDir]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!data?.findings?.length) return <EmptyState message="No vulnerabilities found." />;

  const SortIcon = sortDir === 'asc' ? SortAsc : SortDesc;

  return (
    <div className="space-y-3">
      {importResult && (
        <div className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
          importResult.added > 0
            ? 'bg-green-500/10 border-green-500/30 text-green-400'
            : 'bg-slate-500/10 border-slate-500/30 text-slate-400'
        }`}>
          <CheckCircle className="w-3.5 h-3.5 shrink-0" />
          {importResult.added > 0
            ? `${importResult.added} finding${importResult.added !== 1 ? 's' : ''} importado${importResult.added !== 1 ? 's' : ''} com sucesso`
            : 'Nenhum novo finding'
          }
          {importResult.dupes > 0 && <span className="text-slate-500">· {importResult.dupes} duplicata{importResult.dupes !== 1 ? 's' : ''} ignorada{importResult.dupes !== 1 ? 's' : ''}</span>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-full"
            placeholder="Search findings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input text-sm"
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value)}
        >
          <option value="all">All Severities</option>
          {['critical','high','medium','low','info'].map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
        <span className="text-xs text-slate-500">{findings.length} findings</span>
        <button
          onClick={importToFindings}
          disabled={!data?.findings?.length}
          className="btn-secondary text-xs flex items-center gap-1.5 disabled:opacity-40"
          title="Importar todos os findings do scan para o tracker de Findings"
        >
          <FileInput className="w-3.5 h-3.5" />
          Import to Findings
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-cyber-border text-left text-xs text-slate-500">
              {[
                { field: 'severity', label: 'Severity' },
                { field: 'title',    label: 'Title' },
                { field: 'url',      label: 'URL' },
                { field: 'template', label: 'Template' },
              ].map(({ field, label }) => (
                <th
                  key={field}
                  className="pb-2 pr-4 font-medium cursor-pointer hover:text-slate-300 transition-colors select-none"
                  onClick={() => toggleSort(field)}
                >
                  <span className="flex items-center gap-1">
                    {label}
                    {sortField === field && <SortIcon className="w-3 h-3" />}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-cyber-border/40">
            {findings.map((f, i) => (
              <tr key={i} className="hover:bg-cyber-card/50 transition-colors">
                <td className="py-2 pr-4"><SeverityBadge severity={f.severity} /></td>
                <td className="py-2 pr-4 text-slate-200 max-w-xs">{f.title}</td>
                <td className="py-2 pr-4 font-mono text-xs text-cyber-accent max-w-xs truncate">
                  <a href={f.url} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1">
                    {f.url}
                    <ExternalLink className="w-3 h-3 opacity-50 flex-shrink-0" />
                  </a>
                </td>
                <td className="py-2 text-xs text-slate-500 font-mono">{f.template}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Screenshots Tab ───────────────────────────────────────────────────────────
function ScreenshotsTab({ target }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const PAGE_SIZE = 20;

  const load = useCallback((p) => {
    setLoading(true);
    api.getScreenshots(target, p, PAGE_SIZE)
      .then((d) => { setData(d); setPage(p); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  useEffect(() => { load(1); }, [load]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!data?.screenshots?.length) return <EmptyState message="No screenshots found." />;

  const pagination = <Pagination page={data.page} pages={data.pages} onPage={load} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{data.total} screenshots</span>
        {pagination}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {data.screenshots.map((filename) => (
          <div
            key={filename}
            className="card border border-cyber-border overflow-hidden group cursor-pointer hover:border-cyber-accent/40 transition-colors"
            onClick={() => window.open(api.screenshotUrl(target, filename), '_blank')}
          >
            <div className="aspect-video bg-slate-800 overflow-hidden">
              <img
                src={api.screenshotUrl(target, filename)}
                alt={filename}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                loading="lazy"
              />
            </div>
            <div className="px-2 py-1.5">
              <p className="text-xs text-slate-500 font-mono truncate">{filename}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-center">{pagination}</div>
    </div>
  );
}

// ── Commands Tab ──────────────────────────────────────────────────────────────
function CommandsTab({ job }) {
  const commands = useMemo(() => {
    if (!job) return [];
    const cmds = job.results?.commands || job.config?.commands || [];
    return cmds;
  }, [job]);

  if (!commands.length) return <EmptyState message="No command log available." />;

  return (
    <div className="code-block max-h-[65vh] overflow-y-auto space-y-2">
      {commands.map((cmd, i) => (
        <div key={i} className="font-mono text-xs">
          <span className="text-cyber-accent">$</span>{' '}
          <span className="text-slate-300">{typeof cmd === 'string' ? cmd : JSON.stringify(cmd)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Diff Tab ──────────────────────────────────────────────────────────────────
const SEV_CLS = {
  critical: 'text-red-400',
  high:     'text-orange-400',
  medium:   'text-yellow-400',
  low:      'text-blue-400',
  info:     'text-slate-400',
};

function DiffSection({ title, added, removed, unchanged }) {
  const total = added.length + removed.length + unchanged;
  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-300">{title}</h3>
        <div className="flex items-center gap-3 text-xs">
          {added.length > 0 && <span className="text-green-400">+{added.length} new</span>}
          {removed.length > 0 && <span className="text-red-400">-{removed.length} removed</span>}
          <span className="text-slate-500">{unchanged} unchanged</span>
        </div>
      </div>
      {added.length === 0 && removed.length === 0 && (
        <p className="text-xs text-slate-500 italic">No changes</p>
      )}
      {added.length > 0 && (
        <div className="space-y-1">
          {added.map((item, i) => {
            const label = typeof item === 'string' ? item : `${item.name || item.template} — ${item.host}`;
            const sev = typeof item === 'object' ? item.severity : null;
            return (
              <div key={i} className="flex items-center gap-2 text-xs">
                <Plus className="w-3 h-3 text-green-400 shrink-0" />
                <span className={sev ? SEV_CLS[sev] || '' : 'text-green-300'}>{label}</span>
                {sev && <span className={`ml-auto font-bold uppercase text-[10px] ${SEV_CLS[sev] || ''}`}>{sev}</span>}
              </div>
            );
          })}
        </div>
      )}
      {removed.length > 0 && (
        <div className="space-y-1 opacity-70">
          {removed.map((item, i) => {
            const label = typeof item === 'string' ? item : `${item.name || item.template} — ${item.host}`;
            const sev = typeof item === 'object' ? item.severity : null;
            return (
              <div key={i} className="flex items-center gap-2 text-xs line-through">
                <Minus className="w-3 h-3 text-red-400 shrink-0 no-underline" style={{ textDecoration: 'none' }} />
                <span className="text-red-300 no-underline" style={{ textDecoration: 'none' }}>{label}</span>
                {sev && <span className={`ml-auto font-bold uppercase text-[10px] ${SEV_CLS[sev] || ''}`}>{sev}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DiffTab({ target }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    setLoading(true);
    api.getReconDiff(target)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  async function runAiAnalysis() {
    if (!data) return;
    setAiLoading(true);
    setAiError('');
    setAiAnalysis('');
    try {
      const res = await api.aiAnalyzeDiff(target, data);
      setAiAnalysis(res.analysis || '');
    } catch (err) {
      setAiError(err.message || 'Erro ao chamar AI');
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!data?.has_diff) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
        <GitCompare className="w-10 h-10 opacity-30" />
        <p className="text-sm">{data?.reason || 'No diff available yet.'}</p>
        <p className="text-xs text-slate-600">Complete at least two scans on this target to see changes.</p>
      </div>
    );
  }

  const fmt = (ts) => ts ? new Date(ts).toLocaleString() : '—';

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs text-slate-500">
        <span>Previous scan: <span className="text-slate-300">{fmt(data.prev_ts)}</span></span>
        <span className="text-slate-700">→</span>
        <span>Current scan: <span className="text-slate-300">{fmt(data.current_ts)}</span></span>
        <button
          onClick={runAiAnalysis}
          disabled={aiLoading}
          className="ml-auto btn-secondary text-xs flex items-center gap-1.5 disabled:opacity-60"
        >
          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          AI Analysis
        </button>
      </div>

      {aiError && <p className="text-xs text-red-400">{aiError}</p>}
      {aiAnalysis && (
        <div className="card p-4 border-cyber-accent/20 bg-cyber-accent/5">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-cyber-accent" />
            <span className="text-xs font-semibold text-cyber-accent">AI Analysis</span>
          </div>
          <div className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">{aiAnalysis}</div>
        </div>
      )}

      <DiffSection
        title="Subdomains"
        added={data.subdomains?.new || []}
        removed={data.subdomains?.removed || []}
        unchanged={data.subdomains?.unchanged || 0}
      />
      <DiffSection
        title="Live Hosts"
        added={data.hosts?.new || []}
        removed={data.hosts?.removed || []}
        unchanged={data.hosts?.unchanged || 0}
      />
      <DiffSection
        title="Vulnerabilities"
        added={data.vulnerabilities?.new || []}
        removed={data.vulnerabilities?.removed || []}
        unchanged={data.vulnerabilities?.unchanged || 0}
      />
    </div>
  );
}

// ── Cloud Assets Tab ──────────────────────────────────────────────────────────
const PROVIDER_COLORS = {
  AWS:          'bg-orange-500/15 text-orange-400 border-orange-500/30',
  Azure:        'bg-blue-500/15 text-blue-400 border-blue-500/30',
  GCP:          'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  Cloudflare:   'bg-orange-400/15 text-orange-300 border-orange-400/30',
  Netlify:      'bg-teal-500/15 text-teal-400 border-teal-500/30',
  Vercel:       'bg-slate-400/15 text-slate-300 border-slate-400/30',
  Heroku:       'bg-purple-500/15 text-purple-400 border-purple-500/30',
  DigitalOcean: 'bg-blue-400/15 text-blue-300 border-blue-400/30',
  Render:       'bg-green-500/15 text-green-400 border-green-500/30',
  Railway:      'bg-pink-500/15 text-pink-400 border-pink-500/30',
  'Fly.io':     'bg-violet-500/15 text-violet-400 border-violet-500/30',
};

function CloudAssetsTab({ target }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getCloudAssets(target)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [target]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  const assets = data?.assets || [];
  if (!assets.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
        <Cloud className="w-10 h-10 opacity-30" />
        <p className="text-sm">No cloud assets detected yet.</p>
        <p className="text-xs text-slate-600">Run a scan with Cloud Asset Discovery enabled to populate this tab.</p>
      </div>
    );
  }

  // Group by provider
  const byProvider = assets.reduce((acc, a) => {
    (acc[a.provider] = acc[a.provider] || []).push(a);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <Cloud className="w-4 h-4" />
        <span>{assets.length} cloud asset{assets.length !== 1 ? 's' : ''} found across {Object.keys(byProvider).length} provider{Object.keys(byProvider).length !== 1 ? 's' : ''}</span>
      </div>

      {Object.entries(byProvider).map(([provider, items]) => {
        const colorCls = PROVIDER_COLORS[provider] || 'bg-slate-500/15 text-slate-400 border-slate-500/30';
        return (
          <div key={provider} className="card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className={`inline-flex px-2 py-0.5 rounded text-xs font-bold border ${colorCls}`}>{provider}</span>
              <span className="text-xs text-slate-500">{items.length} asset{items.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="divide-y divide-cyber-border/20">
              {items.map((a, i) => (
                <div key={i} className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-mono text-slate-200 break-all">{a.hostname}</span>
                    {a.via_cname && a.source_host && (
                      <span className="ml-2 text-xs text-slate-600">(via CNAME of {a.source_host})</span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 shrink-0">{a.service}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Ports Tab ─────────────────────────────────────────────────────────────────
const PORT_STATE_COLORS = {
  open:     'text-green-400',
  filtered: 'text-yellow-400',
  closed:   'text-slate-500',
}

function PortsTab({ target }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')

  useEffect(() => {
    api.getNmapPorts(target)
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [target])

  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} />

  const hosts = data?.hosts || []
  if (!hosts.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
        <Cpu className="w-10 h-10 opacity-30" />
        <p className="text-sm">No port data available.</p>
        <p className="text-xs text-slate-600">Run an nmap scan with XML output (-oA) to populate this tab.</p>
      </div>
    )
  }

  const q = filter.trim().toLowerCase()

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            className="input pl-8 text-sm w-48"
            placeholder="Filtrar porta/serviço…"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />
        </div>
        <span className="text-xs text-slate-500">
          {hosts.length} host{hosts.length !== 1 ? 's' : ''} · {data?.total_ports ?? 0} portas
        </span>
      </div>

      {hosts.map((host, idx) => {
        const ports = (host.ports || []).filter(p =>
          !q || String(p.port).includes(q) || (p.service || '').toLowerCase().includes(q) ||
          (p.product || '').toLowerCase().includes(q)
        )
        return (
          <div key={idx} className="card p-4 space-y-3">
            <div className="flex items-center gap-3">
              <Cpu className="w-4 h-4 text-cyber-accent" />
              <span className="font-mono text-sm font-semibold text-slate-200">{host.ip}</span>
              {host.hostname && <span className="text-xs text-slate-500">({host.hostname})</span>}
              <span className="text-xs text-slate-500 ml-auto">{ports.length} porta{ports.length !== 1 ? 's' : ''}</span>
            </div>
            {ports.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-cyber-border">
                      <th className="pb-1.5 pr-4 font-medium">Porta</th>
                      <th className="pb-1.5 pr-4 font-medium">Protocolo</th>
                      <th className="pb-1.5 pr-4 font-medium">Estado</th>
                      <th className="pb-1.5 pr-4 font-medium">Serviço</th>
                      <th className="pb-1.5 pr-4 font-medium">Produto / Versão</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyber-border/20">
                    {ports.map((p, pi) => (
                      <tr key={pi} className="hover:bg-cyber-card/30 transition-colors">
                        <td className="py-1.5 pr-4 font-mono text-cyber-accent font-semibold">{p.port}</td>
                        <td className="py-1.5 pr-4 text-slate-500">{p.protocol}</td>
                        <td className={`py-1.5 pr-4 font-medium ${PORT_STATE_COLORS[p.state] || 'text-slate-400'}`}>{p.state}</td>
                        <td className="py-1.5 pr-4 text-slate-300">{p.service || '—'}</td>
                        <td className="py-1.5 pr-4 text-slate-400">
                          {[p.product, p.version].filter(Boolean).join(' ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-600">Nenhuma porta corresponde ao filtro.</p>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Shared helpers ────────────────────────────────────────────────────────────
function LoadingState() {
  return (
    <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
      <Loader2 className="w-5 h-5 animate-spin" />
      <span>Carregando...</span>
    </div>
  );
}
function ErrorState({ message }) {
  return (
    <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-4">
      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
      <div>
        <p className="text-red-400 font-medium">Error</p>
        <p className="text-red-400/70 text-sm mt-1">{message}</p>
      </div>
    </div>
  );
}
function EmptyState({ message }) {
  return (
    <div className="text-center py-16 text-slate-600">
      <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

// ── Main JobReport ────────────────────────────────────────────────────────────
function importToOsintGraph(target, subData, httpxData, nucleiData) {
  const uid = () => `n_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
  const nodes = [];
  const edges = [];

  // Root domain node
  const rootId = uid();
  nodes.push({ id: rootId, type: 'domain', label: target, notes: 'Auto Recon root target', x: 500, y: 300, pinned: true, createdAt: new Date().toISOString() });

  // Subdomains
  const subs = subData?.subdomains || subData?.lines || [];
  subs.slice(0, 80).forEach((sub, i) => {
    if (sub === target) return;
    const angle = (i / Math.max(subs.length, 1)) * 2 * Math.PI;
    const r = 250 + Math.random() * 80;
    const nid = uid();
    nodes.push({ id: nid, type: 'subdomain', label: sub, notes: '', x: 500 + Math.cos(angle) * r, y: 300 + Math.sin(angle) * r, pinned: false, createdAt: new Date().toISOString() });
    edges.push({ id: uid(), source: rootId, target: nid, label: 'subdomain-of' });
  });

  // Live hosts → IP extraction
  const ansiRe = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
  const hosts = httpxData?.hosts || httpxData?.lines || [];
  const seenIps = new Set();
  hosts.forEach(line => {
    if (typeof line !== 'string') return;
    const clean = line.replace(ansiRe, '').trim();
    const urlM = clean.match(/^(https?:\/\/[^\s[]+)/);
    if (!urlM) return;
    const url = urlM[1];
    // Find or create URL node
    const angle = Math.random() * 2 * Math.PI;
    const nid = uid();
    nodes.push({ id: nid, type: 'url', label: url, notes: clean.replace(urlM[0], '').trim(), x: 500 + Math.cos(angle) * 400, y: 300 + Math.sin(angle) * 400, pinned: false, createdAt: new Date().toISOString() });
    // Try linking to matching subdomain
    const hostname = url.replace(/https?:\/\//, '').split('/')[0].split(':')[0];
    const matchNode = nodes.find(n => n.label === hostname && n.type === 'subdomain');
    edges.push({ id: uid(), source: matchNode?.id || rootId, target: nid, label: 'hosted-on' });
  });

  // Vulnerabilities
  const findings = nucleiData?.findings || [];
  findings.slice(0, 30).forEach(f => {
    const angle = Math.random() * 2 * Math.PI;
    const nid = uid();
    nodes.push({ id: nid, type: 'vulnerability', label: f.name || f.template || 'Unknown', notes: `Severity: ${f.severity} | Host: ${f.host || '—'}`, x: 500 + Math.cos(angle) * 550, y: 300 + Math.sin(angle) * 550, pinned: false, createdAt: new Date().toISOString() });
    const host = f.host || '';
    const matchNode = nodes.find(n => n.type !== 'vulnerability' && host.includes(n.label));
    edges.push({ id: uid(), source: matchNode?.id || rootId, target: nid, label: 'vulnerable' });
  });

  const investigation = {
    id: uid(),
    name: `Recon: ${target}`,
    graph: { nodes, edges },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Write to localStorage
  const existing = JSON.parse(localStorage.getItem('pa::osint-investigations') || '[]');
  const updated = [investigation, ...existing.filter(i => i.name !== investigation.name)];
  localStorage.setItem('pa::osint-investigations', JSON.stringify(updated));
  localStorage.setItem('pa::osint-active', JSON.stringify(investigation.id));

  return investigation;
}

export default function JobReport({ target, onBack, onNavigate }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [job, setJob] = useState(null);
  const [nucleiData, setNucleiData] = useState(null);
  const [subData, setSubData] = useState(null);
  const [httpxData, setHttpxData] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importedToOsint, setImportedToOsint] = useState(false);

  useEffect(() => {
    // Load overview data
    Promise.all([
      api.getJobs().then((jobs) => jobs.find((j) => j.target === target) || null).catch(() => null),
      api.getNuclei(target).catch(() => null),
      api.getSubdomains(target).catch(() => null),
      api.getHttpx(target).catch(() => null),
    ]).then(([j, n, s, h]) => {
      setJob(j);
      setNucleiData(n);
      setSubData(s);
      setHttpxData(h);
    });
  }, [target]);

  async function handleExport() {
    setExporting(true);
    try {
      const res = await api.exportReport(target);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${target}-report.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Export failed: ${err.message}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button className="btn-ghost flex items-center gap-1 text-sm" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div className="h-4 w-px bg-cyber-border" />
          <h1 className="text-lg font-bold text-slate-100 font-mono">{target}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="flex items-center gap-2 text-sm px-3 py-1.5 border border-cyber-border rounded-lg text-slate-300 hover:border-cyber-accent/50 transition-colors"
            onClick={() => {
              importToOsintGraph(target, subData, httpxData, nucleiData);
              setImportedToOsint(true);
              setTimeout(() => setImportedToOsint(false), 3000);
              if (onNavigate) setTimeout(() => onNavigate('osintgraph'), 300);
            }}
            title="Importar assets para o OSINT Graph"
          >
            {importedToOsint
              ? <><CheckCircle className="w-4 h-4 text-green-400" /> Importado!</>
              : <><Share2 className="w-4 h-4" /> OSINT Graph</>
            }
          </button>
          <button
            className="btn-primary flex items-center gap-2 text-sm"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Export JSON
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-cyber-border overflow-x-auto pb-0">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
                active
                  ? 'border-cyber-accent text-cyber-accent'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'overview' && (
          <OverviewTab
            target={target}
            job={job}
            nucleiData={nucleiData}
            subData={subData}
            httpxData={httpxData}
            onExport={handleExport}
            exporting={exporting}
          />
        )}
        {activeTab === 'subdomains' && <SubdomainsTab target={target} />}
        {activeTab === 'livehosts' && <LiveHostsTab target={target} />}
        {activeTab === 'vulns' && <VulnsTab target={target} />}
        {activeTab === 'screenshots' && <ScreenshotsTab target={target} />}
        {activeTab === 'commands' && <CommandsTab job={job} />}
        {activeTab === 'ports' && <PortsTab target={target} />}
        {activeTab === 'cloud' && <CloudAssetsTab target={target} />}
        {activeTab === 'diff' && <DiffTab target={target} />}
      </div>
    </div>
  );
}
