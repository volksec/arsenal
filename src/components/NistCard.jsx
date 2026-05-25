import { useEffect, useState, useCallback } from 'react'
import {
  ExternalLink, Copy, CheckCheck, ChevronDown, ChevronUp,
  Loader2, AlertTriangle, Shield, Calendar, RefreshCw, X, Bug
} from 'lucide-react'
import { fetchCVE } from '../lib/nistApi.js'
import { fetchEPSS, fetchCISAKEV, isCISAKEV } from '../lib/epssApi.js'
import { copyToClipboard } from '../lib/utils.js'

// ── Severity styling map ──────────────────────────────────────────────────────

const SEVERITY_STYLES = {
  CRITICAL: 'bg-red-700/20 text-red-400 border border-red-700/40',
  HIGH:     'bg-orange-700/20 text-orange-400 border border-orange-700/40',
  MEDIUM:   'bg-yellow-700/20 text-yellow-300 border border-yellow-700/40',
  LOW:      'bg-blue-700/20 text-blue-300 border border-blue-700/40',
  INFO:     'bg-slate-700/30 text-slate-300 border border-slate-600/40',
}

function severityStyle(sev) {
  return SEVERITY_STYLES[(sev || '').toUpperCase()] || SEVERITY_STYLES.INFO
}

function scoreColor(score) {
  if (score === null || score === undefined) return 'text-slate-400'
  if (score >= 9.0) return 'text-red-400'
  if (score >= 7.0) return 'text-orange-400'
  if (score >= 4.0) return 'text-yellow-300'
  if (score > 0)    return 'text-blue-300'
  return 'text-slate-400'
}

function fmtDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit', month: 'short', year: 'numeric'
    })
  } catch {
    return iso
  }
}

// ── EPSS badge styling ────────────────────────────────────────────────────────

function epssStyle(epss) {
  if (epss > 0.5)  return 'bg-red-700/20 text-red-400 border border-red-700/40'
  if (epss > 0.10) return 'bg-orange-700/20 text-orange-400 border border-orange-700/40'
  if (epss > 0.01) return 'bg-yellow-700/20 text-yellow-300 border border-yellow-700/40'
  return 'bg-slate-700/30 text-slate-400 border border-slate-600/40'
}

// ── CopyButton (inline) ────────────────────────────────────────────────────────

function CopyBtn({ text, className = '' }) {
  const [copied, setCopied] = useState(false)
  function handle() {
    copyToClipboard(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }
  return (
    <button
      onClick={handle}
      title="Copiar"
      className={'btn-ghost p-1 text-slate-500 hover:text-cyber-accent ' + className}
    >
      {copied ? <CheckCheck size={12} className="text-cyber-accent" /> : <Copy size={12} />}
    </button>
  )
}

// ── Main NistCard component ────────────────────────────────────────────────────

export default function NistCard({ cveId, onClose }) {
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [showAllRefs, setShowAllRefs] = useState(false)

  // EPSS + CISA KEV state
  const [epssData, setEpssData]   = useState(null)   // { epss, percentile } | null
  const [epssLoading, setEpssLoading] = useState(false)
  const [kevData, setKevData]     = useState(null)   // full KEV catalog | null

  const load = useCallback(async (id) => {
    if (!id) return
    setState({ loading: true, data: null, error: null })
    const result = await fetchCVE(id)
    if (result?.error) {
      setState({ loading: false, data: null, error: result.error })
    } else {
      setState({ loading: false, data: result, error: null })
    }
  }, [])

  const loadEpssKev = useCallback(async (id) => {
    if (!id) return
    setEpssData(null)
    setKevData(null)
    setEpssLoading(true)
    const [epssResult, kevResult] = await Promise.allSettled([
      fetchEPSS(id),
      fetchCISAKEV(),
    ])
    setEpssLoading(false)
    if (epssResult.status === 'fulfilled') setEpssData(epssResult.value)
    if (kevResult.status === 'fulfilled')  setKevData(kevResult.value)
  }, [])

  useEffect(() => {
    load(cveId)
    loadEpssKev(cveId)
    setShowAllRefs(false)
  }, [cveId, load, loadEpssKev])

  const { loading, data, error } = state

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="card p-4 flex items-center gap-3 text-slate-400">
        <Loader2 size={16} className="animate-spin text-cyber-accent" />
        <span className="text-sm">Consultando NIST NVD...</span>
      </div>
    )
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="card p-4 border-red-700/40 bg-red-900/10">
        <div className="flex items-start gap-2">
          <AlertTriangle size={15} className="text-red-400 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-red-300 font-medium">{cveId}</p>
            <p className="text-xs text-red-400/80 mt-0.5">{error}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => load(cveId)} className="btn-ghost p-1 text-slate-500 hover:text-cyber-accent" title="Tentar novamente">
              <RefreshCw size={12} />
            </button>
            {onClose && (
              <button onClick={onClose} className="btn-ghost p-1 text-slate-500 hover:text-red-400">
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (!data) return null

  // Choose best score to display
  const score      = data.cvssV3Score    ?? data.cvssV2Score    ?? null
  const severity   = data.cvssV3Severity ?? data.cvssV2Severity ?? null
  const vector     = data.cvssV3Vector   ?? data.cvssV2Vector   ?? null
  const scoreLabel = score !== null ? score.toFixed(1) : '—'

  const refs        = data.references ?? []
  const visibleRefs = showAllRefs ? refs : refs.slice(0, 5)

  return (
    <div className="card border-cyber-border/60 overflow-hidden fade-in">
      {/* ── Header ── */}
      <div className="flex items-start gap-3 px-4 pt-4 pb-3 border-b border-cyber-border">
        <Shield size={16} className="text-cyber-accent mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-bold text-cyber-accent text-sm tracking-wide">{data.id}</span>
            {severity && (
              <span className={'badge text-xs ' + severityStyle(severity)}>{severity}</span>
            )}
            {score !== null && (
              <span className={'font-mono font-bold text-base ' + scoreColor(score)}>
                {scoreLabel}
              </span>
            )}
            {data.status && (
              <span className="badge bg-slate-700/30 text-slate-400 border border-slate-600/40 text-xs">
                {data.status}
              </span>
            )}

            {/* EPSS badge */}
            {epssLoading && (
              <Loader2 size={11} className="animate-spin text-slate-500" />
            )}
            {!epssLoading && epssData !== null && (
              <span
                className={'badge text-xs ' + epssStyle(epssData.epss)}
                title="Probabilidade de exploração nos próximos 30 dias (FIRST.org)"
              >
                EPSS: {(epssData.epss * 100).toFixed(2)}%
              </span>
            )}

            {/* CISA KEV badge */}
            {kevData !== null && isCISAKEV(kevData, data.id) && (
              <span
                className="badge text-xs bg-red-700/20 text-red-400 border border-red-700/40"
                title="Listado na CISA Known Exploited Vulnerabilities Catalog"
              >
                ⚠ CISA KEV
              </span>
            )}
          </div>

          {/* EPSS percentile sub-line */}
          {!epssLoading && epssData !== null && (
            <div className="mt-0.5 text-[10px] text-slate-500">
              Percentil: {(epssData.percentile * 100).toFixed(0)}º
            </div>
          )}

          <div className="flex items-center gap-4 mt-1 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Calendar size={10} />
              Pub: {fmtDate(data.published)}
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={10} />
              Mod: {fmtDate(data.lastModified)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => load(cveId)}
            className="btn-ghost p-1 text-slate-500 hover:text-cyber-accent"
            title="Atualizar dados"
          >
            <RefreshCw size={12} />
          </button>
          {onClose && (
            <button onClick={onClose} className="btn-ghost p-1 text-slate-500 hover:text-red-400">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* ── Description ── */}
        {data.description && (
          <div>
            <p className="label">Descrição</p>
            <p className="text-xs text-slate-300 leading-relaxed">{data.description}</p>
          </div>
        )}

        {/* ── CVSS Vector ── */}
        {vector && (
          <div>
            <p className="label">Vetor CVSS</p>
            <div className="flex items-center gap-1">
              <code className="font-mono text-xs text-cyber-accent/80 bg-cyber-bg border border-cyber-border rounded px-2 py-1 flex-1 break-all">
                {vector}
              </code>
              <CopyBtn text={vector} />
            </div>
          </div>
        )}

        {/* ── CWEs ── */}
        {data.cwes?.length > 0 && (
          <div>
            <p className="label">CWEs</p>
            <div className="flex flex-wrap gap-1.5">
              {data.cwes.map(cwe => (
                <span key={cwe} className="chip font-mono text-xs text-cyber-accent2/80 border-cyber-accent2/20">
                  {cwe}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* ── References ── */}
        {refs.length > 0 && (
          <div>
            <p className="label">Referências ({refs.length})</p>
            <ul className="space-y-1">
              {visibleRefs.map((ref, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <ExternalLink size={10} className="text-slate-500 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-cyber-accent/70 hover:text-cyber-accent truncate block"
                      title={ref.url}
                    >
                      {ref.url}
                    </a>
                    {ref.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {ref.tags.map(t => (
                          <span key={t} className="text-[10px] text-slate-500 bg-cyber-panel rounded px-1">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {refs.length > 5 && (
              <button
                onClick={() => setShowAllRefs(v => !v)}
                className="mt-2 text-xs text-cyber-accent/60 hover:text-cyber-accent flex items-center gap-1"
              >
                {showAllRefs
                  ? <><ChevronUp size={12} /> Mostrar menos</>
                  : <><ChevronDown size={12} /> Mostrar mais {refs.length - 5} referências</>
                }
              </button>
            )}
          </div>
        )}

        {/* ── Footer links ── */}
        <div className="pt-1 border-t border-cyber-border/50 flex items-center flex-wrap gap-1">
          <a
            href={`https://nvd.nist.gov/vuln/detail/${data.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost text-xs gap-1.5 text-cyber-accent/70 hover:text-cyber-accent px-2 py-1"
          >
            <ExternalLink size={12} /> Ver no NIST NVD
          </a>
          <a
            href={`https://www.exploit-db.com/search?cve=${data.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost text-xs gap-1.5 text-orange-400/70 hover:text-orange-400 px-2 py-1"
            title="Buscar exploits no Exploit-DB"
          >
            <Bug size={12} /> ExploitDB
          </a>
        </div>
      </div>
    </div>
  )
}
