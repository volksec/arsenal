import { useState, useEffect, useCallback } from 'react';
import {
  Cpu, MemoryStick, HardDrive, Network, AlertTriangle,
  CheckCircle, XCircle, Download, Loader2, RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api.js';

function usageColor(pct) {
  if (pct >= 90) return 'bg-red-500';
  if (pct >= 80) return 'bg-orange-500';
  if (pct >= 60) return 'bg-yellow-500';
  return 'bg-cyber-accent';
}

function textColor(pct) {
  if (pct >= 90) return 'text-red-400';
  if (pct >= 80) return 'text-orange-400';
  if (pct >= 60) return 'text-yellow-400';
  return 'text-cyber-accent';
}

function UsageBar({ value, color }) {
  const clr = color || usageColor(value);
  return (
    <div className="h-2 bg-slate-700/60 rounded-full overflow-hidden">
      <div
        className={`h-full ${clr} transition-all duration-700 rounded-full`}
        style={{ width: `${Math.max(0, Math.min(100, value || 0))}%` }}
      />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, detail, barValue, barColor }) {
  const pct = typeof value === 'number' ? value : null;
  return (
    <div className="card border border-cyber-border p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-cyber-accent/10 border border-cyber-accent/20">
            <Icon className="w-4 h-4 text-cyber-accent" />
          </div>
          <span className="text-sm text-slate-400 font-medium">{label}</span>
        </div>
        {detail && <span className="text-xs text-slate-500">{detail}</span>}
      </div>
      <div>
        <span className={`text-3xl font-bold ${pct !== null ? textColor(pct) : 'text-slate-200'}`}>
          {pct !== null ? `${pct.toFixed(1)}%` : value}
        </span>
      </div>
      {barValue != null && (
        <UsageBar value={barValue} color={barColor} />
      )}
    </div>
  );
}

function ToolChip({ name, available, onInstall, installing }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
      available
        ? 'border-green-500/30 bg-green-500/5 text-green-400'
        : 'border-red-500/30 bg-red-500/5 text-red-400'
    }`}>
      {available
        ? <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
        : <XCircle className="w-3.5 h-3.5 flex-shrink-0" />}
      <span className="font-mono text-xs">{name}</span>
      {!available && (
        <button
          className="ml-auto text-xs px-2 py-0.5 rounded bg-cyber-accent/10 border border-cyber-accent/20 text-cyber-accent hover:bg-cyber-accent/20 transition-colors flex items-center gap-1 disabled:opacity-50"
          onClick={() => onInstall(name)}
          disabled={installing}
        >
          {installing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
          Install
        </button>
      )}
    </div>
  );
}

export default function SystemMonitor({ stats: statsProp }) {
  const [stats, setStats] = useState(statsProp || null);
  const [tools, setTools] = useState(null);
  const [loadingTools, setLoadingTools] = useState(true);
  const [installingTool, setInstallingTool] = useState('');
  const [installMsg, setInstallMsg] = useState('');

  // Use prop stats if provided (e.g. from WS), otherwise poll
  useEffect(() => {
    if (statsProp) setStats(statsProp);
  }, [statsProp]);

  const fetchStats = useCallback(async () => {
    if (!statsProp) {
      try {
        const s = await api.getSystemStats();
        setStats(s);
      } catch (_) {}
    }
  }, [statsProp]);

  const fetchTools = useCallback(async () => {
    try {
      const t = await api.getTools();
      setTools(t);
    } catch (_) {
      setTools({});
    } finally {
      setLoadingTools(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchTools();
    if (!statsProp) {
      const interval = setInterval(fetchStats, 5000);
      return () => clearInterval(interval);
    }
  }, [fetchStats, fetchTools, statsProp]);

  async function handleInstall(name) {
    setInstallingTool(name);
    setInstallMsg('');
    try {
      const result = await api.installTool(name);
      setInstallMsg(result.message || `${name} installed successfully.`);
      await fetchTools();
    } catch (err) {
      setInstallMsg(`Failed to install ${name}: ${err.message}`);
    } finally {
      setInstallingTool('');
    }
  }

  const cpu    = stats?.cpu ?? null;
  const mem    = stats?.memory ?? null;
  const disk   = stats?.disk ?? null;
  const netSent = stats?.net_sent_mb ?? null;
  const netRecv = stats?.net_recv_mb ?? null;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-cyber-accent/10 border border-cyber-accent/20">
            <Cpu className="w-5 h-5 text-cyber-accent" />
          </div>
          <h1 className="text-xl font-bold text-slate-100">System Monitor</h1>
        </div>
        {!statsProp && (
          <button
            className="btn-ghost flex items-center gap-1 text-sm"
            onClick={fetchStats}
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        )}
      </div>

      {/* Warnings */}
      {stats?.warnings?.length > 0 && (
        <div className="flex items-start gap-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 animate-fade-in">
          <AlertTriangle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-yellow-400 font-medium text-sm">System Warnings</p>
            <ul className="mt-1 space-y-1">
              {stats.warnings.map((w, i) => (
                <li key={i} className="text-yellow-400/80 text-sm">{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Stats grid */}
      {!stats ? (
        <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Carregando...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Cpu}
            label="CPU"
            value={cpu}
            barValue={cpu}
          />
          <StatCard
            icon={MemoryStick}
            label="Memory"
            value={mem}
            detail={
              stats.memory_used_gb != null && stats.memory_total_gb != null
                ? `${stats.memory_used_gb.toFixed(1)} / ${stats.memory_total_gb.toFixed(1)} GB`
                : undefined
            }
            barValue={mem}
          />
          <StatCard
            icon={HardDrive}
            label="Disk"
            value={disk}
            detail={
              stats.disk_used_gb != null && stats.disk_total_gb != null
                ? `${stats.disk_used_gb.toFixed(1)} / ${stats.disk_total_gb.toFixed(1)} GB`
                : undefined
            }
            barValue={disk}
          />
          <StatCard
            icon={Network}
            label="Network I/O"
            value={
              netSent != null && netRecv != null
                ? `↑${netSent.toFixed(1)} ↓${netRecv.toFixed(1)} MB`
                : '—'
            }
            barValue={null}
          />
        </div>
      )}

      {/* Tools */}
      <div className="card border border-cyber-border p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-200">Tool Availability</h2>
          <button className="btn-ghost text-xs flex items-center gap-1" onClick={fetchTools}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {installMsg && (
          <div className="mb-3 text-sm text-slate-300 bg-cyber-card border border-cyber-border rounded-lg px-3 py-2">
            {installMsg}
          </div>
        )}

        {loadingTools ? (
          <div className="flex items-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            Carregando...
          </div>
        ) : !tools || Object.keys(tools).length === 0 ? (
          <p className="text-slate-600 text-sm">No tool information available.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {Object.entries(tools).map(([name, info]) => (
              <ToolChip
                key={name}
                name={name}
                available={info?.available ?? false}
                onInstall={handleInstall}
                installing={installingTool === name}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
