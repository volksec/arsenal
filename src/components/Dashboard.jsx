import { LayoutDashboard, Target, Bug, ShieldAlert, Trophy, Clock, ArrowRight, AlertTriangle } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { SEVERITY, STATUS, formatDate } from '../lib/utils.js'

const SEV_SCORE  = { critical: 10, high: 6, medium: 3, low: 1, info: 0.25 }
const STAT_MULT  = { open: 1, confirmed: 1, triaging: 0.8, reported: 0.5, resolved: 0, duplicate: 0, wont_fix: 0.1 }

function targetRiskScore(findings) {
  return findings.reduce((sum, f) => {
    const sev = SEV_SCORE[f.severity] ?? 1
    const mult = STAT_MULT[f.status] ?? 1
    return sum + sev * mult
  }, 0)
}

function riskLabel(score) {
  if (score >= 50) return { label: 'Crítico', cls: 'text-red-400' }
  if (score >= 20) return { label: 'Alto',    cls: 'text-orange-400' }
  if (score >= 8)  return { label: 'Médio',   cls: 'text-yellow-400' }
  if (score > 0)   return { label: 'Baixo',   cls: 'text-blue-400' }
  return                  { label: 'Limpo',   cls: 'text-green-400' }
}

function StatCard({ icon: Icon, label, value, accent = 'text-cyber-accent' }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500">{label}</div>
          <div className="text-2xl font-semibold mt-1 text-slate-100">{value}</div>
        </div>
        <div className={'p-2 rounded-md bg-cyber-panel border border-cyber-border ' + accent}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  )
}

export default function Dashboard({ onNavigate }) {
  const [targets] = useLocalStorage('pa::targets', [])
  const [findings] = useLocalStorage('pa::findings', [])

  const stats = {
    targets: targets.length,
    findings: findings.length,
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    resolved: findings.filter((f) => f.status === 'resolved').length,
    open: findings.filter((f) => ['open', 'triaging', 'confirmed', 'reported'].includes(f.status)).length
  }

  const recent = [...findings]
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, 6)

  // Target risk scores
  const targetRisks = targets.map(t => {
    const tf = findings.filter(f => f.targetId === t.id || f.targetName === t.name)
    const score = targetRiskScore(tf)
    return { ...t, score, risk: riskLabel(score), count: tf.length }
  }).sort((a, b) => b.score - a.score).slice(0, 6)

  // Overdue SLA
  const today = new Date(); today.setHours(0,0,0,0)
  const overdue = findings.filter(f => f.dueDate && new Date(f.dueDate) < today && f.status !== 'resolved')

  return (
    <>
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        subtitle="Visão geral do seu pipeline de bug bounty e pentest"
      />

      {overdue.length > 0 && (
        <div className="mb-4 card p-3 border-red-500/30 bg-red-500/5 flex items-center gap-2">
          <AlertTriangle size={14} className="text-red-400 shrink-0" />
          <span className="text-sm text-red-400 font-medium">{overdue.length} finding{overdue.length !== 1 ? 's' : ''} com SLA vencido</span>
          <button onClick={() => onNavigate('findings')} className="ml-auto text-xs text-red-400/70 hover:text-red-400 underline">
            Ver findings →
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard icon={Target} label="Alvos ativos" value={stats.targets} />
        <StatCard icon={Bug} label="Findings totais" value={stats.findings} />
        <StatCard icon={ShieldAlert} label="Críticos / Altos" value={`${stats.critical} / ${stats.high}`} accent="text-red-400" />
        <StatCard icon={Trophy} label="Resolvidos" value={stats.resolved} accent="text-cyber-success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm uppercase tracking-wider text-slate-400 font-semibold">Findings recentes</h2>
            <button onClick={() => onNavigate('findings')} className="btn-ghost text-xs">
              Ver todos <ArrowRight size={14} />
            </button>
          </div>
          {recent.length === 0 ? (
            <EmptyHint
              text="Nenhum finding registrado ainda. Cadastre um alvo e comece a documentar suas descobertas."
              cta="Cadastrar alvo"
              onClick={() => onNavigate('targets')}
            />
          ) : (
            <ul className="divide-y divide-cyber-border">
              {recent.map((f) => (
                <li key={f.id} className="py-3 flex items-start gap-3">
                  <span className={'badge ' + SEVERITY[f.severity]?.cls}>
                    {SEVERITY[f.severity]?.label || f.severity}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-slate-100 truncate">{f.title}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <Clock size={11} /> {formatDate(f.updatedAt || f.createdAt)}
                      {f.targetName && <span className="chip">{f.targetName}</span>}
                    </div>
                  </div>
                  <span className={'badge ' + STATUS[f.status]?.color}>{STATUS[f.status]?.label || f.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-sm uppercase tracking-wider text-slate-400 font-semibold mb-3">Atalhos</h2>
          <div className="grid grid-cols-2 gap-2">
            <QuickLink label="Payloads" icon="⚡" onClick={() => onNavigate('payloads')} />
            <QuickLink label="Checklists" icon="✅" onClick={() => onNavigate('checklists')} />
            <QuickLink label="Recon" icon="🛰️" onClick={() => onNavigate('recon')} />
            <QuickLink label="Tools" icon="🧰" onClick={() => onNavigate('tools')} />
            <QuickLink label="Templates" icon="📄" onClick={() => onNavigate('reports')} />
            <QuickLink label="Targets" icon="🎯" onClick={() => onNavigate('targets')} />
          </div>
          <div className="mt-5 text-[11px] text-slate-500 leading-relaxed">
            Todos os dados ficam salvos no <span className="text-slate-300">localStorage</span> do seu navegador.
            Use o menu lateral para exportar/importar backups em JSON.
          </div>
        </div>
      </div>

      {/* Severity Distribution */}
      {findings.length > 0 && (
        <div className="card p-5 mb-4">
          <h2 className="text-sm uppercase tracking-wider text-slate-400 font-semibold mb-3">Distribuição de Severidade</h2>
          <div className="space-y-2">
            {[
              { key: 'critical', label: 'Critical', bar: 'bg-red-500/70',    text: 'text-red-400' },
              { key: 'high',     label: 'High',     bar: 'bg-orange-500/70', text: 'text-orange-400' },
              { key: 'medium',   label: 'Medium',   bar: 'bg-yellow-500/70', text: 'text-yellow-400' },
              { key: 'low',      label: 'Low',      bar: 'bg-blue-500/70',   text: 'text-blue-400' },
              { key: 'info',     label: 'Info',     bar: 'bg-slate-500/60',  text: 'text-slate-400' },
            ].map(({ key, label, bar, text }) => {
              const n = findings.filter(f => f.severity === key).length
              const pct = findings.length > 0 ? Math.round((n / findings.length) * 100) : 0
              if (n === 0) return null
              return (
                <div key={key} className="flex items-center gap-3">
                  <div className={`w-16 text-xs font-medium shrink-0 text-right ${text}`}>{label}</div>
                  <div className="flex-1 h-2 bg-cyber-panel rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${bar}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="w-10 text-right text-[10px] text-slate-500 shrink-0">{n}</div>
                  <div className="w-9 text-right text-[10px] text-slate-600 shrink-0">{pct}%</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Target Risk Scoring */}
      {targetRisks.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm uppercase tracking-wider text-slate-400 font-semibold">Risk Score por alvo</h2>
            <button onClick={() => onNavigate('targets')} className="btn-ghost text-xs">Ver alvos <ArrowRight size={14} /></button>
          </div>
          <div className="space-y-2">
            {targetRisks.map(t => {
              const maxScore = targetRisks[0]?.score || 1
              const pct = Math.min(100, Math.round((t.score / maxScore) * 100))
              return (
                <div key={t.id} className="flex items-center gap-3">
                  <div className="w-36 truncate text-xs text-slate-300 shrink-0">{t.name}</div>
                  <div className="flex-1 h-2 bg-cyber-panel rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        t.risk.cls.includes('red') ? 'bg-red-500/70' :
                        t.risk.cls.includes('orange') ? 'bg-orange-500/70' :
                        t.risk.cls.includes('yellow') ? 'bg-yellow-500/70' :
                        t.risk.cls.includes('blue') ? 'bg-blue-500/70' : 'bg-green-500/50'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-medium w-14 text-right shrink-0 ${t.risk.cls}`}>{t.risk.label}</span>
                  <span className="text-[10px] text-slate-600 w-16 text-right shrink-0">{t.count} finding{t.count !== 1 ? 's' : ''}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}

function QuickLink({ icon, label, onClick }) {
  return (
    <button onClick={onClick} className="bg-cyber-panel border border-cyber-border rounded-md p-3 text-left hover:border-cyber-accent/40 hover:bg-cyber-card transition-colors">
      <div className="text-lg">{icon}</div>
      <div className="text-sm font-medium text-slate-200 mt-1">{label}</div>
    </button>
  )
}

function EmptyHint({ text, cta, onClick }) {
  return (
    <div className="text-center py-10">
      <div className="text-sm text-slate-400 mb-3 max-w-md mx-auto">{text}</div>
      {cta && <button onClick={onClick} className="btn-primary">{cta} <ArrowRight size={14} /></button>}
    </div>
  )
}
