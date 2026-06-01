import { useState } from 'react'
import { Search, Loader2, ExternalLink, Plus, AlertTriangle, Shield } from 'lucide-react'

const NVD_BASE = 'https://services.nvd.nist.gov/rest/json/cves/2.0'

const CVSS_COLOR = (score) => {
  if (!score) return 'text-slate-500'
  const n = parseFloat(score)
  if (n >= 9.0) return 'text-red-400'
  if (n >= 7.0) return 'text-orange-400'
  if (n >= 4.0) return 'text-yellow-400'
  if (n > 0)   return 'text-blue-400'
  return 'text-slate-500'
}

const SEV_CLS = {
  CRITICAL: 'text-red-400 bg-red-500/10 border-red-500/20',
  HIGH:     'text-orange-400 bg-orange-500/10 border-orange-500/20',
  MEDIUM:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  LOW:      'text-blue-400 bg-blue-500/10 border-blue-500/20',
  NONE:     'text-slate-400 bg-slate-500/10 border-slate-500/20',
}

function cvssFromVuln(vuln) {
  const metrics = vuln?.metrics
  // Try v3.1 first, then v3.0, then v2
  for (const key of ['cvssMetricV31', 'cvssMetricV30', 'cvssMetricV2']) {
    const arr = metrics?.[key]
    if (arr?.length) {
      const m = arr[0]
      return {
        score: m.cvssData?.baseScore ?? m.baseScore,
        severity: m.cvssData?.baseSeverity ?? m.baseSeverity ?? '',
        vector: m.cvssData?.vectorString ?? '',
        version: key.replace('cvssMetricV', 'v').replace('30','3.0').replace('31','3.1').replace('V2','v2'),
      }
    }
  }
  return null
}

function CveCard({ vuln, onUse }) {
  const [expanded, setExpanded] = useState(false)
  const id = vuln.id ?? vuln.cve?.id
  const desc = (vuln.descriptions ?? vuln.cve?.descriptions ?? []).find(d => d.lang === 'en')?.value ?? '—'
  const pub = vuln.published ?? vuln.cve?.published ?? ''
  const cvss = cvssFromVuln(vuln.metrics ? vuln : vuln.cve)
  const refs = (vuln.references ?? vuln.cve?.references ?? []).slice(0, 3)

  return (
    <div className="card p-3 space-y-2">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-medium text-cyber-accent">{id}</span>
            {cvss && (
              <>
                <span className={`text-xs font-bold ${CVSS_COLOR(cvss.score)}`}>{cvss.score}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${SEV_CLS[cvss.severity?.toUpperCase()] || SEV_CLS.NONE}`}>
                  {cvss.severity || 'N/A'}
                </span>
                <span className="text-[10px] text-slate-600">{cvss.version}</span>
              </>
            )}
            {pub && <span className="text-[10px] text-slate-600 ml-auto">{pub.slice(0, 10)}</span>}
          </div>
          <p className={`text-xs text-slate-400 mt-1 ${expanded ? '' : 'line-clamp-2'}`}>{desc}</p>
          {desc.length > 120 && (
            <button onClick={() => setExpanded(o => !o)} className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors mt-0.5">
              {expanded ? 'Ver menos' : 'Ver mais'}
            </button>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <a
            href={`https://nvd.nist.gov/vuln/detail/${id}`}
            target="_blank" rel="noopener noreferrer"
            className="btn-ghost p-1.5" title="Ver no NVD"
          >
            <ExternalLink size={12} />
          </a>
          <button onClick={() => onUse({ id, desc, cvss })} className="btn-primary text-xs py-1 px-2 flex items-center gap-1" title="Usar como base de finding">
            <Plus size={11} /> Finding
          </button>
        </div>
      </div>
      {expanded && refs.length > 0 && (
        <div className="text-[10px] text-slate-600 space-y-0.5 pl-2 border-l border-cyber-border">
          {refs.map((r, i) => (
            <a key={i} href={r.url} target="_blank" rel="noopener noreferrer" className="block hover:text-cyan-400 truncate">{r.url}</a>
          ))}
        </div>
      )}
    </div>
  )
}

export default function CveSearch() {
  const [query, setQuery]   = useState('')
  const [mode, setMode]     = useState('keyword')   // 'keyword' | 'id'
  const [loading, setLoading] = useState(false)
  const [vulns, setVulns]   = useState([])
  const [total, setTotal]   = useState(0)
  const [error, setError]   = useState('')
  const [toast, setToast]   = useState('')

  async function search() {
    const q = query.trim()
    if (!q) return
    setLoading(true); setError(''); setVulns([])
    try {
      const params = new URLSearchParams({ resultsPerPage: '15', startIndex: '0' })
      if (mode === 'id') {
        params.set('cveId', q)
      } else {
        params.set('keywordSearch', q)
      }
      const res = await fetch(`${NVD_BASE}?${params}`, {
        headers: { Accept: 'application/json' }
      })
      if (!res.ok) throw new Error(`NVD API: HTTP ${res.status}`)
      const data = await res.json()
      const items = data.vulnerabilities ?? []
      setVulns(items.map(v => v.cve ?? v))
      setTotal(data.totalResults ?? items.length)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function useAsFinding({ id, desc, cvss }) {
    const sevMap = { CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low' }
    const pending = {
      title: id,
      severity: sevMap[cvss?.severity?.toUpperCase()] || 'medium',
      vulnType: 'CVE Exploitation',
      description: desc,
      cves: [id],
      cvss: cvss?.score ? String(cvss.score) : '',
      references: `https://nvd.nist.gov/vuln/detail/${id}`,
    }
    localStorage.setItem('pa::template_pending', JSON.stringify(pending))
    setToast(`${id} → pronto! Abra Findings > Novo finding e clique em "Carregar template".`)
    setTimeout(() => setToast(''), 5000)
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="card p-3 border-green-500/30 bg-green-500/5 text-green-400 text-xs flex items-center gap-2">
          <Shield size={12} /> {toast}
        </div>
      )}

      {/* Search bar */}
      <div className="flex gap-2">
        <div className="flex gap-1 shrink-0">
          {[
            { id: 'keyword', label: 'Palavra-chave' },
            { id: 'id',      label: 'CVE ID' },
          ].map(m => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`text-xs px-2 py-1.5 rounded border transition-colors ${mode === m.id ? 'border-cyber-accent/50 text-cyber-accent bg-cyber-accent/10' : 'border-cyber-border text-slate-500 hover:text-slate-300'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <input
          className="input flex-1 font-mono text-sm"
          placeholder={mode === 'id' ? 'CVE-2024-12345' : 'log4j, apache, deserialization…'}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && search()}
        />
        <button
          onClick={search}
          disabled={loading || !query.trim()}
          className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          {loading ? 'Buscando…' : 'Buscar NVD'}
        </button>
      </div>

      {error && (
        <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm flex items-center gap-2">
          <AlertTriangle size={13} /> {error}
          {error.includes('429') && <span className="text-slate-500">— NVD rate limit: aguarde ~30s e tente novamente</span>}
        </div>
      )}

      {total > 0 && (
        <div className="text-xs text-slate-500">
          {total} resultado{total !== 1 ? 's' : ''} encontrado{total !== 1 ? 's' : ''} · mostrando {vulns.length}
        </div>
      )}

      <div className="space-y-2">
        {vulns.map(v => (
          <CveCard key={v.id} vuln={v} onUse={useAsFinding} />
        ))}
      </div>
    </div>
  )
}
