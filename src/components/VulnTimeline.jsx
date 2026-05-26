import { useMemo, useState } from 'react'
import { Clock, Filter } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { SEVERITY, STATUS } from '../lib/utils.js'

const SEV_DOT = {
  critical: 'bg-red-500 border-red-400',
  high:     'bg-orange-500 border-orange-400',
  medium:   'bg-yellow-500 border-yellow-400',
  low:      'bg-blue-500 border-blue-400',
  info:     'bg-slate-500 border-slate-400',
}

function fmt(dateStr) {
  if (!dateStr) return '?'
  try {
    return new Date(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' })
  } catch { return '?' }
}

function monthLabel(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr)
  if (isNaN(d)) return null
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

function groupByMonth(findings) {
  const groups = {}
  for (const f of findings) {
    const d = new Date(f.createdAt || f.updatedAt || 0)
    const key = isNaN(d) ? '?' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = isNaN(d) ? 'Data desconhecida' : d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    if (!groups[key]) groups[key] = { key, label, items: [] }
    groups[key].items.push(f)
  }
  return Object.values(groups).sort((a, b) => b.key.localeCompare(a.key))
}

export default function VulnTimeline({ activeProject = 'all' }) {
  const [findings] = useLocalStorage('pa::findings', [])
  const [filterSev, setFilterSev] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')

  const filtered = useMemo(() => {
    let list = activeProject === 'all' ? findings : findings.filter(f => f.project_id === activeProject)
    if (filterSev !== 'all') list = list.filter(f => f.severity === filterSev)
    if (filterStatus !== 'all') list = list.filter(f => f.status === filterStatus)
    return list.sort((a, b) => {
      const da = new Date(a.createdAt || 0)
      const db = new Date(b.createdAt || 0)
      return db - da
    })
  }, [findings, activeProject, filterSev, filterStatus])

  const groups = useMemo(() => groupByMonth(filtered), [filtered])

  const severities = ['all', 'critical', 'high', 'medium', 'low', 'info']
  const statuses = ['all', 'open', 'triaging', 'confirmed', 'reported', 'resolved', 'false_positive', 'duplicate']

  return (
    <>
      <PageHeader
        icon={Clock}
        title="Vulnerability Timeline"
        subtitle="Histórico visual de findings ao longo do tempo"
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-xs text-slate-500">Severidade:</span>
          <div className="flex gap-1">
            {severities.map(s => (
              <button
                key={s}
                onClick={() => setFilterSev(s)}
                className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                  filterSev === s
                    ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                    : 'border-cyber-border text-slate-500 hover:border-slate-500 hover:text-slate-300'
                }`}
              >
                {s === 'all' ? 'Todos' : s}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Status:</span>
          <select
            className="input text-xs py-1"
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
          >
            {statuses.map(s => (
              <option key={s} value={s}>{s === 'all' ? 'Todos' : STATUS[s]?.label || s}</option>
            ))}
          </select>
        </div>
        <span className="ml-auto text-xs text-slate-600">{filtered.length} findings</span>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-20 text-slate-600">
          <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p className="text-sm">Sem findings para exibir.</p>
        </div>
      )}

      {/* Timeline */}
      <div className="relative">
        {/* Vertical line */}
        <div className="absolute left-4 top-0 bottom-0 w-px bg-cyber-border/40" />

        <div className="space-y-8 pl-12">
          {groups.map(({ key, label, items }) => (
            <div key={key}>
              {/* Month marker */}
              <div className="relative mb-4">
                <div className="absolute -left-12 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-cyber-panel border border-cyber-border flex items-center justify-center">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                </div>
                <h3 className="text-sm font-semibold text-slate-300 capitalize">{label}</h3>
                <span className="text-xs text-slate-600">{items.length} finding{items.length !== 1 ? 's' : ''}</span>
              </div>

              <div className="space-y-2">
                {items.map(f => {
                  const sev = f.severity || 'info'
                  const st = f.status || 'open'
                  const isResolved = st === 'resolved'
                  return (
                    <div
                      key={f.id}
                      className={`relative flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                        isResolved
                          ? 'border-cyber-border/30 bg-cyber-panel/30 opacity-60'
                          : 'border-cyber-border bg-cyber-panel/60 hover:border-cyber-accent/30'
                      }`}
                    >
                      {/* Dot connector */}
                      <div className="absolute -left-8 top-4 w-3 h-px bg-cyber-border/40" />
                      <div className={`absolute -left-9 top-3 w-2 h-2 rounded-full border ${SEV_DOT[sev] || SEV_DOT.info}`} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${SEVERITY[sev]?.cls || ''}`}>
                            {sev}
                          </span>
                          <span className="text-sm font-medium text-slate-200 truncate">{f.title}</span>
                          {isResolved && (
                            <span className="text-[10px] text-green-400 border border-green-500/30 rounded px-1.5 py-0.5">✓ Resolved</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                          {f.url && <span className="truncate max-w-xs">{f.url}</span>}
                          <span>{fmt(f.createdAt)}</span>
                          {isResolved && f.updatedAt && (
                            <span className="text-green-500/70">→ {fmt(f.updatedAt)}</span>
                          )}
                          <span className={STATUS[st]?.color ? `badge ${STATUS[st].color}` : ''}>
                            {STATUS[st]?.label || st}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
