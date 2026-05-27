import { useMemo, useState, useCallback, useEffect } from 'react'
import { Zap, Search, AlertTriangle, Sparkles, X, Loader2 } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { PAYLOAD_CATEGORIES, PAYLOAD_DOMAINS } from '../data/payloads.js'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { api } from '../lib/api.js'

const DOMAIN_COLORS = {
  web:      'bg-cyan-400/10 text-cyan-400 border-cyan-400/20',
  api:      'bg-purple-400/10 text-purple-400 border-purple-400/20',
  mobile:   'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
  network:  'bg-blue-400/10 text-blue-400 border-blue-400/20',
  hardware: 'bg-yellow-400/10 text-yellow-400 border-yellow-400/20',
  llm:      'bg-pink-400/10 text-pink-400 border-pink-400/20',
  cloud:    'bg-sky-400/10 text-sky-400 border-sky-400/20',
}

const DOMAIN_FILTER_COLORS = {
  web:      'bg-cyan-400/20 text-cyan-400 border-cyan-400/30',
  api:      'bg-purple-400/20 text-purple-400 border-purple-400/30',
  mobile:   'bg-emerald-400/20 text-emerald-400 border-emerald-400/30',
  network:  'bg-blue-400/20 text-blue-400 border-blue-400/30',
  hardware: 'bg-yellow-400/20 text-yellow-400 border-yellow-400/30',
  llm:      'bg-pink-400/20 text-pink-400 border-pink-400/30',
  cloud:    'bg-sky-400/20 text-sky-400 border-sky-400/30',
  all:      'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/30',
}

function MutatePanel({ payload, onClose }) {
  const [variations, setVariations] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copiedIdx, setCopiedIdx] = useState(null)

  const mutate = useCallback(async () => {
    setLoading(true)
    setError('')
    setVariations([])
    try {
      const prompt = `You are a penetration testing assistant. Generate exactly 5 bypass/evasion variations of this payload, each on its own line, no explanations, no numbering, just the raw payloads:\n\n${payload}`
      const res = await api.aiChat([{ role: 'user', content: prompt }])
      const text = res?.message || res?.content || ''
      const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.match(/^\d+[\.\)]/))
      setVariations(lines.slice(0, 8))
    } catch (e) {
      setError(e.message || 'AI unavailable')
    } finally {
      setLoading(false)
    }
  }, [payload])

  useEffect(() => { mutate() }, [])

  function copy(val, idx) {
    navigator.clipboard.writeText(val).catch(() => {})
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 1500)
  }

  return (
    <div className="mt-3 rounded-md border border-purple-500/30 bg-purple-900/10 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
          <Sparkles size={13} />
          Variações AI
        </div>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
          <X size={14} />
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
          <Loader2 size={13} className="animate-spin" />
          Gerando variações…
        </div>
      )}

      {error && !loading && (
        <div className="text-xs text-red-400 py-1">{error} — configure o AI em Configurações.</div>
      )}

      {!loading && variations.length > 0 && (
        <div className="space-y-1">
          {variations.map((v, idx) => (
            <div key={idx} className="flex items-center gap-2 group">
              <pre className="code-block flex-1 text-[11px] whitespace-pre-wrap break-all py-1 px-2">{v}</pre>
              <button
                onClick={() => copy(v, idx)}
                className="shrink-0 text-slate-500 hover:text-cyber-accent transition-colors text-[10px]"
              >
                {copiedIdx === idx ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
          ))}
          <button onClick={mutate} className="mt-1 text-[10px] text-purple-400 hover:text-purple-300 transition-colors">
            ↻ Regenerar
          </button>
        </div>
      )}

      {!loading && variations.length === 0 && !error && (
        <div className="text-xs text-slate-500 py-1">Nenhuma variação gerada.</div>
      )}
    </div>
  )
}

export default function Payloads() {
  const [activeId, setActiveId] = useLocalStorage('pa::payloads::active', PAYLOAD_CATEGORIES[0].id)
  const [domainFilter, setDomainFilter] = useLocalStorage('pa::payloads::domain', 'all')
  const [query, setQuery] = useState('')
  const [mutatingIdx, setMutatingIdx] = useState(null)

  const filteredCategories = useMemo(
    () => domainFilter === 'all' ? PAYLOAD_CATEGORIES : PAYLOAD_CATEGORIES.filter((c) => c.domain === domainFilter),
    [domainFilter]
  )

  const active = useMemo(
    () => PAYLOAD_CATEGORIES.find((c) => c.id === activeId) || filteredCategories[0] || PAYLOAD_CATEGORIES[0],
    [activeId, filteredCategories]
  )

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return active.items
    return active.items.filter((it) =>
      it.name.toLowerCase().includes(q) || it.value.toLowerCase().includes(q)
    )
  }, [active, query])

  function handleDomainChange(domainId) {
    setDomainFilter(domainId)
    const cats = domainId === 'all' ? PAYLOAD_CATEGORIES : PAYLOAD_CATEGORIES.filter((c) => c.domain === domainId)
    if (cats.length > 0 && !cats.find((c) => c.id === activeId)) {
      setActiveId(cats[0].id)
    }
  }

  return (
    <>
      <PageHeader
        icon={Zap}
        title="Biblioteca de Payloads"
        subtitle="Web, API, Mobile, Network, Hardware, LLM e Cloud — use somente em alvos autorizados"
      />

      <div className="rounded-md border border-yellow-700/40 bg-yellow-900/10 p-3 mb-4 flex items-start gap-2 text-xs text-yellow-200">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <div>
          <strong>Uso ético:</strong> estes payloads são para testes em ambientes próprios ou com autorização
          explícita (programas de bug bounty, contratos de pentest). Substitua endpoints de collaborator/callback
          pelos seus (Burp Collaborator, interactsh, webhook.site, etc).
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-3">
          <div className="card p-3">
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">Domínio</div>
            <div className="flex flex-wrap gap-1">
              {PAYLOAD_DOMAINS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => handleDomainChange(d.id)}
                  className={`px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                    domainFilter === d.id
                      ? (DOMAIN_FILTER_COLORS[d.id] || 'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/30')
                      : 'border-cyber-border text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-2">
            {filteredCategories.length === 0 ? (
              <div className="text-xs text-slate-500 p-3">Nenhuma categoria neste domínio.</div>
            ) : filteredCategories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={
                  'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                  (c.id === activeId
                    ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30'
                    : 'text-slate-300 hover:bg-cyber-card border border-transparent')
                }
              >
                <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                  <div className="font-medium text-xs">{c.title}</div>
                  <span className={`px-1.5 py-0 rounded border text-[9px] font-medium leading-4 ${DOMAIN_COLORS[c.domain] || ''}`}>
                    {c.domain}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">{c.items.length} payloads{c.cwe ? ` · ${c.cwe}` : ''}</div>
              </button>
            ))}
          </div>
        </aside>

        <section className="lg:col-span-3 space-y-3">
          <div className="card p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="font-semibold text-slate-100">{active.title}</h2>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${DOMAIN_COLORS[active.domain] || ''}`}>
                    {active.domain}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{active.description}</p>
                {active.cwe && <span className="chip mt-2 inline-flex">{active.cwe}</span>}
              </div>
              <div className="relative w-60 shrink-0">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input className="input pl-8 text-sm" placeholder="Filtrar payloads..." value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="card p-6 text-center text-sm text-slate-400">Nenhum payload corresponde ao filtro.</div>
          ) : (
            items.map((it, i) => (
              <div key={i} className="card p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-medium text-slate-200">{it.name}</div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setMutatingIdx(mutatingIdx === i ? null : i)}
                      title="Mutate with AI"
                      className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                        mutatingIdx === i
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'text-slate-500 border-cyber-border hover:text-purple-300 hover:border-purple-500/40'
                      }`}
                    >
                      <Sparkles size={11} />
                      AI
                    </button>
                    <CopyButton value={it.value} />
                  </div>
                </div>
                <pre className="code-block whitespace-pre-wrap break-all">{it.value}</pre>
                {mutatingIdx === i && (
                  <MutatePanel payload={it.value} onClose={() => setMutatingIdx(null)} />
                )}
              </div>
            ))
          )}
        </section>
      </div>
    </>
  )
}
