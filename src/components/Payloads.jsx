import { useMemo, useState } from 'react'
import { Zap, Search, AlertTriangle } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { PAYLOAD_CATEGORIES } from '../data/payloads.js'

export default function Payloads() {
  const [activeId, setActiveId] = useState(PAYLOAD_CATEGORIES[0].id)
  const [query, setQuery] = useState('')

  const active = useMemo(
    () => PAYLOAD_CATEGORIES.find((c) => c.id === activeId) || PAYLOAD_CATEGORIES[0],
    [activeId]
  )

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return active.items
    return active.items.filter((it) =>
      it.name.toLowerCase().includes(q) || it.value.toLowerCase().includes(q)
    )
  }, [active, query])

  return (
    <>
      <PageHeader
        icon={Zap}
        title="Biblioteca de Payloads"
        subtitle="Coleção curada para detecção e exploração — use somente em alvos autorizados"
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
        <aside className="lg:col-span-1 space-y-1">
          {PAYLOAD_CATEGORIES.map((c) => (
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
              <div className="font-medium">{c.title}</div>
              <div className="text-[10px] text-slate-500">{c.items.length} payloads {c.cwe ? `· ${c.cwe}` : ''}</div>
            </button>
          ))}
        </aside>

        <section className="lg:col-span-3 space-y-3">
          <div className="card p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 className="font-semibold text-slate-100">{active.title}</h2>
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
                  <CopyButton value={it.value} />
                </div>
                <pre className="code-block whitespace-pre-wrap break-all">{it.value}</pre>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  )
}
