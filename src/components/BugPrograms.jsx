import { useState, useEffect } from 'react';
import {
  Target, ExternalLink, Loader2, AlertTriangle,
  RefreshCw, DollarSign, CheckCircle, XCircle,
} from 'lucide-react';

const BASE_URL =
  typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:5000'
    : '';

function getToken() {
  return localStorage.getItem('pa::auth::token');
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

function StatusDot({ active, label }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`inline-block w-2.5 h-2.5 rounded-full ${
          active ? 'bg-green-400' : 'bg-slate-600'
        }`}
      />
      <span className={`text-xs font-medium ${active ? 'text-green-400' : 'text-slate-500'}`}>
        {label}
      </span>
    </div>
  );
}

function SubmissionBadge({ state }) {
  const open = state === 'open';
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${
        open
          ? 'bg-green-500/15 text-green-400 border border-green-500/25'
          : 'bg-slate-700/50 text-slate-400 border border-slate-600/30'
      }`}
    >
      {open ? <CheckCircle size={10} /> : <XCircle size={10} />}
      {state || 'unknown'}
    </span>
  );
}

function H1ProgramCard({ program }) {
  return (
    <div className="card border border-cyber-border p-4 space-y-3 hover:border-cyber-accent/40 transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate">{program.name || program.handle}</p>
          <p className="text-xs text-slate-500 font-mono">@{program.handle}</p>
        </div>
        <a
          href={program.policy_url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 btn-ghost p-1 hover:text-cyber-accent"
          title="Ver programa"
        >
          <ExternalLink size={13} />
        </a>
      </div>

      <div className="flex items-center justify-between">
        <SubmissionBadge state={program.submission_state} />
        {program.offers_bounties && (
          <div className="flex items-center gap-1 text-xs text-yellow-400">
            <DollarSign size={11} />
            <span>
              {program.min_bounty != null ? `$${program.min_bounty}` : '—'}
              {' — '}
              {program.max_bounty != null ? `$${program.max_bounty}` : '—'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function BugcrowdProgramCard({ program }) {
  const url =
    program.program_url ||
    (program.code ? `https://bugcrowd.com/${program.code}` : '#');

  return (
    <div className="card border border-cyber-border p-4 space-y-3 hover:border-cyber-accent/40 transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate">{program.name}</p>
          {program.code && (
            <p className="text-xs text-slate-500 font-mono">{program.code}</p>
          )}
        </div>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 btn-ghost p-1 hover:text-cyber-accent"
          title="Ver programa"
        >
          <ExternalLink size={13} />
        </a>
      </div>

      {program.reward_range && (
        <div className="flex items-center gap-1 text-xs text-yellow-400">
          <DollarSign size={11} />
          <span>{program.reward_range}</span>
        </div>
      )}

      {program.started_accepting_at && (
        <p className="text-xs text-slate-500">
          Ativo desde:{' '}
          {new Date(program.started_accepting_at).toLocaleDateString('pt-BR')}
        </p>
      )}
    </div>
  );
}

const TABS = ['HackerOne', 'Bugcrowd'];

export default function BugPrograms() {
  const [activeTab, setActiveTab] = useState('HackerOne');
  const [integStatus, setIntegStatus] = useState({ hackerone: false, bugcrowd: false });

  const [h1Programs,  setH1Programs]  = useState([]);
  const [bcPrograms,  setBcPrograms]  = useState([]);

  const [h1Loading,   setH1Loading]   = useState(false);
  const [bcLoading,   setBcLoading]   = useState(false);
  const [h1Error,     setH1Error]     = useState('');
  const [bcError,     setBcError]     = useState('');
  const [h1Loaded,    setH1Loaded]    = useState(false);
  const [bcLoaded,    setBcLoaded]    = useState(false);

  useEffect(() => {
    apiGet('/api/programs/status')
      .then(setIntegStatus)
      .catch(() => {});
  }, []);

  async function loadH1() {
    setH1Loading(true);
    setH1Error('');
    try {
      const data = await apiGet('/api/programs/hackerone');
      setH1Programs(Array.isArray(data) ? data : []);
      setH1Loaded(true);
    } catch (err) {
      setH1Error(err.message || 'Erro ao carregar programas HackerOne.');
    } finally {
      setH1Loading(false);
    }
  }

  async function loadBugcrowd() {
    setBcLoading(true);
    setBcError('');
    try {
      const data = await apiGet('/api/programs/bugcrowd');
      setBcPrograms(Array.isArray(data) ? data : []);
      setBcLoaded(true);
    } catch (err) {
      setBcError(err.message || 'Erro ao carregar programas Bugcrowd.');
    } finally {
      setBcLoading(false);
    }
  }

  const isH1NotConfigured = h1Error.includes('503') || h1Error.toLowerCase().includes('não configurad');
  const isBcNotConfigured = bcError.includes('503') || bcError.toLowerCase().includes('não configurad');

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Target className="w-6 h-6 text-cyber-accent" />
          <h1 className="text-xl font-bold text-slate-100">Bug Bounty Programs</h1>
        </div>

        {/* Status row */}
        <div className="flex items-center gap-4">
          <StatusDot active={integStatus.hackerone} label="HackerOne" />
          <StatusDot active={integStatus.bugcrowd}  label="Bugcrowd" />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-cyber-border">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors ${
              activeTab === tab
                ? 'text-cyber-accent border-b-2 border-cyber-accent'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* HackerOne tab */}
      {activeTab === 'HackerOne' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button
              onClick={loadH1}
              disabled={h1Loading}
              className="btn-primary text-sm flex items-center gap-2 disabled:opacity-50"
            >
              {h1Loading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {h1Loaded ? 'Recarregar programas' : 'Carregar programas'}
            </button>
            {h1Loaded && !h1Loading && (
              <span className="text-xs text-slate-500">{h1Programs.length} programas</span>
            )}
          </div>

          {h1Loading && (
            <div className="flex items-center gap-2 text-slate-400 py-8 justify-center">
              <Loader2 size={18} className="animate-spin" />
              <span className="text-sm">Carregando programas HackerOne...</span>
            </div>
          )}

          {h1Error && !h1Loading && (
            <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
              <AlertTriangle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-red-400 text-sm">{h1Error}</span>
                {isH1NotConfigured && (
                  <p className="text-xs text-slate-400">
                    Configure as chaves API em Settings &gt; Bug Programs.
                  </p>
                )}
              </div>
            </div>
          )}

          {!h1Loading && !h1Error && h1Loaded && h1Programs.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              <Target size={32} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">Nenhum programa encontrado.</p>
            </div>
          )}

          {!h1Loading && !h1Error && h1Programs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {h1Programs.map((p) => (
                <H1ProgramCard key={p.handle} program={p} />
              ))}
            </div>
          )}

          {!h1Loading && !h1Error && !h1Loaded && (
            <div className="text-center py-12 text-slate-600">
              <Target size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Clique em "Carregar programas" para buscar.</p>
            </div>
          )}
        </div>
      )}

      {/* Bugcrowd tab */}
      {activeTab === 'Bugcrowd' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <button
              onClick={loadBugcrowd}
              disabled={bcLoading}
              className="btn-primary text-sm flex items-center gap-2 disabled:opacity-50"
            >
              {bcLoading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {bcLoaded ? 'Recarregar programas' : 'Carregar programas'}
            </button>
            {bcLoaded && !bcLoading && (
              <span className="text-xs text-slate-500">{bcPrograms.length} programas</span>
            )}
          </div>

          {bcLoading && (
            <div className="flex items-center gap-2 text-slate-400 py-8 justify-center">
              <Loader2 size={18} className="animate-spin" />
              <span className="text-sm">Carregando programas Bugcrowd...</span>
            </div>
          )}

          {bcError && !bcLoading && (
            <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
              <AlertTriangle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-red-400 text-sm">{bcError}</span>
                {isBcNotConfigured && (
                  <p className="text-xs text-slate-400">
                    Configure as chaves API em Settings &gt; Bug Programs.
                  </p>
                )}
              </div>
            </div>
          )}

          {!bcLoading && !bcError && bcLoaded && bcPrograms.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              <Target size={32} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">Nenhum programa encontrado.</p>
            </div>
          )}

          {!bcLoading && !bcError && bcPrograms.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {bcPrograms.map((p, i) => (
                <BugcrowdProgramCard key={p.code || i} program={p} />
              ))}
            </div>
          )}

          {!bcLoading && !bcError && !bcLoaded && (
            <div className="text-center py-12 text-slate-600">
              <Target size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Clique em "Carregar programas" para buscar.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
