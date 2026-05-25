import { useMemo, useState } from 'react'
import { Terminal, Settings2 } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { RECON_VARIABLES, RECON_GROUPS } from '../data/reconCommands.js'

function applyVars(cmd, vars) {
  return cmd.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] || `{{${k}}}`)
}

export default function ReconCommands() {
  const defaults = useMemo(() => {
    const out = {}
    RECON_VARIABLES.forEach((v) => { out[v.id] = v.default })
    return out
  }, [])
  const [vars, setVars] = useLocalStorage('pa::recon::vars', defaults)
  const [activeGroup, setActiveGroup] = useState(RECON_GROUPS[0].id)

  const group = RECON_GROUPS.find((g) => g.id === activeGroup) || RECON_GROUPS[0]

  return (
    <>
      <PageHeader
        icon={Terminal}
        title="Recon Commands"
        subtitle="Comandos parametrizáveis — preencha as variáveis uma vez e use em todos"
      />

      <div className="card p-4 mb-4">
        <div className="flex items-center gap-2 mb-3 text-slate-300 text-sm font-medium">
          <Settings2 size={15} /> Variáveis
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {RECON_VARIABLES.map((v) => (
            <div key={v.id}>
              <label className="label">{v.label} <span className="text-slate-600 normal-case">{`{{${v.id}}}`}</span></label>
              <input
                className="input font-mono text-sm"
                value={vars[v.id] || ''}
                onChange={(e) => setVars({ ...vars, [v.id]: e.target.value })}
                placeholder={v.placeholder}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-1">
          {RECON_GROUPS.map((g) => (
            <button
              key={g.id}
              onClick={() => setActiveGroup(g.id)}
              className={
                'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                (g.id === activeGroup
                  ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30'
                  : 'text-slate-300 hover:bg-cyber-card border border-transparent')
              }
            >
              <div className="font-medium">{g.title}</div>
              <div className="text-[10px] text-slate-500">{g.items.length} comandos</div>
            </button>
          ))}
        </aside>

        <section className="lg:col-span-3 space-y-3">
          {group.items.map((it, i) => {
            const rendered = applyVars(it.cmd, vars)
            return (
              <div key={i} className="card p-3">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{it.name}</div>
                    <div className="text-xs text-slate-500">{it.desc}</div>
                  </div>
                  <CopyButton value={rendered} />
                </div>
                <pre className="code-block whitespace-pre-wrap break-all">{rendered}</pre>
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}
