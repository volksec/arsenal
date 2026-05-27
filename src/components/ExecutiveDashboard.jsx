import { useMemo, useState } from 'react'
import { BarChart2, Shield, Clock, TrendingUp, FolderOpen, AlertTriangle, Hourglass, CheckCircle2, GitCompare } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'

const SEV_COLORS = {
  critical: { bar: 'bg-red-500',    text: 'text-red-400',    label: 'Critical' },
  high:     { bar: 'bg-orange-500', text: 'text-orange-400', label: 'High' },
  medium:   { bar: 'bg-yellow-500', text: 'text-yellow-400', label: 'Medium' },
  low:      { bar: 'bg-blue-500',   text: 'text-blue-400',   label: 'Low' },
  info:     { bar: 'bg-slate-500',  text: 'text-slate-400',  label: 'Info' },
}

const STATUS_COLORS = {
  open:          { bar: 'bg-red-500',    label: 'Open' },
  triaging:      { bar: 'bg-orange-500', label: 'Triaging' },
  confirmed:     { bar: 'bg-yellow-500', label: 'Confirmed' },
  reported:      { bar: 'bg-blue-500',   label: 'Reported' },
  resolved:      { bar: 'bg-green-500',  label: 'Resolved' },
  false_positive:{ bar: 'bg-slate-500',  label: 'False Positive' },
  duplicate:     { bar: 'bg-purple-500', label: 'Duplicate' },
}

function MetricCard({ icon: Icon, label, value, sub, color = 'text-cyber-accent' }) {
  return (
    <div className="card p-4 space-y-1">
      <div className="flex items-center gap-2">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-xs text-slate-500 uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-2xl font-semibold text-slate-100">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

function BarRow({ label, value, total, colorClass, count }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-slate-400 w-24 shrink-0 truncate">{label}</span>
      <div className="flex-1 h-2 bg-cyber-panel rounded-full overflow-hidden">
        <div className={`h-full ${colorClass} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-slate-400 w-10 text-right shrink-0">{count}</span>
      <span className="text-xs text-slate-600 w-8 text-right shrink-0">{pct}%</span>
    </div>
  )
}

function monthKey(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr)
  if (isNaN(d)) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function computeMTTR(findings) {
  const resolved = findings.filter(f => f.status === 'resolved' && f.createdAt && f.updatedAt)
  if (resolved.length === 0) return null
  const total = resolved.reduce((acc, f) => {
    const created = new Date(f.createdAt)
    const updated = new Date(f.updatedAt)
    return acc + Math.max(0, (updated - created) / 86400000)
  }, 0)
  return Math.round(total / resolved.length)
}

export default function ExecutiveDashboard({ activeProject = 'all' }) {
  const [findings] = useLocalStorage('pa::findings', [])
  const [projects] = useLocalStorage('pa::projects', [])
  const [compareA, setCompareA] = useState('')
  const [compareB, setCompareB] = useState('')

  const filtered = useMemo(() =>
    activeProject === 'all' ? findings : findings.filter(f => f.project_id === activeProject),
    [findings, activeProject]
  )

  const total = filtered.length
  const open = filtered.filter(f => ['open', 'triaging', 'confirmed', 'reported'].includes(f.status)).length
  const resolved = filtered.filter(f => f.status === 'resolved').length
  const critical = filtered.filter(f => f.severity === 'critical').length
  const high = filtered.filter(f => f.severity === 'high').length
  const mttr = useMemo(() => computeMTTR(filtered), [filtered])

  const severityDist = useMemo(() => {
    const counts = {}
    for (const f of filtered) counts[f.severity || 'info'] = (counts[f.severity || 'info'] || 0) + 1
    return Object.entries(SEV_COLORS).map(([sev, meta]) => ({
      sev, ...meta, count: counts[sev] || 0,
    })).filter(x => x.count > 0)
  }, [filtered])

  const statusDist = useMemo(() => {
    const counts = {}
    for (const f of filtered) counts[f.status || 'open'] = (counts[f.status || 'open'] || 0) + 1
    return Object.entries(STATUS_COLORS).map(([st, meta]) => ({
      st, ...meta, count: counts[st] || 0,
    })).filter(x => x.count > 0)
  }, [filtered])

  // Monthly trend (last 6 months)
  const trend = useMemo(() => {
    const months = []
    const now = new Date()
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    }
    const counts = {}
    for (const f of filtered) {
      const k = monthKey(f.createdAt)
      if (k) counts[k] = (counts[k] || 0) + 1
    }
    return months.map(m => ({ month: m.slice(5), count: counts[m] || 0 }))
  }, [filtered])

  const maxTrend = Math.max(...trend.map(t => t.count), 1)

  // Per-project breakdown
  const projectDist = useMemo(() => {
    if (activeProject !== 'all') return []
    const counts = {}
    for (const f of findings) {
      const pid = f.project_id || '__none__'
      counts[pid] = (counts[pid] || 0) + 1
    }
    return Object.entries(counts).map(([pid, count]) => {
      const proj = projects.find(p => p.id === pid)
      return { pid, name: proj?.name || (pid === '__none__' ? 'Sem projeto' : pid), count, color: proj?.color || 'bg-slate-500' }
    }).sort((a, b) => b.count - a.count).slice(0, 6)
  }, [findings, projects, activeProject])

  // Top vulnerability types
  const topVulns = useMemo(() => {
    const counts = {}
    for (const f of filtered) {
      if (!f.title) continue
      const key = f.title.slice(0, 40)
      counts[key] = (counts[key] || 0) + 1
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [filtered])

  const riskScore = useMemo(() => {
    const weights = { critical: 10, high: 5, medium: 2, low: 1, info: 0 }
    return filtered.filter(f => ['open', 'triaging', 'confirmed'].includes(f.status))
      .reduce((acc, f) => acc + (weights[f.severity] || 0), 0)
  }, [filtered])

  function projectMetrics(pid) {
    const fs = pid === 'all' ? findings : findings.filter(f => f.project_id === pid)
    const weights = { critical: 10, high: 5, medium: 2, low: 1, info: 0 }
    return {
      total: fs.length,
      critical: fs.filter(f => f.severity === 'critical').length,
      high: fs.filter(f => f.severity === 'high').length,
      open: fs.filter(f => ['open', 'triaging', 'confirmed', 'reported'].includes(f.status)).length,
      resolved: fs.filter(f => f.status === 'resolved').length,
      risk: fs.filter(f => ['open', 'triaging', 'confirmed'].includes(f.status))
               .reduce((acc, f) => acc + (weights[f.severity] || 0), 0),
    }
  }

  const SLA_DAYS = { critical: 7, high: 30, medium: 90 }

  const slaBreaches = useMemo(() => {
    const now = Date.now()
    return filtered.filter(f => {
      if (!['open', 'triaging', 'confirmed'].includes(f.status)) return false
      const threshold = SLA_DAYS[f.severity]
      if (!threshold || !f.createdAt) return false
      return (now - new Date(f.createdAt)) / 86400000 > threshold
    })
  }, [filtered])

  const avgOpenAge = useMemo(() => {
    const now = Date.now()
    const opens = filtered.filter(f => ['open', 'triaging', 'confirmed'].includes(f.status) && f.createdAt)
    if (!opens.length) return null
    return Math.round(opens.reduce((acc, f) => acc + (now - new Date(f.createdAt)) / 86400000, 0) / opens.length)
  }, [filtered])

  return (
    <>
      <PageHeader
        icon={BarChart2}
        title="Executive Dashboard"
        subtitle="Métricas agregadas de risco, MTTR e distribuição de vulnerabilidades"
      />

      {total === 0 && (
        <div className="text-center py-20 text-slate-600">
          <BarChart2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p className="text-sm">Sem findings para exibir. Crie findings primeiro.</p>
        </div>
      )}

      {total > 0 && (
        <div className="space-y-5">
          {/* Top metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard icon={Shield} label="Risk Score" value={riskScore} sub="pontos (críticos × 10, altos × 5)" color="text-red-400" />
            <MetricCard icon={AlertTriangle} label="Críticos / Altos" value={`${critical} / ${high}`} sub={`de ${total} findings`} color="text-orange-400" />
            <MetricCard icon={TrendingUp} label="Open" value={open} sub={`${total - open} fechados`} color="text-yellow-400" />
            <MetricCard
              icon={Clock}
              label="MTTR"
              value={mttr !== null ? `${mttr}d` : '—'}
              sub={mttr !== null ? `${resolved} resolvidos` : 'Nenhum finding resolvido'}
              color="text-green-400"
            />
          </div>

          {/* SLA metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard
              icon={Hourglass}
              label="SLA Breaches"
              value={slaBreaches.length}
              sub={slaBreaches.length > 0 ? 'findings fora do prazo' : 'todos dentro do SLA'}
              color={slaBreaches.length > 0 ? 'text-red-400' : 'text-green-400'}
            />
            <MetricCard
              icon={CheckCircle2}
              label="Críticos > 7d"
              value={slaBreaches.filter(f => f.severity === 'critical').length}
              sub="SLA: 7 dias"
              color="text-red-400"
            />
            <MetricCard
              icon={CheckCircle2}
              label="Altos > 30d"
              value={slaBreaches.filter(f => f.severity === 'high').length}
              sub="SLA: 30 dias"
              color="text-orange-400"
            />
            <MetricCard
              icon={Hourglass}
              label="Idade Média (Open)"
              value={avgOpenAge !== null ? `${avgOpenAge}d` : '—'}
              sub="desde a abertura"
              color="text-yellow-400"
            />
          </div>

          {/* SLA breaches detail */}
          {slaBreaches.length > 0 && (
            <div className="card p-4 border-red-500/20 bg-red-500/5">
              <h3 className="text-sm font-semibold text-red-400 flex items-center gap-2 mb-3">
                <Hourglass className="w-4 h-4" /> Findings em SLA Breach
              </h3>
              <div className="space-y-1.5">
                {slaBreaches.slice(0, 8).map(f => {
                  const age = Math.round((Date.now() - new Date(f.createdAt)) / 86400000)
                  const sev = f.severity || 'info'
                  const clr = { critical: 'text-red-400', high: 'text-orange-400', medium: 'text-yellow-400', low: 'text-blue-400', info: 'text-slate-400' }[sev]
                  return (
                    <div key={f.id} className="flex items-center gap-3 text-xs">
                      <span className={`font-bold uppercase w-14 shrink-0 ${clr}`}>{sev}</span>
                      <span className="text-slate-300 flex-1 truncate">{f.title}</span>
                      <span className="text-red-400 shrink-0">{age}d aberto</span>
                    </div>
                  )
                })}
                {slaBreaches.length > 8 && (
                  <p className="text-xs text-slate-500 pt-1">+{slaBreaches.length - 8} outros...</p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Severity distribution */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <Shield className="w-4 h-4 text-cyber-accent" /> Distribuição por Severidade
              </h3>
              <div className="space-y-2.5">
                {severityDist.map(({ sev, bar, label, count }) => (
                  <BarRow key={sev} label={label} value={count} total={total} colorClass={bar} count={count} />
                ))}
              </div>
            </div>

            {/* Status distribution */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyber-accent" /> Distribuição por Status
              </h3>
              <div className="space-y-2.5">
                {statusDist.map(({ st, bar, label, count }) => (
                  <BarRow key={st} label={label} value={count} total={total} colorClass={bar} count={count} />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Monthly trend */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-cyber-accent" /> Trend — Findings por Mês (6 meses)
              </h3>
              <div className="flex items-end gap-2 h-24">
                {trend.map(({ month, count }) => (
                  <div key={month} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-[9px] text-slate-500">{count || ''}</span>
                    <div
                      className="w-full bg-cyber-accent/70 rounded-t transition-all"
                      style={{ height: `${count > 0 ? Math.max(8, (count / maxTrend) * 64) : 2}px` }}
                    />
                    <span className="text-[9px] text-slate-500">{month}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top vulns */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-cyber-accent" /> Top Vulnerabilidades
              </h3>
              {topVulns.length === 0 ? (
                <p className="text-xs text-slate-600">Sem dados.</p>
              ) : (
                <div className="space-y-2">
                  {topVulns.map(([name, count], i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 w-4 shrink-0">{i + 1}.</span>
                      <span className="text-xs text-slate-300 flex-1 truncate">{name}</span>
                      <span className="text-xs font-mono text-cyber-accent shrink-0">{count}×</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Project comparison */}
          {projects.length >= 2 && (
            <div className="card p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-cyber-accent" /> Comparar Projetos
              </h3>
              <div className="flex items-center gap-3">
                {[{ val: compareA, set: setCompareA, label: 'Projeto A' }, { val: compareB, set: setCompareB, label: 'Projeto B' }].map(({ val, set, label }) => (
                  <div key={label} className="flex-1">
                    <label className="text-xs text-slate-400 block mb-1">{label}</label>
                    <select className="input w-full text-sm" value={val} onChange={e => set(e.target.value)}>
                      <option value="">Selecionar…</option>
                      {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              {compareA && compareB && compareA !== compareB && (() => {
                const a = projectMetrics(compareA)
                const b = projectMetrics(compareB)
                const pa = projects.find(p => p.id === compareA)
                const pb = projects.find(p => p.id === compareB)
                const rows = [
                  { label: 'Total Findings', a: a.total, b: b.total },
                  { label: 'Critical', a: a.critical, b: b.critical },
                  { label: 'High', a: a.high, b: b.high },
                  { label: 'Open', a: a.open, b: b.open },
                  { label: 'Resolved', a: a.resolved, b: b.resolved },
                  { label: 'Risk Score', a: a.risk, b: b.risk },
                ]
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500 border-b border-cyber-border">
                          <th className="pb-2 font-medium">Métrica</th>
                          <th className="pb-2 font-medium text-cyber-accent">{pa?.name}</th>
                          <th className="pb-2 font-medium text-purple-400">{pb?.name}</th>
                          <th className="pb-2 font-medium text-slate-500">Δ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cyber-border/20">
                        {rows.map(({ label, a: av, b: bv }) => {
                          const delta = av - bv
                          const dcls = delta > 0 ? 'text-red-400' : delta < 0 ? 'text-green-400' : 'text-slate-500'
                          return (
                            <tr key={label}>
                              <td className="py-1.5 text-slate-400">{label}</td>
                              <td className="py-1.5 font-mono text-cyber-accent">{av}</td>
                              <td className="py-1.5 font-mono text-purple-300">{bv}</td>
                              <td className={`py-1.5 font-mono font-semibold ${dcls}`}>
                                {delta > 0 ? '+' : ''}{delta}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              })()}
            </div>
          )}

          {/* Per-project breakdown */}
          {projectDist.length > 0 && (
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-cyber-accent" /> Findings por Projeto
              </h3>
              <div className="space-y-2.5">
                {projectDist.map(({ pid, name, count, color }) => (
                  <BarRow key={pid} label={name} value={count} total={total} colorClass={color} count={count} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
