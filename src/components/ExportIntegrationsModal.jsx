import { useState, useEffect } from 'react';
import {
  X, Send, Check, AlertTriangle, Loader2,
  ExternalLink, Settings, FileText, Hash, Bug,
} from 'lucide-react';

const BASE_URL =
  typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:5000'
    : '';

function getToken() {
  return localStorage.getItem('pa::auth::token');
}

async function apiPost(path, body) {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.message || `HTTP ${res.status}`);
  }
  return data;
}

async function apiGet(path) {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

const TABS = [
  { id: 'notion', label: 'Notion', icon: FileText },
  { id: 'jira',   label: 'Jira',   icon: Bug },
  { id: 'slack',  label: 'Slack',  icon: Hash },
];

function StatusDot({ active }) {
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${
        active ? 'bg-green-400' : 'bg-slate-600'
      }`}
    />
  );
}

export default function ExportIntegrationsModal({ isOpen, onClose, finding }) {
  const [activeTab, setActiveTab]   = useState('notion');
  const [status, setStatus]         = useState({});
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Per-tab form state
  const defaultTitle   = finding?.title       || '';
  const defaultContent = finding?.description || '';
  const defaultSeverity = finding?.severity   || '';
  const defaultTarget  = finding?.target      || '';

  const [notionTitle,    setNotionTitle]    = useState(defaultTitle);
  const [notionContent,  setNotionContent]  = useState(defaultContent);
  const [notionSeverity, setNotionSeverity] = useState(defaultSeverity);
  const [notionTarget,   setNotionTarget]   = useState(defaultTarget);

  const [jiraTitle,     setJiraTitle]     = useState(defaultTitle);
  const [jiraContent,   setJiraContent]   = useState(defaultContent);
  const [jiraSeverity,  setJiraSeverity]  = useState(defaultSeverity);
  const [jiraIssueType, setJiraIssueType] = useState('Bug');

  const [slackTitle,    setSlackTitle]    = useState(defaultTitle);
  const [slackContent,  setSlackContent]  = useState(defaultContent);
  const [slackSeverity, setSlackSeverity] = useState(defaultSeverity);
  const [slackTarget,   setSlackTarget]   = useState(defaultTarget);

  // Per-tab UI state
  const [submitting,  setSubmitting]  = useState(false);
  const [successData, setSuccessData] = useState(null);
  const [errorMsg,    setErrorMsg]    = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setLoadingStatus(true);
    apiGet('/api/integrations/status')
      .then(setStatus)
      .catch(() => setStatus({}))
      .finally(() => setLoadingStatus(false));
  }, [isOpen]);

  // Reset per-tab state when switching tabs
  useEffect(() => {
    setSuccessData(null);
    setErrorMsg('');
  }, [activeTab]);

  if (!isOpen) return null;

  async function handleExport() {
    setSubmitting(true);
    setErrorMsg('');
    setSuccessData(null);
    try {
      let result;
      if (activeTab === 'notion') {
        result = await apiPost('/api/integrations/notion/export', {
          title: notionTitle,
          content: notionContent,
          severity: notionSeverity || null,
          target: notionTarget || null,
        });
        setSuccessData({ label: 'Ver no Notion', url: result.url });
      } else if (activeTab === 'jira') {
        result = await apiPost('/api/integrations/jira/export', {
          title: jiraTitle,
          content: jiraContent,
          severity: jiraSeverity || null,
          issuetype: jiraIssueType,
        });
        setSuccessData({ label: `Issue ${result.key}`, url: result.url });
      } else {
        result = await apiPost('/api/integrations/slack/export', {
          title: slackTitle,
          content: slackContent,
          severity: slackSeverity || null,
          target: slackTarget || null,
        });
        setSuccessData({ label: 'Mensagem enviada', url: null });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao exportar.');
    } finally {
      setSubmitting(false);
    }
  }

  const configured = {
    notion: status.notion,
    jira:   status.jira,
    slack:  status.slack,
  };

  const SEVERITY_OPTIONS = ['', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
  const ISSUE_TYPE_OPTIONS = ['Bug', 'Task', 'Story', 'Improvement', 'New Feature'];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-lg bg-cyber-panel border border-cyber-border rounded-xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-cyber-border shrink-0">
          <div className="flex items-center gap-2">
            <Send size={16} className="text-cyber-accent" />
            <span className="font-semibold text-slate-100 text-sm">Exportar Finding</span>
          </div>
          <button onClick={onClose} className="btn-ghost p-1 hover:text-red-400">
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-cyber-border shrink-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors ${
                activeTab === id
                  ? 'text-cyber-accent border-b-2 border-cyber-accent'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon size={13} />
              {label}
              {!loadingStatus && (
                <StatusDot active={configured[id]} />
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">

          {/* Not-configured notice */}
          {!loadingStatus && !configured[activeTab] && (
            <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3 text-xs text-yellow-400">
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
              <span>
                Integração não configurada.{' '}
                <a
                  href="#settings"
                  className="underline hover:text-yellow-200"
                  onClick={onClose}
                >
                  Configure as chaves API em Settings
                </a>
                .
              </span>
            </div>
          )}

          {/* Notion tab */}
          {activeTab === 'notion' && (
            <div className="space-y-3">
              <div>
                <label className="label">Título</label>
                <input
                  className="input w-full"
                  value={notionTitle}
                  onChange={(e) => setNotionTitle(e.target.value)}
                  placeholder="Título do finding"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Severidade</label>
                  <select
                    className="input w-full"
                    value={notionSeverity}
                    onChange={(e) => setNotionSeverity(e.target.value)}
                  >
                    {SEVERITY_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s || '— nenhuma —'}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Target</label>
                  <input
                    className="input w-full"
                    value={notionTarget}
                    onChange={(e) => setNotionTarget(e.target.value)}
                    placeholder="ex: example.com"
                  />
                </div>
              </div>
              <div>
                <label className="label">Conteúdo</label>
                <textarea
                  className="input w-full font-mono text-xs resize-none"
                  rows={6}
                  value={notionContent}
                  onChange={(e) => setNotionContent(e.target.value)}
                  placeholder="Descrição do finding..."
                />
              </div>
            </div>
          )}

          {/* Jira tab */}
          {activeTab === 'jira' && (
            <div className="space-y-3">
              <div>
                <label className="label">Título (Summary)</label>
                <input
                  className="input w-full"
                  value={jiraTitle}
                  onChange={(e) => setJiraTitle(e.target.value)}
                  placeholder="Título do issue"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Tipo de Issue</label>
                  <select
                    className="input w-full"
                    value={jiraIssueType}
                    onChange={(e) => setJiraIssueType(e.target.value)}
                  >
                    {ISSUE_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Severidade → Priority</label>
                  <select
                    className="input w-full"
                    value={jiraSeverity}
                    onChange={(e) => setJiraSeverity(e.target.value)}
                  >
                    {SEVERITY_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s || '— padrão —'}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Descrição</label>
                <textarea
                  className="input w-full font-mono text-xs resize-none"
                  rows={6}
                  value={jiraContent}
                  onChange={(e) => setJiraContent(e.target.value)}
                  placeholder="Descrição do issue..."
                />
              </div>
            </div>
          )}

          {/* Slack tab */}
          {activeTab === 'slack' && (
            <div className="space-y-3">
              <div>
                <label className="label">Título</label>
                <input
                  className="input w-full"
                  value={slackTitle}
                  onChange={(e) => setSlackTitle(e.target.value)}
                  placeholder="Título da mensagem"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Severidade</label>
                  <select
                    className="input w-full"
                    value={slackSeverity}
                    onChange={(e) => setSlackSeverity(e.target.value)}
                  >
                    {SEVERITY_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s || '— nenhuma —'}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Target</label>
                  <input
                    className="input w-full"
                    value={slackTarget}
                    onChange={(e) => setSlackTarget(e.target.value)}
                    placeholder="ex: example.com"
                  />
                </div>
              </div>
              <div>
                <label className="label">Conteúdo</label>
                <textarea
                  className="input w-full font-mono text-xs resize-none"
                  rows={6}
                  value={slackContent}
                  onChange={(e) => setSlackContent(e.target.value)}
                  placeholder="Mensagem a enviar..."
                />
              </div>
            </div>
          )}

          {/* Success state */}
          {successData && (
            <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3">
              <Check size={14} className="text-green-400 flex-shrink-0" />
              <span className="text-green-400 text-sm flex-1">Exportado com sucesso!</span>
              {successData.url && (
                <a
                  href={successData.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-cyber-accent hover:underline"
                >
                  {successData.label}
                  <ExternalLink size={12} />
                </a>
              )}
              {!successData.url && (
                <span className="text-xs text-slate-400">{successData.label}</span>
              )}
            </div>
          )}

          {/* Error state */}
          {errorMsg && (
            <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
              <AlertTriangle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
              <span className="text-red-400 text-sm">{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-cyber-border shrink-0 flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost text-sm">
            Cancelar
          </button>
          <button
            onClick={handleExport}
            disabled={submitting || (!loadingStatus && !configured[activeTab])}
            className="btn-primary text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Send size={14} />
            )}
            {submitting ? 'Exportando...' : 'Exportar'}
          </button>
        </div>
      </div>
    </div>
  );
}
