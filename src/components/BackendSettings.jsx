import { useState, useEffect, useCallback } from 'react';
import {
  Settings, Loader2, Check, AlertTriangle, Save,
  Cpu, Trash2, Lock, Info, Target, Share2, Bell, ShieldCheck, ScrollText, RefreshCw, Monitor, LogOut,
} from 'lucide-react';
import QRCode from 'qrcode';
import { api } from '../lib/api.js';

const BASE_URL = '';

async function rawPut(path, body) {
  const token = localStorage.getItem('pa::auth::token');
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || data.message || `HTTP ${res.status}`);
  return data;
}

async function rawGet(path) {
  const token = localStorage.getItem('pa::auth::token');
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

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

  // SSO / OAuth2
  const [sso, setSso] = useState({
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GITHUB_CLIENT_ID: '',
    GITHUB_CLIENT_SECRET: '',
    SSO_DEFAULT_ROLE: 'pentester',
  });

  // Bug Programs section
  const [bugPrograms, setBugPrograms] = useState({
    HACKERONE_USERNAME: '',
    HACKERONE_API_TOKEN: '',
    BUGCROWD_EMAIL: '',
    BUGCROWD_API_TOKEN: '',
  });

  // Integrations section
  const [integrations, setIntegrations] = useState({
    NOTION_API_KEY: '',
    NOTION_DATABASE_ID: '',
    JIRA_URL: '',
    JIRA_EMAIL: '',
    JIRA_API_TOKEN: '',
    JIRA_PROJECT_KEY: '',
    SLACK_WEBHOOK_URL: '',
    GITHUB_TOKEN: '',
    GITHUB_REPO: '',
  });

  // Notifications section
  const [notifications, setNotifications] = useState({
    DISCORD_WEBHOOK_URL: '',
    TELEGRAM_BOT_TOKEN: '',
    TELEGRAM_CHAT_ID: '',
    NOTIFY_ON_COMPLETE: true,
    NOTIFY_ON_CRITICAL: true,
    SMTP_HOST: '',
    SMTP_PORT: 587,
    SMTP_USER: '',
    SMTP_PASS: '',
    SMTP_FROM: '',
    SMTP_TO: '',
    SMTP_TLS: true,
    WEBHOOK_URL: '',
    WEBHOOK_SECRET: '',
  });
  const [testingNotif, setTestingNotif] = useState(false);
  const [notifTestResult, setNotifTestResult] = useState(null);

  // 2FA TOTP state
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetupUri, setTotpSetupUri] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpQrData, setTotpQrData] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);
  const [totpMsg, setTotpMsg] = useState('');

  // Sessions
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // Audit log
  const [auditEntries, setAuditEntries] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditChain, setAuditChain] = useState(null);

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
      // Load bug programs config (separate endpoint)
      try {
        const bpData = await rawGet('/api/programs/config');
        setBugPrograms({
          HACKERONE_USERNAME:  bpData.HACKERONE_USERNAME  ?? '',
          HACKERONE_API_TOKEN: bpData.HACKERONE_API_TOKEN ?? '',
          BUGCROWD_EMAIL:      bpData.BUGCROWD_EMAIL      ?? '',
          BUGCROWD_API_TOKEN:  bpData.BUGCROWD_API_TOKEN  ?? '',
        });
      } catch (_) { /* not yet configured */ }

      // Load integrations config (separate endpoint)
      try {
        const igData = await rawGet('/api/integrations/config');
        setIntegrations({
          NOTION_API_KEY:     igData.NOTION_API_KEY     ?? '',
          NOTION_DATABASE_ID: igData.NOTION_DATABASE_ID ?? '',
          JIRA_URL:           igData.JIRA_URL           ?? '',
          JIRA_EMAIL:         igData.JIRA_EMAIL         ?? '',
          JIRA_API_TOKEN:     igData.JIRA_API_TOKEN     ?? '',
          JIRA_PROJECT_KEY:   igData.JIRA_PROJECT_KEY   ?? '',
          SLACK_WEBHOOK_URL:  igData.SLACK_WEBHOOK_URL  ?? '',
          GITHUB_TOKEN:       igData.GITHUB_TOKEN       ?? '',
          GITHUB_REPO:        igData.GITHUB_REPO        ?? '',
        });
      } catch (_) { /* not yet configured */ }

      // Load notifications config
      try {
        const nfData = await rawGet('/api/notifications/config');
        setNotifications({
          DISCORD_WEBHOOK_URL: nfData.DISCORD_WEBHOOK_URL ?? '',
          TELEGRAM_BOT_TOKEN:  nfData.TELEGRAM_BOT_TOKEN  ?? '',
          TELEGRAM_CHAT_ID:    nfData.TELEGRAM_CHAT_ID    ?? '',
          NOTIFY_ON_COMPLETE:  nfData.NOTIFY_ON_COMPLETE  ?? true,
          NOTIFY_ON_CRITICAL:  nfData.NOTIFY_ON_CRITICAL  ?? true,
          SMTP_HOST:           nfData.SMTP_HOST    ?? '',
          SMTP_PORT:           nfData.SMTP_PORT    ?? 587,
          SMTP_USER:           nfData.SMTP_USER    ?? '',
          SMTP_PASS:           nfData.SMTP_PASS    ?? '',
          SMTP_FROM:           nfData.SMTP_FROM    ?? '',
          SMTP_TO:             nfData.SMTP_TO      ?? '',
          SMTP_TLS:            nfData.SMTP_TLS     ?? true,
          WEBHOOK_URL:         nfData.WEBHOOK_URL    ?? '',
          WEBHOOK_SECRET:      nfData.WEBHOOK_SECRET ?? '',
        });
      } catch (_) { /* not yet configured */ }

      // Load current user's TOTP status
      try {
        const me = await api.me();
        setTotpEnabled(me.totp_enabled ?? false);
      } catch (_) {}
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

  async function saveSectionRaw(key, payload, endpoint) {
    setSavingSection(key);
    setError('');
    try {
      await rawPut(endpoint, payload);
      flash('Settings saved.');
      await fetchSettings();
    } catch (err) {
      setError(err.message || 'Failed to save settings.');
    } finally {
      setSavingSection('');
    }
  }

  function setBP(k, v) { setBugPrograms((p) => ({ ...p, [k]: v })); }
  function setIG(k, v) { setIntegrations((p) => ({ ...p, [k]: v })); }
  function setNF(k, v) { setNotifications((p) => ({ ...p, [k]: v })); }

  async function testNotifications() {
    setTestingNotif(true);
    setNotifTestResult(null);
    try {
      await rawPut('/api/notifications/config', notifications);
      const token = localStorage.getItem('pa::auth::token');
      const res = await fetch(`${BASE_URL}/api/notifications/test`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      setNotifTestResult(data);
    } catch (err) {
      setNotifTestResult({ error: err.message });
    } finally {
      setTestingNotif(false);
    }
  }

  function setC(k, v) { setConcurrency((p) => ({ ...p, [k]: v })); }
  function setK(k, v) { setCleanup((p) => ({ ...p, [k]: v })); }
  function setH(k, v) { setHttps((p) => ({ ...p, [k]: v })); }

  async function handleTotpSetup() {
    setTotpLoading(true); setTotpMsg('');
    try {
      const data = await api.totpSetup();
      setTotpSecret(data.secret);
      setTotpSetupUri(data.uri);
      const qrDataUrl = await QRCode.toDataURL(data.uri, { width: 180, margin: 1 });
      setTotpQrData(qrDataUrl);
      setTotpMsg('Escaneie o QR code ou copie o segredo no seu app autenticador.');
    } catch (err) { setTotpMsg(err.message); }
    finally { setTotpLoading(false); }
  }

  async function handleTotpEnable() {
    if (!totpCode.trim()) return;
    setTotpLoading(true); setTotpMsg('');
    try {
      await api.totpEnable(totpCode.trim());
      setTotpEnabled(true);
      setTotpSetupUri(''); setTotpSecret(''); setTotpCode(''); setTotpQrData('');
      setTotpMsg('2FA ativado com sucesso!');
    } catch (err) { setTotpMsg(err.message); }
    finally { setTotpLoading(false); }
  }

  async function handleTotpDisable() {
    if (!confirm('Desativar 2FA? O seu app autenticador deixará de funcionar.')) return;
    setTotpLoading(true); setTotpMsg('');
    try {
      await api.totpDisable();
      setTotpEnabled(false);
      setTotpSetupUri(''); setTotpSecret(''); setTotpQrData('');
      setTotpMsg('2FA desativado.');
    } catch (err) { setTotpMsg(err.message); }
    finally { setTotpLoading(false); }
  }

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

      {/* SSO / OAuth2 */}
      <Section
        icon={Lock}
        title="SSO / OAuth2"
        onSave={async () => {
          setSavingSection('sso');
          try {
            await rawPut('/api/settings/', sso);
            flash('SSO settings saved. Restart the backend to apply.');
          } catch (err) { setError(err.message); }
          finally { setSavingSection(''); }
        }}
        saving={savingSection === 'sso'}
      >
        <div className="flex items-start gap-2 bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-xs text-blue-400 mb-4">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Configure as credenciais OAuth2 obtidas no console do provedor. O callback URL é <code className="font-mono bg-cyber-bg px-1 rounded">https://SEU_DOMINIO/api/auth/sso/google/callback</code> (ou <code className="font-mono bg-cyber-bg px-1 rounded">/github/callback</code>).</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Google Client ID">
            <input className="input w-full font-mono" type="text"
              value={sso.GOOGLE_CLIENT_ID}
              onChange={e => setSso(p => ({ ...p, GOOGLE_CLIENT_ID: e.target.value }))}
              placeholder="123456789-abc.apps.googleusercontent.com" autoComplete="off" />
          </Field>
          <Field label="Google Client Secret">
            <input className="input w-full font-mono" type="password"
              value={sso.GOOGLE_CLIENT_SECRET}
              onChange={e => setSso(p => ({ ...p, GOOGLE_CLIENT_SECRET: e.target.value }))}
              placeholder="GOCSPX-••••••••" autoComplete="new-password" />
          </Field>
          <Field label="GitHub Client ID">
            <input className="input w-full font-mono" type="text"
              value={sso.GITHUB_CLIENT_ID}
              onChange={e => setSso(p => ({ ...p, GITHUB_CLIENT_ID: e.target.value }))}
              placeholder="Ov23li••••••••••••" autoComplete="off" />
          </Field>
          <Field label="GitHub Client Secret">
            <input className="input w-full font-mono" type="password"
              value={sso.GITHUB_CLIENT_SECRET}
              onChange={e => setSso(p => ({ ...p, GITHUB_CLIENT_SECRET: e.target.value }))}
              placeholder="••••••••••••••••••••••••" autoComplete="new-password" />
          </Field>
          <Field label="Role padrão para novos usuários SSO">
            <select className="input w-full" value={sso.SSO_DEFAULT_ROLE}
              onChange={e => setSso(p => ({ ...p, SSO_DEFAULT_ROLE: e.target.value }))}>
              <option value="viewer">Viewer (somente leitura)</option>
              <option value="pentester">Pentester</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
        </div>
      </Section>

      {/* 4. Bug Programs */}
      <Section
        icon={Target}
        title="Bug Programs"
        onSave={() => saveSectionRaw('bugprograms', bugPrograms, '/api/programs/config')}
        saving={savingSection === 'bugprograms'}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="HackerOne Username" hint="Seu handle/username HackerOne">
            <input
              className="input w-full"
              type="text"
              value={bugPrograms.HACKERONE_USERNAME}
              onChange={(e) => setBP('HACKERONE_USERNAME', e.target.value)}
              placeholder="h1_username"
              autoComplete="off"
            />
          </Field>
          <Field label="HackerOne API Token" hint="API token gerado em HackerOne Settings">
            <input
              className="input w-full font-mono"
              type="password"
              value={bugPrograms.HACKERONE_API_TOKEN}
              onChange={(e) => setBP('HACKERONE_API_TOKEN', e.target.value)}
              placeholder="••••••••••••••••"
              autoComplete="new-password"
            />
          </Field>
          <Field label="Bugcrowd Email" hint="E-mail da conta Bugcrowd">
            <input
              className="input w-full"
              type="text"
              value={bugPrograms.BUGCROWD_EMAIL}
              onChange={(e) => setBP('BUGCROWD_EMAIL', e.target.value)}
              placeholder="you@example.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Bugcrowd API Token" hint="API token gerado em Bugcrowd Settings">
            <input
              className="input w-full font-mono"
              type="password"
              value={bugPrograms.BUGCROWD_API_TOKEN}
              onChange={(e) => setBP('BUGCROWD_API_TOKEN', e.target.value)}
              placeholder="••••••••••••••••"
              autoComplete="new-password"
            />
          </Field>
        </div>
      </Section>

      {/* 5. Integrations */}
      <Section
        icon={Share2}
        title="Integrações"
        onSave={() => saveSectionRaw('integrations', integrations, '/api/integrations/config')}
        saving={savingSection === 'integrations'}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Notion API Key" hint="Token de integração interna do Notion">
            <input
              className="input w-full font-mono"
              type="password"
              value={integrations.NOTION_API_KEY}
              onChange={(e) => setIG('NOTION_API_KEY', e.target.value)}
              placeholder="secret_••••••••"
              autoComplete="new-password"
            />
          </Field>
          <Field label="Notion Database ID" hint="ID do database Notion (32 chars hex)">
            <input
              className="input w-full font-mono"
              type="text"
              value={integrations.NOTION_DATABASE_ID}
              onChange={(e) => setIG('NOTION_DATABASE_ID', e.target.value)}
              placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              autoComplete="off"
            />
          </Field>
          <Field label="Jira URL" hint="URL base da instância Jira">
            <input
              className="input w-full"
              type="text"
              value={integrations.JIRA_URL}
              onChange={(e) => setIG('JIRA_URL', e.target.value)}
              placeholder="https://yourcompany.atlassian.net"
              autoComplete="off"
            />
          </Field>
          <Field label="Jira Email" hint="E-mail da conta Jira">
            <input
              className="input w-full"
              type="text"
              value={integrations.JIRA_EMAIL}
              onChange={(e) => setIG('JIRA_EMAIL', e.target.value)}
              placeholder="you@company.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Jira API Token" hint="Token gerado em id.atlassian.com">
            <input
              className="input w-full font-mono"
              type="password"
              value={integrations.JIRA_API_TOKEN}
              onChange={(e) => setIG('JIRA_API_TOKEN', e.target.value)}
              placeholder="••••••••••••••••"
              autoComplete="new-password"
            />
          </Field>
          <Field label="Jira Project Key" hint="Chave do projeto Jira (ex: PENTEST)">
            <input
              className="input w-full font-mono"
              type="text"
              value={integrations.JIRA_PROJECT_KEY}
              onChange={(e) => setIG('JIRA_PROJECT_KEY', e.target.value)}
              placeholder="PENTEST"
              autoComplete="off"
            />
          </Field>
          <Field
            label="Slack Webhook URL"
            hint="URL do Incoming Webhook do Slack"
          >
            <input
              className="input w-full font-mono"
              type="password"
              value={integrations.SLACK_WEBHOOK_URL}
              onChange={(e) => setIG('SLACK_WEBHOOK_URL', e.target.value)}
              placeholder="https://hooks.slack.com/services/T.../B.../..."
              autoComplete="new-password"
            />
          </Field>
          <Field label="GitHub Token" hint="Personal Access Token com escopo 'repo' para criar issues">
            <input
              className="input w-full font-mono"
              type="password"
              value={integrations.GITHUB_TOKEN}
              onChange={(e) => setIG('GITHUB_TOKEN', e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxx"
              autoComplete="new-password"
            />
          </Field>
          <Field label="GitHub Repo" hint="Repositório alvo no formato owner/repo">
            <input
              className="input w-full font-mono"
              type="text"
              value={integrations.GITHUB_REPO}
              onChange={(e) => setIG('GITHUB_REPO', e.target.value)}
              placeholder="my-org/pentest-findings"
              autoComplete="off"
            />
          </Field>
        </div>
      </Section>

      {/* 6. Notifications */}
      <Section
        icon={Bell}
        title="Notificações (Discord / Telegram)"
        onSave={() => saveSectionRaw('notifications', notifications, '/api/notifications/config')}
        saving={savingSection === 'notifications'}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Discord Webhook URL" hint="Webhook de canal Discord — notificações ao fim do pipeline">
              <input
                className="input w-full font-mono"
                type="password"
                value={notifications.DISCORD_WEBHOOK_URL}
                onChange={(e) => setNF('DISCORD_WEBHOOK_URL', e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                autoComplete="new-password"
              />
            </Field>
            <Field label="Telegram Bot Token" hint="Token do bot criado via @BotFather">
              <input
                className="input w-full font-mono"
                type="password"
                value={notifications.TELEGRAM_BOT_TOKEN}
                onChange={(e) => setNF('TELEGRAM_BOT_TOKEN', e.target.value)}
                placeholder="1234567890:ABCdef..."
                autoComplete="new-password"
              />
            </Field>
            <Field label="Telegram Chat ID" hint="ID do chat/grupo (use @userinfobot para descobrir)">
              <input
                className="input w-full font-mono"
                type="text"
                value={notifications.TELEGRAM_CHAT_ID}
                onChange={(e) => setNF('TELEGRAM_CHAT_ID', e.target.value)}
                placeholder="-1001234567890"
                autoComplete="off"
              />
            </Field>
          </div>

          <div className="border-t border-cyber-border/40 pt-3 mt-1">
            <p className="text-xs text-slate-500 mb-3">Email SMTP (opcional)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="SMTP Host" hint="Servidor de envio (ex: smtp.gmail.com)">
                <input className="input w-full" type="text" value={notifications.SMTP_HOST}
                  onChange={(e) => setNF('SMTP_HOST', e.target.value)} placeholder="smtp.gmail.com" autoComplete="off" />
              </Field>
              <Field label="Porta">
                <input className="input w-full" type="number" value={notifications.SMTP_PORT}
                  onChange={(e) => setNF('SMTP_PORT', parseInt(e.target.value, 10))} placeholder="587" />
              </Field>
              <Field label="Usuário SMTP">
                <input className="input w-full" type="text" value={notifications.SMTP_USER}
                  onChange={(e) => setNF('SMTP_USER', e.target.value)} placeholder="you@gmail.com" autoComplete="off" />
              </Field>
              <Field label="Senha / App Password">
                <input className="input w-full font-mono" type="password" value={notifications.SMTP_PASS}
                  onChange={(e) => setNF('SMTP_PASS', e.target.value)} placeholder="••••••••••••••••" autoComplete="new-password" />
              </Field>
              <Field label="From (remetente)">
                <input className="input w-full" type="text" value={notifications.SMTP_FROM}
                  onChange={(e) => setNF('SMTP_FROM', e.target.value)} placeholder="pentest@yourorg.com" autoComplete="off" />
              </Field>
              <Field label="To (destinatário)" hint="Email que receberá os alertas">
                <input className="input w-full" type="text" value={notifications.SMTP_TO}
                  onChange={(e) => setNF('SMTP_TO', e.target.value)} placeholder="team@yourorg.com" autoComplete="off" />
              </Field>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <Toggle checked={notifications.SMTP_TLS ?? true} onChange={(v) => setNF('SMTP_TLS', v)} />
              <span className="text-sm text-slate-300">Usar STARTTLS / TLS (recomendado)</span>
            </div>
          </div>
          <div className="border-t border-cyber-border/40 pt-3 mt-1">
            <p className="text-xs text-slate-500 mb-3">Generic Webhook (opcional)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Webhook URL" hint="Endpoint que receberá eventos JSON do pipeline">
                <input className="input w-full font-mono" type="text"
                  value={notifications.WEBHOOK_URL}
                  onChange={(e) => setNF('WEBHOOK_URL', e.target.value)}
                  placeholder="https://hooks.example.com/pentest" autoComplete="off" />
              </Field>
              <Field label="Webhook Secret" hint="Assina o payload com HMAC-SHA256 (X-PentestArsenal-Signature)">
                <input className="input w-full font-mono" type="password"
                  value={notifications.WEBHOOK_SECRET}
                  onChange={(e) => setNF('WEBHOOK_SECRET', e.target.value)}
                  placeholder="••••••••••••••••" autoComplete="new-password" />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <Toggle
                checked={notifications.NOTIFY_ON_COMPLETE ?? true}
                onChange={(v) => setNF('NOTIFY_ON_COMPLETE', v)}
              />
              <span className="text-sm text-slate-300">Notificar ao concluir pipeline</span>
            </div>
            <div className="flex items-center gap-3">
              <Toggle
                checked={notifications.NOTIFY_ON_CRITICAL ?? true}
                onChange={(v) => setNF('NOTIFY_ON_CRITICAL', v)}
              />
              <span className="text-sm text-slate-300">Notificar em findings critical/high</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              className="btn-secondary text-sm flex items-center gap-1.5 py-1.5"
              onClick={testNotifications}
              disabled={testingNotif}
            >
              {testingNotif ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
              Testar notificações
            </button>
            {notifTestResult && (
              <span className="text-xs font-mono text-slate-400">
                {Object.entries(notifTestResult).map(([k, v]) => `${k}: ${v}`).join(' | ')}
              </span>
            )}
          </div>
        </div>
      </Section>

      {/* 7. Two-Factor Authentication */}
      <Section icon={ShieldCheck} title="Two-Factor Authentication (2FA)">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-300">Status: <span className={totpEnabled ? 'text-green-400 font-semibold' : 'text-slate-500'}>
                {totpEnabled ? '✓ Ativo' : 'Inativo'}
              </span></p>
              <p className="text-xs text-slate-600 mt-0.5">Use um app TOTP (Google Authenticator, Authy, etc.)</p>
            </div>
            {totpEnabled ? (
              <button onClick={handleTotpDisable} disabled={totpLoading} className="btn-danger text-sm py-1.5">
                {totpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Desativar 2FA'}
              </button>
            ) : (
              <button onClick={handleTotpSetup} disabled={totpLoading || !!totpSetupUri} className="btn-secondary text-sm py-1.5">
                {totpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Configurar 2FA'}
              </button>
            )}
          </div>

          {totpSetupUri && (
            <div className="space-y-3 border border-cyber-border/40 rounded-lg p-4">
              <p className="text-xs text-slate-400">Escaneie o QR code com seu app autenticador:</p>
              {totpQrData && (
                <div className="bg-white p-2 rounded-lg inline-block">
                  <img src={totpQrData} alt="TOTP QR Code" className="w-44 h-44" />
                </div>
              )}
              <p className="text-xs text-slate-500">Ou insira o segredo manualmente:</p>
              <code className="block text-xs font-mono bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-cyber-accent break-all">
                {totpSecret}
              </code>
              <div className="flex gap-2">
                <input
                  className="input flex-1 text-center font-mono tracking-widest"
                  value={totpCode}
                  onChange={e => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  maxLength={6}
                  placeholder="000000"
                  type="text"
                  inputMode="numeric"
                />
                <button onClick={handleTotpEnable} disabled={totpCode.length < 6 || totpLoading} className="btn-primary disabled:opacity-50">
                  {totpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Ativar'}
                </button>
              </div>
            </div>
          )}

          {totpMsg && (
            <p className={`text-xs ${totpMsg.includes('!') || totpMsg.includes('success') ? 'text-green-400' : 'text-slate-400'}`}>
              {totpMsg}
            </p>
          )}
        </div>
      </Section>

      {/* 8. Sessions */}
      <Section icon={Monitor} title="Session Management">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              className="btn-secondary text-sm flex items-center gap-1.5 py-1.5"
              onClick={async () => {
                setSessionsLoading(true);
                try {
                  const data = await api.getSessions();
                  setSessions(data || []);
                } catch (err) { setError(err.message); }
                finally { setSessionsLoading(false); }
              }}
              disabled={sessionsLoading}
            >
              {sessionsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Load Sessions
            </button>
            {sessions.length > 0 && (
              <button
                className="btn-ghost text-sm py-1.5 text-red-400 hover:text-red-300"
                onClick={async () => {
                  if (!confirm('Revogar todas as sessões? Você será deslogado.')) return;
                  try {
                    await api.revokeAllSessions();
                    setSessions([]);
                    api.clearToken();
                    window.location.reload();
                  } catch (err) { setError(err.message); }
                }}
              >
                <LogOut className="w-4 h-4 inline mr-1" />
                Revoke All
              </button>
            )}
          </div>

          {sessions.length > 0 && (
            <div className="border border-cyber-border/40 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-cyber-panel/50">
                  <tr>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Created</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Expires</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">IP</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">User Agent</th>
                    <th className="px-3 py-1.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.jti} className="border-t border-cyber-border/30 hover:bg-cyber-panel/20">
                      <td className="px-3 py-1 font-mono text-slate-400">{new Date(s.created_at).toLocaleString()}</td>
                      <td className="px-3 py-1 font-mono text-slate-500">{new Date(s.expires_at).toLocaleString()}</td>
                      <td className="px-3 py-1 text-slate-400">{s.ip || '—'}</td>
                      <td className="px-3 py-1 text-slate-500 max-w-xs truncate">{s.user_agent || '—'}</td>
                      <td className="px-3 py-1 text-right">
                        <button
                          className="text-red-400 hover:text-red-300 text-xs py-0.5 px-1.5 rounded border border-red-500/30 hover:border-red-400/50"
                          onClick={async () => {
                            try {
                              await api.revokeSession(s.jti);
                              setSessions((prev) => prev.filter((x) => x.jti !== s.jti));
                            } catch (err) { setError(err.message); }
                          }}
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sessions.length === 0 && !sessionsLoading && (
            <p className="text-xs text-slate-600">Click "Load Sessions" to view active sessions.</p>
          )}
        </div>
      </Section>

      {/* 9. Audit Log */}
      <Section icon={ScrollText} title="Audit Log">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              className="btn-secondary text-sm flex items-center gap-1.5 py-1.5"
              onClick={async () => {
                setAuditLoading(true);
                try {
                  const data = await api.getAuditLog({ limit: 100 });
                  setAuditEntries(data.entries || []);
                } catch (err) { setError(err.message); }
                finally { setAuditLoading(false); }
              }}
              disabled={auditLoading}
            >
              {auditLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Carregar log
            </button>
            <button
              className="btn-ghost text-sm py-1.5"
              onClick={async () => {
                try {
                  const r = await api.verifyAuditChain();
                  setAuditChain(r);
                } catch (err) { setError(err.message); }
              }}
            >
              Verificar integridade
            </button>
            {auditChain && (
              <span className={`text-xs font-semibold ${auditChain.ok ? 'text-green-400' : 'text-red-400'}`}>
                {auditChain.ok ? `✓ Chain OK (${auditChain.total} entries)` : `✗ Tampered at entry ${auditChain.tampered_at}`}
              </span>
            )}
          </div>

          {auditEntries.length > 0 && (
            <div className="max-h-72 overflow-y-auto border border-cyber-border/40 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-cyber-panel/50 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Timestamp</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Action</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Actor</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">Target</th>
                    <th className="text-left px-3 py-1.5 text-slate-500 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody>
                  {auditEntries.map((e, i) => (
                    <tr key={i} className="border-t border-cyber-border/30 hover:bg-cyber-panel/20">
                      <td className="px-3 py-1 font-mono text-slate-500">{new Date(e.ts).toLocaleString()}</td>
                      <td className="px-3 py-1 font-mono text-cyber-accent">{e.action}</td>
                      <td className="px-3 py-1 text-slate-300">{e.actor}</td>
                      <td className="px-3 py-1 text-slate-400">{e.target || '—'}</td>
                      <td className="px-3 py-1 text-slate-500">{e.ip || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {auditEntries.length === 0 && !auditLoading && (
            <p className="text-xs text-slate-600">Clique em "Carregar log" para visualizar as entradas.</p>
          )}
        </div>
      </Section>

      {/* 10. System Info */}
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
