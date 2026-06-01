import { useMemo, useState } from 'react'
import { ListChecks, RotateCcw, ChevronDown, ChevronRight } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { CHECKLISTS, CHECKLIST_DOMAINS } from '../data/checklists.js'

const DOMAIN_COLORS = {
  web:      'bg-cyan-400/10 text-cyan-400 border-cyan-400/20',
  api:      'bg-purple-400/10 text-purple-400 border-purple-400/20',
  mobile:   'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
  network:  'bg-blue-400/10 text-blue-400 border-blue-400/20',
  infra:    'bg-orange-400/10 text-orange-400 border-orange-400/20',
  hardware: 'bg-yellow-400/10 text-yellow-400 border-yellow-400/20',
  llm:      'bg-pink-400/10 text-pink-400 border-pink-400/20',
  cloud:    'bg-sky-400/10 text-sky-400 border-sky-400/20',
}

const DOMAIN_FILTER_COLORS = {
  web:      'bg-cyan-400/20 text-cyan-400 border-cyan-400/30',
  api:      'bg-purple-400/20 text-purple-400 border-purple-400/30',
  mobile:   'bg-emerald-400/20 text-emerald-400 border-emerald-400/30',
  network:  'bg-blue-400/20 text-blue-400 border-blue-400/30',
  infra:    'bg-orange-400/20 text-orange-400 border-orange-400/30',
  hardware: 'bg-yellow-400/20 text-yellow-400 border-yellow-400/30',
  llm:      'bg-pink-400/20 text-pink-400 border-pink-400/30',
  cloud:    'bg-sky-400/20 text-sky-400 border-sky-400/30',
  all:      'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/30',
}

export default function Checklists() {
  const [targets] = useLocalStorage('pa::targets', [])
  const [activeTargetId, setActiveTargetId] = useLocalStorage('pa::checklist::target', '')
  const [state, setState] = useLocalStorage('pa::checklist::state', {})
  const [activeListId, setActiveListId] = useLocalStorage('pa::checklist::active', CHECKLISTS[0].id)
  const [domainFilter, setDomainFilter] = useLocalStorage('pa::checklist::domain', 'all')
  const [collapsed, setCollapsed] = useState({})

  const filteredLists = useMemo(
    () => domainFilter === 'all' ? CHECKLISTS : CHECKLISTS.filter((c) => c.domain === domainFilter),
    [domainFilter]
  )

  const list = useMemo(
    () => CHECKLISTS.find((c) => c.id === activeListId) || filteredLists[0] || CHECKLISTS[0],
    [activeListId, filteredLists]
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

  function handleDomainChange(domainId) {
    setDomainFilter(domainId)
    const lists = domainId === 'all' ? CHECKLISTS : CHECKLISTS.filter((c) => c.domain === domainId)
    if (lists.length > 0 && !lists.find((c) => c.id === activeListId)) {
      setActiveListId(lists[0].id)
    }
  }

  const totalItems = list.sections.reduce((acc, s) => acc + s.items.length, 0)
  const checkedItems = list.sections.reduce((acc, s, si) =>
    acc + s.items.filter((_, ii) => checks[`${list.id}::${si}::${ii}`]).length, 0)
  const pct = totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0

  return (
    <>
      <PageHeader
        icon={ListChecks}
        title="Checklists"
        subtitle="Metodologias de teste para Web, API, Mobile, Network, Infra, Hardware, LLM e Cloud"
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

          <div className="card p-3">
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">Domínio</div>
            <div className="flex flex-wrap gap-1">
              {CHECKLIST_DOMAINS.map((d) => (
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
            {filteredLists.length === 0 ? (
              <div className="text-xs text-slate-500 p-3">Nenhum checklist neste domínio.</div>
            ) : filteredLists.map((c) => {
              const active = c.id === activeListId
              const cChecks = state[targetKey] || {}
              const cTotal = c.sections.reduce((a, s) => a + s.items.length, 0)
              const cDone  = c.sections.reduce((a, s, si) =>
                a + s.items.filter((_, ii) => cChecks[`${c.id}::${si}::${ii}`]).length, 0)
              const cPct = cTotal > 0 ? Math.round((cDone / cTotal) * 100) : 0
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
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="font-medium text-xs">{c.title}</div>
                    <span className={`px-1.5 py-0 rounded border text-[9px] font-medium leading-4 ${DOMAIN_COLORS[c.domain] || ''}`}>
                      {c.domain}
                    </span>
                    {cDone > 0 && (
                      <span className="text-[9px] text-slate-500 ml-auto">{cPct}%</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{c.description}</div>
                  {cTotal > 0 && (
                    <div className="h-0.5 bg-cyber-panel rounded-full overflow-hidden mt-1.5">
                      <div
                        className={`h-full transition-all rounded-full ${cPct === 100 ? 'bg-green-500' : 'bg-cyber-accent/60'}`}
                        style={{ width: `${cPct}%` }}
                      />
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </aside>

        <section className="lg:col-span-3 space-y-4">
          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="font-semibold text-slate-100">{list.title}</h2>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${DOMAIN_COLORS[list.domain] || ''}`}>
                    {list.domain}
                  </span>
                </div>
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
