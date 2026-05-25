import { useState, useEffect, useCallback } from 'react';
import {
  Play, Pause, RotateCcw, X, Target, ChevronRight,
  AlertTriangle, CheckCircle, Clock, Loader2, Zap,
  Search, Globe, Camera, Radar, Shield, Server,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useWebSocket } from '../lib/useWebSocket.js';

const ALL_STEPS = [
  { id: 'subdomain_enum', label: 'Subdomain Enum', icon: Globe },
  { id: 'dns_probe',      label: 'DNS Probe',      icon: Radar },
  { id: 'http_probe',     label: 'HTTP Probe',      icon: Server },
  { id: 'screenshot',     label: 'Screenshot',      icon: Camera },
  { id: 'web_discovery',  label: 'Web Discovery',   icon: Search },
  { id: 'nuclei',         label: 'Nuclei Scan',     icon: Shield },
  { id: 'nikto',          label: 'Nikto',           icon: AlertTriangle },
];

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

function StatusBadge({ status }) {
  const cls = STATUS_COLORS[status] || STATUS_COLORS.pending;
  const Icon = STATUS_ICONS[status] || Clock;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      <Icon className={`w-3 h-3 ${status === 'running' ? 'animate-spin' : ''}`} />
      {status}
    </span>
  );
}

function ProgressBar({ value, status }) {
  const color =
    status === 'failed'    ? 'bg-red-500' :
    status === 'completed' ? 'bg-cyber-success' :
    status === 'paused'    ? 'bg-yellow-500' :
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

function JobCard({ job, onViewReport }) {
  const [actioning, setActioning] = useState(false);

  async function handlePause() {
    setActioning(true);
    try { await api.pauseJob(job.id); } catch (_) {}
    finally { setActioning(false); }
  }
  async function handleResume() {
    setActioning(true);
    try { await api.resumeJob(job.id); } catch (_) {}
    finally { setActioning(false); }
  }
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
        <button
          className="btn-ghost text-xs py-1 px-2 flex items-center gap-1"
          onClick={() => onViewReport(job.target)}
        >
          <ChevronRight className="w-3 h-3" />
          View Report
        </button>

        {job.status === 'running' && (
          <button
            className="btn-secondary text-xs py-1 px-2 flex items-center gap-1"
            onClick={handlePause}
            disabled={actioning}
          >
            <Pause className="w-3 h-3" />
            Pause
          </button>
        )}
        {job.status === 'paused' && (
          <button
            className="btn-secondary text-xs py-1 px-2 flex items-center gap-1"
            onClick={handleResume}
            disabled={actioning}
          >
            <RotateCcw className="w-3 h-3" />
            Resume
          </button>
        )}
        {(job.status === 'running' || job.status === 'paused' || job.status === 'pending') && (
          <button
            className="btn-danger text-xs py-1 px-2 flex items-center gap-1 ml-auto"
            onClick={handleCancel}
            disabled={actioning}
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

export default function AutoRecon({ user, onViewReport }) {
  const [target, setTarget] = useState('');
  const [selectedSteps, setSelectedSteps] = useState(() =>
    ALL_STEPS.reduce((acc, s) => ({ ...acc, [s.id]: true }), {})
  );
  const [timeout, setTimeout_] = useState('');
  const [wordlist, setWordlist] = useState('');
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState('');
  const [launchSuccess, setLaunchSuccess] = useState('');

  const [activeJobs, setActiveJobs] = useState([]);
  const [completedJobs, setCompletedJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  // Fetch jobs from API
  const fetchJobs = useCallback(async () => {
    try {
      const [active, completed] = await Promise.all([
        api.getJobs(),
        api.getCompletedJobs().catch(() => []),
      ]);
      setActiveJobs(Array.isArray(active) ? active : []);
      setCompletedJobs(Array.isArray(completed) ? completed.slice(0, 5) : []);
    } catch (_) {
      // silently ignore
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, [fetchJobs]);

  // Live updates via WS
  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'job_update' && msg.data) {
      const updated = msg.data;
      setActiveJobs((prev) => {
        const idx = prev.findIndex((j) => j.id === updated.id);
        if (updated.status === 'completed' || updated.status === 'cancelled' || updated.status === 'failed') {
          // move out of active
          if (updated.status === 'completed') {
            setCompletedJobs((c) => [updated, ...c].slice(0, 10));
          }
          return prev.filter((j) => j.id !== updated.id);
        }
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updated;
          return next;
        }
        return [updated, ...prev];
      });
    }
  }, []);

  useWebSocket(handleWsMessage);

  function toggleStep(id) {
    setSelectedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleLaunch(e) {
    e.preventDefault();
    if (!target.trim()) return;

    const steps = ALL_STEPS.filter((s) => selectedSteps[s.id]).map((s) => s.id);
    if (steps.length === 0) {
      setLaunchError('Select at least one step.');
      return;
    }

    setLaunching(true);
    setLaunchError('');
    setLaunchSuccess('');

    const options = {};
    if (timeout) options.timeout = parseInt(timeout, 10);
    if (wordlist.trim()) options.wordlist = wordlist.trim();

    try {
      const job = await api.createJob(target.trim(), steps, options);
      setLaunchSuccess(`Scan launched for ${job.target} (ID: ${job.id})`);
      setTarget('');
      setWordlist('');
      setTimeout_('');
      await fetchJobs();
    } catch (err) {
      setLaunchError(err.message || 'Failed to launch scan.');
    } finally {
      setLaunching(false);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Zap className="w-6 h-6 text-cyber-accent" />
        <h1 className="text-xl font-bold text-slate-100">Auto Recon</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ---- Left: Launch form ---- */}
        <div className="space-y-4">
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
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="example.com"
                  disabled={launching}
                />
              </div>

              {/* Steps */}
              <div>
                <label className="label mb-2 block">Pipeline Steps</label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_STEPS.map((step) => {
                    const Icon = step.icon;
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

              {/* Options */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Timeout (s)</label>
                  <input
                    className="input w-full"
                    type="number"
                    min="0"
                    value={timeout}
                    onChange={(e) => setTimeout_(e.target.value)}
                    placeholder="300"
                    disabled={launching}
                  />
                </div>
                <div>
                  <label className="label">Wordlist Path</label>
                  <input
                    className="input w-full font-mono"
                    type="text"
                    value={wordlist}
                    onChange={(e) => setWordlist(e.target.value)}
                    placeholder="/opt/wordlists/..."
                    disabled={launching}
                  />
                </div>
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
                {launching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Launching...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Launch Scan
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* ---- Right: Active jobs ---- */}
        <div className="space-y-4">
          <div className="card border border-cyber-border p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-200 flex items-center gap-2">
                <Radar className="w-4 h-4 text-cyber-accent" />
                Active Jobs
                {activeJobs.length > 0 && (
                  <span className="badge bg-cyber-accent/20 text-cyber-accent border-cyber-accent/30 text-xs">
                    {activeJobs.length}
                  </span>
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
                <p className="text-sm">No active scans</p>
                <p className="text-xs mt-1">Launch a scan using the form</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    onViewReport={onViewReport || (() => {})}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Recently completed */}
          {completedJobs.length > 0 && (
            <div className="card border border-cyber-border p-5">
              <h2 className="text-base font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-cyber-success" />
                Recently Completed
              </h2>
              <div className="space-y-2">
                {completedJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-cyber-card/60 border border-cyber-border/60 hover:border-cyber-border transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle className="w-3.5 h-3.5 text-cyber-success flex-shrink-0" />
                      <span className="font-mono text-sm text-slate-300 truncate">{job.target}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs text-slate-500">
                        {job.completed_at
                          ? new Date(job.completed_at).toLocaleString()
                          : ''}
                      </span>
                      <button
                        className="btn-ghost text-xs py-0.5 px-2"
                        onClick={() => onViewReport && onViewReport(job.target)}
                      >
                        View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
