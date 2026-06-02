import { useState, useEffect, useCallback } from 'react'
import {
  LayoutDashboard, Target, Bug, ShieldAlert, Trophy, Clock,
  ArrowRight, AlertTriangle, Zap, KeyRound, Images, GitMerge,
  CheckSquare, Wifi, WifiOff, Loader2, RefreshCw, Shield,
  BarChart3, TrendingUp, Calendar, Globe, Server,
} from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { SEVERITY, STATUS, formatDate } from '../lib/utils.js'
import { api } from '../lib/api.js'

const SEV_SCORE = { critical: 10, high: 6, medium: 3, low: 1, info: 0.25 }
const STAT_MULT = { open: 1, confirmed: 1, triaging: 0.8, reported: 0.5, resolved: 0, duplicate: 0, wont_fix: 0.1 }

function targetRiskScore(findings) {
  return findings.reduce((sum, f) => {
    return sum + (SEV_SCORE[f.severity] ?? 1) * (STAT_MULT[f.status] ?? 1)
  }, 0)
}

function riskLabel(score) {
  if (score >= 50) return { label: 'Crítico', cls: 'text-red-400',    bar: 'bg-red-500/70' }
  if (score >= 20) return { label: 'Alto',    cls: 'text-orange-400', bar: 'bg-orange-500/70' }
  if (score >= 8)  return { label: 'Médio',   cls: 'text-yellow-400', bar: 'bg-yellow-500/70' }
  if (score > 0)   return { label: 'Baixo',   cls: 'text-blue-400',   bar: 'bg-blue-500/70' }
  return                  { label: 'Limpo',   cls: 'text-green-400',  bar: 'bg-green-500/50' }
}

function StatCard({ icon: Icon, label, value, accent = 'text-cyber-accent', sub, onClick }) {
  return (
    <div
      className={'card p-4 ' + (onClick ? 'cursor-pointer hover:border-cyber-accent/40 transition-colors' : '')}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500">{label}</div>
          <div className="text-2xl font-semibold mt-1 text-slate-100">{value}</div>
          {sub && <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>}
        </div>
        <div className={'p-2 rounded-md bg-cyber-panel border border-cyber-border ' + accent}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  )
}

function BackendBadge({ connected, jobs, onNavigate }) {
  return (
    <div
      className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
        connected
          ? 'border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/15'
          : 'border-slate-600/30 bg-slate-700/20 text-slate-500 hover:bg-slate-700/30'
      }`}
      onClick={() => onNavigate(connected ? 'autorecon' : 'bsettings')}
    >
      {connected
        ? <Wifi size={12} />
        : <WifiOff size={12} />}
      {connected
        ? jobs > 0 ? `Backend · ${jobs} scan${jobs !== 1 ? 's' : ''} ativo${jobs !== 1 ? 's' : ''}` : 'Backend conectado'
        : 'Backend offline'}
    </div>
  )
}

function SlaAlert({ findings, onNavigate }) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const overdue = findings.filter(f => f.dueDate && new Date(f.dueDate) < today && f.status !== 'resolved')
  const dueSoon = findings.filter(f => {
    if (!f.dueDate || f.status === 'resolved') return false
    const d = new Date(f.dueDate)
    const diff = (d - today) / 86400000
    return diff >= 0 && diff <= 7
  })
  if (overdue.length === 0 && dueSoon.length === 0) return null
  return (
    <div className="card p-4 border-yellow-500/30 bg-yellow-500/5 space-y-2">
      <div className="flex items-center gap-2 text-yellow-400 font-semibold text-xs uppercase tracking-wider">
        <AlertTriangle size={13} />
        Alertas de SLA
      </div>
      {overdue.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-red-400">{overdue.length} finding{overdue.length !== 1 ? 's' : ''} com prazo vencido</span>
          <button onClick={() => onNavigate('findings')} className="text-xs text-red-400/70 hover:text-red-400 underline">Ver →</button>
        </div>
      )}
      {dueSoon.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-yellow-400">{dueSoon.length} finding{dueSoon.length !== 1 ? 's' : ''} vence{dueSoon.length !== 1 ? 'm' : ''} em até 7 dias</span>
          <button onClick={() => onNavigate('findings')} className="text-xs text-yellow-400/70 hover:text-yellow-400 underline">Ver →</button>
        </div>
      )}
    </div>
  )
}

function QuickLink({ icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="bg-cyber-panel border border-cyber-border rounded-md p-3 text-left hover:border-cyber-accent/40 hover:bg-cyber-card transition-colors"
    >
      <div className="text-lg">{icon}</div>
      <div className="text-sm font-medium text-slate-200 mt-1">{label}</div>
    </button>
  )
}

function SeverityBar({ findings }) {
  const total = findings.length
  if (total === 0) return null
  const rows = [
    { key: 'critical', label: 'Critical', bar: 'bg-red-500/70',    text: 'text-red-400' },
    { key: 'high',     label: 'High',     bar: 'bg-orange-500/70', text: 'text-orange-400' },
    { key: 'medium',   label: 'Medium',   bar: 'bg-yellow-500/70', text: 'text-yellow-400' },
    { key: 'low',      label: 'Low',      bar: 'bg-blue-500/70',   text: 'text-blue-400' },
    { key: 'info',     label: 'Info',     bar: 'bg-slate-500/60',  text: 'text-slate-400' },
  ]
  return (
    <div className="space-y-2">
      {rows.map(({ key, label, bar, text }) => {
        const n = findings.filter(f => f.severity === key).length
        if (n === 0) return null
        const pct = Math.round((n / total) * 100)
        return (
          <div key={key} className="flex items-center gap-3">
            <div className={`w-14 text-xs font-medium shrink-0 text-right ${text}`}>{label}</div>
            <div className="flex-1 h-2 bg-cyber-panel rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${bar}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="w-8 text-right text-[10px] text-slate-500 shrink-0">{n}</div>
            <div className="w-8 text-right text-[10px] text-slate-600 shrink-0">{pct}%</div>
          </div>
        )
      })}
    </div>
  )
}

export default function Dashboard({ onNavigate }) {
  const [targets]     = useLocalStorage('pa::targets', [])
  const [findings]    = useLocalStorage('pa::findings', [])
  const [credentials] = useLocalStorage('pa::credentials', [])
  const [evidence]    = useLocalStorage('pa::evidence', [])
  const [attackPaths] = useLocalStorage('pa::attack-paths', [])
  const [mitreMaps]   = useLocalStorage('pa::mitre-mappings', {})
  const [timeEntries] = useLocalStorage('pa::time-entries', [])

  const [backendConnected, setBackendConnected] = useState(false)
  const [activeJobs, setActiveJobs]             = useState([])
  const [completedJobs, setCompletedJobs]       = useState([])
  const [reconTargets, setReconTargets]         = useState([])
  const [loadingBackend, setLoadingBackend]     = useState(true)

  const fetchBackend = useCallback(async () => {
    try {
      const [jobs, completed, rTargets] = await Promise.all([
        api.getJobs().catch(() => []),
        api.getCompletedJobs().catch(() => []),
        api.getReportTargets().catch(() => []),
      ])
      setActiveJobs(Array.isArray(jobs) ? jobs : [])
      setCompletedJobs(Array.isArray(completed) ? completed : [])
      setReconTargets(Array.isArray(rTargets) ? rTargets : [])
      setBackendConnected(true)
    } catch {
      setBackendConnected(false)
    } finally {
      setLoadingBackend(false)
    }
  }, [])

  useEffect(() => {
    fetchBackend()
    const iv = setInterval(fetchBackend, 15000)
    return () => clearInterval(iv)
  }, [fetchBackend])

  // Stats
  const open = findings.filter(f => ['open', 'triaging', 'confirmed', 'reported'].includes(f.status)).length
  const critical = findings.filter(f => f.severity === 'critical').length
  const high = findings.filter(f => f.severity === 'high').length
  const resolved = findings.filter(f => f.status === 'resolved').length

  const totalHours = timeEntries.reduce((s, e) => s + (e.duration || 0), 0) / 60
  const mitreTechCount = Object.values(mitreMaps).flat().length
  const activeCredentials = credentials.filter(c => c.status === 'Active').length

  const recent = [...findings]
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, 7)

  const targetRisks = targets.map(t => {
    const tf = findings.filter(f => f.targetId === t.id || f.targetName === t.name)
    const score = targetRiskScore(tf)
    return { ...t, score, risk: riskLabel(score), count: tf.length }
  }).sort((a, b) => b.score - a.score).slice(0, 6)

  const today = new Date(); today.setHours(0, 0, 0, 0)

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <PageHeader
          icon={LayoutDashboard}
          title="Dashboard"
          subtitle="Visão geral do pipeline de pentest"
          className="mb-0"
        />
        <div className="flex items-center gap-2">
          {loadingBackend
            ? <div className="flex items-center gap-1.5 text-xs text-slate-500"><Loader2 size={12} className="animate-spin" />Conectando...</div>
            : <BackendBadge connected={backendConnected} jobs={activeJobs.length} onNavigate={onNavigate} />
          }
          <button onClick={fetchBackend} className="p-1.5 text-slate-600 hover:text-slate-300 transition-colors">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      <SlaAlert findings={findings} onNavigate={onNavigate} />

      {/* Primary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 mb-3">
        <StatCard icon={Target}     label="Alvos"         value={targets.length}           onClick={() => onNavigate('targets')} />
        <StatCard icon={Bug}        label="Findings"      value={findings.length}  sub={`${open} abertos`}  accent="text-orange-400" onClick={() => onNavigate('findings')} />
        <StatCard icon={ShieldAlert} label="Críticos/Altos" value={`${critical} / ${high}`} accent="text-red-400" onClick={() => onNavigate('findings')} />
        <StatCard icon={Trophy}     label="Resolvidos"   value={resolved}                  accent="text-green-400" onClick={() => onNavigate('findings')} />
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
        <StatCard icon={KeyRound}    label="Credenciais"   value={credentials.length} sub={`${activeCredentials} ativas`}   accent="text-yellow-400" onClick={() => onNavigate('tools')} />
        <StatCard icon={Images}      label="Evidências"    value={evidence.length}                                             accent="text-purple-400" onClick={() => onNavigate('tools')} />
        <StatCard icon={GitMerge}    label="Attack Paths"  value={attackPaths.length}                                          accent="text-pink-400"   onClick={() => onNavigate('tools')} />
        <StatCard icon={Shield}      label="MITRE Técnicas" value={mitreTechCount}                                             accent="text-indigo-400" onClick={() => onNavigate('tools')} />
        <StatCard icon={Clock}       label="Horas Totais"  value={`${totalHours.toFixed(1)}h`}                                 accent="text-cyan-400"   onClick={() => onNavigate('tools')} />
        <StatCard icon={Globe}       label="Recon Targets" value={reconTargets.length}                                         accent="text-cyber-accent" onClick={() => onNavigate('autorecon')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {/* Recent findings */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Findings Recentes</h2>
            <button onClick={() => onNavigate('findings')} className="btn-ghost text-xs flex items-center gap-1">
              Ver todos <ArrowRight size={12} />
            </button>
          </div>
          {recent.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm">
              Nenhum finding ainda.
              <button onClick={() => onNavigate('targets')} className="block mx-auto mt-2 text-cyber-accent text-xs hover:underline">
                Cadastrar alvo →
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-cyber-border">
              {recent.map(f => (
                <li key={f.id} className="py-2.5 flex items-start gap-3">
                  <span className={'badge ' + (SEVERITY[f.severity]?.cls || 'bg-slate-700 text-slate-300')}>
                    {SEVERITY[f.severity]?.label || f.severity}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-slate-100 truncate">{f.title}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <Clock size={10} /> {formatDate(f.updatedAt || f.createdAt)}
                      {f.targetName && <span className="chip">{f.targetName}</span>}
                    </div>
                  </div>
                  <span className={'badge ' + (STATUS[f.status]?.color || 'bg-slate-700 text-slate-400')}>
                    {STATUS[f.status]?.label || f.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Active scans */}
          {backendConnected && (
            <div className="card p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                  <Zap size={12} className="text-cyber-accent" />
                  Recon Ativo
                </h2>
                <button onClick={() => onNavigate('autorecon')} className="text-xs text-cyber-accent hover:underline">
                  Ir →
                </button>
              </div>
              {activeJobs.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">Nenhum scan em execução.</div>
              ) : (
                <div className="space-y-2">
                  {activeJobs.slice(0, 3).map(j => (
                    <div key={j.id} className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-cyber-accent animate-pulse flex-shrink-0" />
                      <span className="text-xs text-slate-300 truncate flex-1">{j.target}</span>
                      <span className="text-[10px] text-slate-500">{j.progress || 0}%</span>
                    </div>
                  ))}
                  {activeJobs.length > 3 && (
                    <div className="text-[10px] text-slate-600">+{activeJobs.length - 3} mais...</div>
                  )}
                </div>
              )}
              {completedJobs.length > 0 && (
                <div className="mt-2 pt-2 border-t border-cyber-border/50">
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                    <Server size={10} />
                    {reconTargets.length} target{reconTargets.length !== 1 ? 's' : ''} com dados de recon
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quick links */}
          <div className="card p-4">
            <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Atalhos</h2>
            <div className="grid grid-cols-2 gap-2">
              <QuickLink label="Auto Recon"   icon="🛰️" onClick={() => onNavigate('autorecon')} />
              <QuickLink label="Findings"     icon="🐛" onClick={() => onNavigate('findings')} />
              <QuickLink label="MITRE"        icon="🛡️" onClick={() => onNavigate('tools')} />
              <QuickLink label="Credentials"  icon="🔑" onClick={() => onNavigate('tools')} />
              <QuickLink label="Attack Paths" icon="🔗" onClick={() => onNavigate('tools')} />
              <QuickLink label="Evidence"     icon="📸" onClick={() => onNavigate('tools')} />
            </div>
          </div>
        </div>
      </div>

      {/* Severity distribution + Target risk */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {findings.length > 0 && (
          <div className="card p-5">
            <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3 flex items-center gap-1.5">
              <BarChart3 size={12} />
              Distribuição por Severidade
            </h2>
            <SeverityBar findings={findings} />
          </div>
        )}

        {targetRisks.length > 0 && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                <TrendingUp size={12} />
                Risk Score por Alvo
              </h2>
              <button onClick={() => onNavigate('targets')} className="btn-ghost text-xs flex items-center gap-1">
                Ver <ArrowRight size={11} />
              </button>
            </div>
            <div className="space-y-2">
              {targetRisks.map(t => {
                const maxScore = targetRisks[0]?.score || 1
                const pct = Math.min(100, Math.round((t.score / maxScore) * 100))
                return (
                  <div key={t.id} className="flex items-center gap-3">
                    <div className="w-28 truncate text-xs text-slate-300 shrink-0">{t.name}</div>
                    <div className="flex-1 h-2 bg-cyber-panel rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${t.risk.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className={`text-[10px] font-medium w-12 text-right shrink-0 ${t.risk.cls}`}>{t.risk.label}</span>
                    <span className="text-[10px] text-slate-600 w-12 text-right shrink-0">{t.count} find{t.count !== 1 ? 's' : ''}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Methodology progress summary */}
      <MethodologyProgress />
    </>
  )
}

function MethodologyProgress() {
  const [progress] = useLocalStorage('pa::methodology-progress', {})
  const keys = Object.keys(progress)
  if (keys.length === 0) return null

  const entries = keys.map(k => {
    const checked = Object.values(progress[k]).filter(Boolean).length
    const total = Object.keys(progress[k]).length
    return { key: k, checked, total, pct: total > 0 ? Math.round((checked / total) * 100) : 0 }
  }).sort((a, b) => b.pct - a.pct).slice(0, 4)

  return (
    <div className="card p-5">
      <div className="flex items-center gap-1.5 mb-3">
        <CheckSquare size={13} className="text-cyber-accent" />
        <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Progresso das Metodologias</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {entries.map(({ key, checked, total, pct }) => {
          const name = key.split('::')[0].replace('owasp-web', 'OWASP Web').replace('owasp-api', 'OWASP API')
            .replace('network', 'Network').replace('cloud-aws', 'AWS Cloud').replace('mobile-android', 'Android')
          const tag = key.split('::')[1] || 'Default'
          return (
            <div key={key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 truncate">{name} <span className="text-slate-600">/ {tag}</span></span>
                <span className={`font-mono ${pct === 100 ? 'text-green-400' : 'text-slate-400'}`}>{pct}%</span>
              </div>
              <div className="h-1.5 bg-cyber-panel rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: pct === 100 ? '#22c55e' : '#00ff88' }}
                />
              </div>
              <div className="text-[10px] text-slate-600">{checked}/{total} itens</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
