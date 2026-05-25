import { LayoutDashboard, Target, Bug, ShieldAlert, Trophy, Clock, ArrowRight } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { SEVERITY, STATUS, formatDate } from '../lib/utils.js'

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

  return (
    <>
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        subtitle="Visão geral do seu pipeline de bug bounty e pentest"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard icon={Target} label="Alvos ativos" value={stats.targets} />
        <StatCard icon={Bug} label="Findings totais" value={stats.findings} />
        <StatCard icon={ShieldAlert} label="Críticos / Altos" value={`${stats.critical} / ${stats.high}`} accent="text-red-400" />
        <StatCard icon={Trophy} label="Resolvidos" value={stats.resolved} accent="text-cyber-success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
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
