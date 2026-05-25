import { useState, useEffect, useCallback } from 'react';
import {
  Settings, Loader2, Check, AlertTriangle, Save,
  Cpu, Trash2, Lock, Info,
} from 'lucide-react';
import { api } from '../lib/api.js';

function Section({ icon: Icon, title, children, onSave, saving }) {
  return (
    <div className="card border border-cyber-border p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-cyber-accent/10 border border-cyber-accent/20">
            <Icon className="w-4 h-4 text-cyber-accent" />
          </div>
          <h2 className="text-base font-semibold text-slate-200">{title}</h2>
        </div>
        {onSave && (
          <button
            className="btn-primary text-sm flex items-center gap-1.5 py-1.5"
            onClick={onSave}
            disabled={saving}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-600">{hint}</p>}
    </div>
  );
}

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-cyber-accent/30 ${
        checked ? 'bg-cyber-accent' : 'bg-slate-600'
      } disabled:opacity-50`}
    >
      <span
        className={`inline-block w-4 h-4 bg-white rounded-full shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-cyber-border/50 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-sm font-mono text-slate-300">{value ?? '—'}</span>
    </div>
  );
}

export default function BackendSettings() {
  const [settings, setSettings] = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState('');

  // Section-level saving state
  const [savingSection, setSavingSection] = useState('');

  // Local draft copies per section
  const [concurrency, setConcurrency] = useState({});
  const [cleanup,     setCleanup]     = useState({});
  const [https,       setHttps]       = useState({});

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getSettings();
      setSettings(data);
      // Populate drafts
      setConcurrency({
        max_workers:    data.max_workers    ?? 4,
        nuclei_workers: data.nuclei_workers ?? 2,
        httpx_workers:  data.httpx_workers  ?? 10,
        ...(data.concurrency || {}),
      });
      setCleanup({
        cleanup_enabled:      data.cleanup_enabled      ?? false,
        cleanup_interval_h:   data.cleanup_interval_h   ?? 24,
        screenshot_retention: data.screenshot_retention ?? 7,
        log_retention:        data.log_retention        ?? 30,
        ...(data.cleanup || {}),
      });
      setHttps({
        https_enabled: data.https_enabled ?? false,
        https_cert:    data.https_cert    ?? '',
        https_key:     data.https_key     ?? '',
        ...(data.https || {}),
      });
    } catch (err) {
      setError(err.message || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  function flash(msg) {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 3000);
  }

  async function saveSection(key, payload) {
    setSavingSection(key);
    setError('');
    try {
      await api.updateSettings(payload);
      flash('Settings saved.');
      await fetchSettings();
    } catch (err) {
      setError(err.message || 'Failed to save settings.');
    } finally {
      setSavingSection('');
    }
  }

  function setC(k, v) { setConcurrency((p) => ({ ...p, [k]: v })); }
  function setK(k, v) { setCleanup((p) => ({ ...p, [k]: v })); }
  function setH(k, v) { setHttps((p) => ({ ...p, [k]: v })); }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center py-20 gap-2 text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Carregando...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Settings className="w-6 h-6 text-cyber-accent" />
        <h1 className="text-xl font-bold text-slate-100">Backend Settings</h1>
      </div>

      {/* Feedback */}
      {success && (
        <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 animate-fade-in">
          <Check className="w-4 h-4 text-green-400" />
          <span className="text-green-400 text-sm">{success}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <span className="text-red-400 text-sm">{error}</span>
        </div>
      )}

      {/* 1. Concurrency */}
      <Section
        icon={Cpu}
        title="Concurrency"
        onSave={() => saveSection('concurrency', concurrency)}
        saving={savingSection === 'concurrency'}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Max Workers" hint="Global worker thread limit">
            <input
              className="input w-full"
              type="number"
              min="1"
              max="64"
              value={concurrency.max_workers ?? 4}
              onChange={(e) => setC('max_workers', Number(e.target.value))}
            />
          </Field>
          <Field label="Nuclei Workers" hint="Parallel Nuclei threads">
            <input
              className="input w-full"
              type="number"
              min="1"
              max="32"
              value={concurrency.nuclei_workers ?? 2}
              onChange={(e) => setC('nuclei_workers', Number(e.target.value))}
            />
          </Field>
          <Field label="HTTPX Workers" hint="Parallel HTTPX probes">
            <input
              className="input w-full"
              type="number"
              min="1"
              max="100"
              value={concurrency.httpx_workers ?? 10}
              onChange={(e) => setC('httpx_workers', Number(e.target.value))}
            />
          </Field>
        </div>
      </Section>

      {/* 2. Cleanup */}
      <Section
        icon={Trash2}
        title="Auto Cleanup"
        onSave={() => saveSection('cleanup', cleanup)}
        saving={savingSection === 'cleanup'}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Toggle
              checked={cleanup.cleanup_enabled ?? false}
              onChange={(v) => setK('cleanup_enabled', v)}
            />
            <span className="text-sm text-slate-300">Enable automatic cleanup</span>
          </div>
          {cleanup.cleanup_enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <Field label="Cleanup Interval (hours)" hint="How often cleanup runs">
                <input
                  className="input w-full"
                  type="number"
                  min="1"
                  value={cleanup.cleanup_interval_h ?? 24}
                  onChange={(e) => setK('cleanup_interval_h', Number(e.target.value))}
                />
              </Field>
              <Field label="Screenshot Retention (days)">
                <input
                  className="input w-full"
                  type="number"
                  min="0"
                  value={cleanup.screenshot_retention ?? 7}
                  onChange={(e) => setK('screenshot_retention', Number(e.target.value))}
                />
              </Field>
              <Field label="Log Retention (days)">
                <input
                  className="input w-full"
                  type="number"
                  min="0"
                  value={cleanup.log_retention ?? 30}
                  onChange={(e) => setK('log_retention', Number(e.target.value))}
                />
              </Field>
            </div>
          )}
        </div>
      </Section>

      {/* 3. HTTPS */}
      <Section
        icon={Lock}
        title="HTTPS / TLS"
        onSave={() => saveSection('https', https)}
        saving={savingSection === 'https'}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Toggle
              checked={https.https_enabled ?? false}
              onChange={(v) => setH('https_enabled', v)}
            />
            <span className="text-sm text-slate-300">Enable HTTPS</span>
          </div>
          {https.https_enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <Field label="Certificate Path (.pem / .crt)">
                <input
                  className="input w-full font-mono"
                  value={https.https_cert ?? ''}
                  onChange={(e) => setH('https_cert', e.target.value)}
                  placeholder="/etc/ssl/certs/server.crt"
                />
              </Field>
              <Field label="Private Key Path (.pem / .key)">
                <input
                  className="input w-full font-mono"
                  value={https.https_key ?? ''}
                  onChange={(e) => setH('https_key', e.target.value)}
                  placeholder="/etc/ssl/private/server.key"
                />
              </Field>
            </div>
          )}
          <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 text-xs text-yellow-400">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>Changes to HTTPS settings require a backend restart to take effect.</span>
          </div>
        </div>
      </Section>

      {/* 4. Info */}
      <Section icon={Info} title="System Information">
        {settings ? (
          <div>
            <InfoRow label="Backend Version"  value={settings.version        || settings.backend_version || '—'} />
            <InfoRow label="Data Directory"   value={settings.data_dir       || settings.data_directory  || '—'} />
            <InfoRow label="User Count"       value={settings.user_count     ?? '—'} />
            <InfoRow label="API Port"         value={settings.port           ?? '—'} />
            <InfoRow label="Debug Mode"       value={settings.debug != null  ? String(settings.debug) : '—'} />
          </div>
        ) : (
          <p className="text-slate-600 text-sm">No system info available.</p>
        )}
      </Section>
    </div>
  );
}
