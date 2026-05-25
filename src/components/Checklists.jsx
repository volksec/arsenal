import { useMemo, useState } from 'react'
import { ListChecks, RotateCcw, ChevronDown, ChevronRight } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { CHECKLISTS } from '../data/checklists.js'

export default function Checklists() {
  const [targets] = useLocalStorage('pa::targets', [])
  const [activeTargetId, setActiveTargetId] = useLocalStorage('pa::checklist::target', '')
  const [state, setState] = useLocalStorage('pa::checklist::state', {}) // { [targetId]: { [itemKey]: true } }
  const [activeListId, setActiveListId] = useLocalStorage('pa::checklist::active', CHECKLISTS[0].id)
  const [collapsed, setCollapsed] = useState({})

  const list = useMemo(
    () => CHECKLISTS.find((c) => c.id === activeListId) || CHECKLISTS[0],
    [activeListId]
  )

  const targetKey = activeTargetId || '__shared__'
  const checks = state[targetKey] || {}

  function toggle(itemKey) {
    setState((prev) => ({
      ...prev,
      [targetKey]: { ...(prev[targetKey] || {}), [itemKey]: !((prev[targetKey] || {})[itemKey]) }
    }))
  }

  function resetList() {
    if (!confirm(`Resetar o progresso de "${list.title}" para este alvo?`)) return
    setState((prev) => {
      const copy = { ...(prev[targetKey] || {}) }
      list.sections.forEach((s, si) =>
        s.items.forEach((_, ii) => { delete copy[`${list.id}::${si}::${ii}`] })
      )
      return { ...prev, [targetKey]: copy }
    })
  }

  // Stats
  const totalItems = list.sections.reduce((acc, s) => acc + s.items.length, 0)
  const checkedItems = list.sections.reduce((acc, s, si) =>
    acc + s.items.filter((_, ii) => checks[`${list.id}::${si}::${ii}`]).length, 0)
  const pct = totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0

  return (
    <>
      <PageHeader
        icon={ListChecks}
        title="Checklists"
        subtitle="Metodologias e cobertura de teste, com progresso salvo por alvo"
        actions={
          <button onClick={resetList} className="btn-ghost text-xs">
            <RotateCcw size={13} /> Resetar
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-3">
          <div className="card p-3">
            <label className="label">Alvo</label>
            <select className="input" value={activeTargetId} onChange={(e) => setActiveTargetId(e.target.value)}>
              <option value="">— Geral (compartilhado) —</option>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="text-[10px] text-slate-500 mt-2">Progresso é salvo separadamente por alvo.</div>
          </div>

          <div className="card p-2">
            {CHECKLISTS.map((c) => {
              const active = c.id === activeListId
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveListId(c.id)}
                  className={
                    'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                    (active
                      ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30'
                      : 'text-slate-300 hover:bg-cyber-panel border border-transparent')
                  }
                >
                  <div className="font-medium">{c.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{c.description}</div>
                </button>
              )
            })}
          </div>
        </aside>

        <section className="lg:col-span-3 space-y-4">
          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-semibold text-slate-100">{list.title}</h2>
                <p className="text-xs text-slate-400">{list.description}</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-semibold text-cyber-accent">{pct}%</div>
                <div className="text-[10px] text-slate-500">{checkedItems} / {totalItems}</div>
              </div>
            </div>
            <div className="h-1.5 bg-cyber-panel rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-cyber-accent to-cyber-accent2 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {list.sections.map((sec, si) => {
            const sectionKey = `${list.id}::${si}`
            const isCollapsed = !!collapsed[sectionKey]
            const sectionChecked = sec.items.filter((_, ii) => checks[`${list.id}::${si}::${ii}`]).length
            return (
              <div key={sec.id} className="card overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-4 py-3 bg-cyber-panel/50 hover:bg-cyber-panel transition-colors"
                  onClick={() => setCollapsed((p) => ({ ...p, [sectionKey]: !isCollapsed }))}
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? <ChevronRight size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
                    <span className="font-medium text-slate-200 text-sm">{sec.title}</span>
                  </div>
                  <span className="text-xs text-slate-500">{sectionChecked} / {sec.items.length}</span>
                </button>
                {!isCollapsed && (
                  <ul className="divide-y divide-cyber-border">
                    {sec.items.map((item, ii) => {
                      const key = `${list.id}::${si}::${ii}`
                      const checked = !!checks[key]
                      return (
                        <li key={ii}>
                          <label className="flex items-start gap-3 px-4 py-2.5 cursor-pointer hover:bg-cyber-panel/40">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(key)}
                              className="mt-0.5 accent-cyber-accent"
                            />
                            <span className={'text-sm ' + (checked ? 'text-slate-500 line-through' : 'text-slate-200')}>{item}</span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}
