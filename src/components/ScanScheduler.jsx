import { useState, useEffect, useCallback } from 'react'
import {
  CalendarClock, Plus, Trash2, Play, Pause, RotateCcw,
  Clock, Target, Check, X, Loader2, AlertTriangle, CheckCircle,
  ChevronDown,
} from 'lucide-react'
import { api } from '../lib/api.js'
import { useLocalStorage } from '../hooks/useLocalStorage.js'

// ─── Cron presets ─────────────────────────────────────────────────────────────
const PRESETS = [
  { label: 'A cada hora',       cron: '0 * * * *' },
  { label: 'A cada 6 horas',    cron: '0 */6 * * *' },
  { label: 'A cada 12 horas',   cron: '0 */12 * * *' },
  { label: 'Diariamente (03h)', cron: '0 3 * * *' },
  { label: 'Semanalmente',      cron: '0 3 * * 1' },
  { label: 'Personalizado',     cron: '' },
]

const PIPELINE_STEPS = [
  { id: 'subdomain_enum',       label: 'Subdomain Enum' },
  { id: 'dns_probe',            label: 'DNS Probe' },
  { id: 'http_probe',           label: 'HTTP Probe' },
  { id: 'screenshot',           label: 'Screenshot' },
  { id: 'web_discovery',        label: 'Web Discovery' },
  { id: 'port_scan_nmap',       label: 'Port Scan (Nmap)' },
  { id: 'subdomain_takeover',   label: 'Takeover Check' },
  { id: 'js_secret_finder',     label: 'JS Secrets' },
  { id: 'cloud_asset_discovery',label: 'Cloud Assets' },
  { id: 'vuln_scan_nuclei',     label: 'Nuclei Scan' },
  { id: 'vuln_scan_nikto',      label: 'Nikto Scan' },
]

function parseCron(cron) {
  try {
    const [min, hour, dom, mon, dow] = cron.trim().split(' ')
    if (cron === '0 * * * *')   return 'A cada hora'
    if (cron === '0 */6 * * *') return 'A cada 6h'
    if (cron === '0 */12 * * *') return 'A cada 12h'
    if (cron === '0 3 * * *')   return 'Diariamente às 03h'
    if (cron === '0 3 * * 1')   return 'Toda segunda às 03h'
    return cron
  } catch { return cron }
}

function nextRun(cron) {
  // Very simplified - just show "próximo" based on preset
  if (cron === '0 * * * *') {
    const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1)
    return d.toLocaleString()
  }
  if (cron === '0 3 * * *') {
    const d = new Date(); d.setHours(3, 0, 0, 0)
    if (d < new Date()) d.setDate(d.getDate() + 1)
    return d.toLocaleString()
  }
  return '—'
}

// ─── Scheduler stored in localStorage (no backend dependency) ─────────────────
function useScheduler() {
  const [schedules, setSchedules] = useLocalStorage('pa::scan-schedules', [])

  function addSchedule(schedule) {
    setSchedules(prev => [...prev, { ...schedule, id: `sch_${Date.now()}`, createdAt: new Date().toISOString(), enabled: true, lastRun: null, runCount: 0 }])
  }

  function toggleSchedule(id) {
    setSchedules(prev => prev.map(s => s.id === id ? { ...s, enabled: !s.enabled } : s))
  }

  function deleteSchedule(id) {
    setSchedules(prev => prev.filter(s => s.id !== id))
  }

  function updateLastRun(id) {
    setSchedules(prev => prev.map(s => s.id === id ? { ...s, lastRun: new Date().toISOString(), runCount: (s.runCount || 0) + 1 } : s))
  }

  return { schedules, addSchedule, toggleSchedule, deleteSchedule, updateLastRun }
}

// ─── Check if a schedule should run now (simplified cron matching) ─────────────
function shouldRunNow(schedule) {
  if (!schedule.enabled || !schedule.lastRun) return false
  const last = new Date(schedule.lastRun)
  const now = new Date()
  const diffMin = (now - last) / 60000
  // Parse cron for interval
  const cron = schedule.cron
  if (cron === '0 * * * *')    return diffMin >= 60
  if (cron === '0 */6 * * *')  return diffMin >= 360
  if (cron === '0 */12 * * *') return diffMin >= 720
  if (cron === '0 3 * * *')    return diffMin >= 1440
  if (cron === '0 3 * * 1')    return diffMin >= 10080
  return false
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ScanScheduler({ backendOnline }) {
  const { schedules, addSchedule, toggleSchedule, deleteSchedule, updateLastRun } = useScheduler()
  const [showForm, setShowForm] = useState(false)
  const [runningIds, setRunningIds] = useState(new Set())
  const [results, setResults] = useState({}) // id -> { status, jobId }

  // Form state
  const [formTarget, setFormTarget] = useState('')
  const [formPreset, setFormPreset] = useState(0)
  const [formCron, setFormCron]     = useState('0 3 * * *')
  const [formSteps, setFormSteps]   = useState(
    new Set(PIPELINE_STEPS.slice(0, 5).map(s => s.id))
  )
  const [formError, setFormError]   = useState('')

  function handlePresetChange(idx) {
    setFormPreset(idx)
    if (PRESETS[idx].cron) setFormCron(PRESETS[idx].cron)
  }

  function toggleStep(id) {
    setFormSteps(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function handleAdd(e) {
    e.preventDefault()
    if (!formTarget.trim()) { setFormError('Informe o domínio alvo'); return }
    if (!formCron.trim())   { setFormError('Selecione ou informe o cron'); return }
    if (formSteps.size === 0) { setFormError('Selecione pelo menos 1 step'); return }
    addSchedule({
      target: formTarget.trim(),
      cron: formCron.trim(),
      steps: [...formSteps],
      label: parseCron(formCron.trim()),
    })
    setFormTarget(''); setFormError(''); setShowForm(false)
  }

  async function runNow(schedule) {
    if (!backendOnline) return
    setRunningIds(prev => new Set([...prev, schedule.id]))
    setResults(prev => ({ ...prev, [schedule.id]: { status: 'running' } }))
    try {
      const job = await api.createJob(schedule.target, schedule.steps, {})
      updateLastRun(schedule.id)
      setResults(prev => ({ ...prev, [schedule.id]: { status: 'started', jobId: job.id } }))
    } catch (err) {
      setResults(prev => ({ ...prev, [schedule.id]: { status: 'error', msg: err.message } }))
    } finally {
      setRunningIds(prev => { const n = new Set(prev); n.delete(schedule.id); return n })
      setTimeout(() => setResults(prev => { const n = { ...prev }; delete n[schedule.id]; return n }), 5000)
    }
  }

  // Auto-run check every 5 minutes
  useEffect(() => {
    if (!backendOnline) return
    const check = async () => {
      for (const s of schedules) {
        if (shouldRunNow(s) && !runningIds.has(s.id)) {
          await runNow(s)
        }
      }
    }
    check()
    const iv = setInterval(check, 5 * 60 * 1000)
    return () => clearInterval(iv)
  }, [schedules, backendOnline])

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CalendarClock className="w-6 h-6 text-cyber-accent" />
          <h1 className="text-xl font-bold text-slate-100">Scan Scheduler</h1>
          {schedules.length > 0 && (
            <span className="badge bg-cyber-accent/15 text-cyber-accent border-cyber-accent/20 text-xs">
              {schedules.filter(s => s.enabled).length} ativos
            </span>
          )}
        </div>
        <button
          className="btn-primary flex items-center gap-1.5 text-sm"
          onClick={() => setShowForm(true)}
          disabled={showForm}
        >
          <Plus className="w-4 h-4" /> Agendar Scan
        </button>
      </div>

      {!backendOnline && (
        <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <p className="text-sm text-yellow-400">Backend offline — conecte-se para executar scans automáticos. Os agendamentos serão salvos localmente.</p>
        </div>
      )}

      {/* New schedule form */}
      {showForm && (
        <div className="card border border-cyber-accent/30 bg-cyber-accent/3 p-5 space-y-4 animate-fade-in">
          <h2 className="text-sm font-semibold text-slate-200">Novo Agendamento</h2>
          <form onSubmit={handleAdd} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label text-xs">Alvo (domínio)</label>
                <input
                  className="input w-full font-mono text-sm"
                  value={formTarget}
                  onChange={e => setFormTarget(e.target.value)}
                  placeholder="example.com"
                  autoFocus
                />
              </div>
              <div>
                <label className="label text-xs">Frequência</label>
                <select
                  className="input w-full text-sm"
                  value={formPreset}
                  onChange={e => handlePresetChange(Number(e.target.value))}
                >
                  {PRESETS.map((p, i) => (
                    <option key={i} value={i}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {PRESETS[formPreset].cron === '' && (
              <div>
                <label className="label text-xs">Expressão Cron</label>
                <input
                  className="input w-full font-mono text-sm"
                  value={formCron}
                  onChange={e => setFormCron(e.target.value)}
                  placeholder="0 3 * * *"
                />
                <p className="text-[10px] text-slate-600 mt-1">Formato: min hora dia-do-mês mês dia-da-semana</p>
              </div>
            )}

            <div>
              <label className="label text-xs mb-2 block">Pipeline Steps</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PIPELINE_STEPS.map(step => (
                  <label key={step.id} className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer text-xs transition-colors select-none ${
                    formSteps.has(step.id)
                      ? 'border-cyber-accent/40 bg-cyber-accent/5 text-slate-200'
                      : 'border-cyber-border text-slate-500 hover:border-slate-500'
                  }`}>
                    <input
                      type="checkbox"
                      className="accent-cyan-400 w-3 h-3"
                      checked={formSteps.has(step.id)}
                      onChange={() => toggleStep(step.id)}
                    />
                    {step.label}
                  </label>
                ))}
              </div>
            </div>

            {formError && <p className="text-red-400 text-xs">{formError}</p>}

            <div className="flex items-center gap-2 justify-end">
              <button type="button" className="btn-ghost text-sm" onClick={() => { setShowForm(false); setFormError('') }}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary text-sm flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4" /> Agendar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule list */}
      {schedules.length === 0 ? (
        <div className="card border border-cyber-border flex flex-col items-center justify-center py-16 text-slate-600 gap-2">
          <CalendarClock className="w-10 h-10 opacity-30" />
          <p className="text-sm">Nenhum scan agendado.</p>
          <p className="text-xs">Crie um agendamento para automatizar recon recorrente.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {schedules.map(schedule => {
            const isRunning = runningIds.has(schedule.id)
            const result = results[schedule.id]
            return (
              <div key={schedule.id} className="card border border-cyber-border p-4 space-y-3 animate-fade-in">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-2 h-2 rounded-full shrink-0 mt-1 ${schedule.enabled ? 'bg-green-400' : 'bg-slate-600'}`} />
                    <div className="min-w-0">
                      <div className="font-mono text-sm text-slate-200 truncate">{schedule.target}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                        <Clock className="w-3 h-3" />
                        <span>{schedule.label || parseCron(schedule.cron)}</span>
                        {schedule.lastRun && (
                          <>
                            <span className="text-slate-700">·</span>
                            <span>Última execução: {new Date(schedule.lastRun).toLocaleString()}</span>
                          </>
                        )}
                        {schedule.runCount > 0 && (
                          <>
                            <span className="text-slate-700">·</span>
                            <span>{schedule.runCount} execuçõe{schedule.runCount !== 1 ? 's' : ''}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Run now */}
                    <button
                      onClick={() => runNow(schedule)}
                      disabled={isRunning || !backendOnline}
                      className="p-1.5 rounded border border-cyber-border text-slate-400 hover:text-cyber-accent hover:border-cyber-accent/50 disabled:opacity-40 transition-colors"
                      title="Executar agora"
                    >
                      {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    {/* Toggle */}
                    <button
                      onClick={() => toggleSchedule(schedule.id)}
                      className={`p-1.5 rounded border transition-colors ${
                        schedule.enabled
                          ? 'border-green-500/30 text-green-400 hover:bg-green-500/10'
                          : 'border-cyber-border text-slate-500 hover:border-slate-500'
                      }`}
                      title={schedule.enabled ? 'Pausar' : 'Ativar'}
                    >
                      {schedule.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    {/* Delete */}
                    <button
                      onClick={() => deleteSchedule(schedule.id)}
                      className="p-1.5 rounded border border-cyber-border text-slate-500 hover:text-red-400 hover:border-red-500/30 transition-colors"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Steps badges */}
                <div className="flex flex-wrap gap-1">
                  {(schedule.steps || []).map(stepId => {
                    const step = PIPELINE_STEPS.find(s => s.id === stepId)
                    return (
                      <span key={stepId} className="text-[9px] px-1.5 py-0.5 bg-cyber-panel border border-cyber-border rounded text-slate-400">
                        {step?.label || stepId}
                      </span>
                    )
                  })}
                </div>

                {/* Result feedback */}
                {result && (
                  <div className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-md border ${
                    result.status === 'started' ? 'bg-green-500/10 border-green-500/30 text-green-400' :
                    result.status === 'running' ? 'bg-cyber-accent/10 border-cyber-accent/30 text-cyber-accent' :
                    'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}>
                    {result.status === 'started' && <><CheckCircle className="w-3.5 h-3.5" /> Job iniciado: {result.jobId}</>}
                    {result.status === 'running' && <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Iniciando scan...</>}
                    {result.status === 'error'   && <><AlertTriangle className="w-3.5 h-3.5" /> Erro: {result.msg}</>}
                  </div>
                )}

                {/* Next run */}
                <div className="text-[10px] text-slate-600 flex items-center gap-1.5">
                  <CalendarClock className="w-3 h-3" />
                  Próxima execução estimada: {nextRun(schedule.cron)}
                  {!schedule.enabled && <span className="text-yellow-600 ml-2">— pausado</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Info box */}
      <div className="card p-4 border-cyber-border/50">
        <div className="flex items-start gap-3 text-xs text-slate-500">
          <CalendarClock className="w-4 h-4 shrink-0 mt-0.5 text-slate-600" />
          <div className="space-y-1">
            <p>Os agendamentos são verificados a cada 5 minutos enquanto a aplicação está aberta.</p>
            <p>Para execução contínua em background, configure um cron job no servidor que chame o endpoint <code className="font-mono text-slate-400">POST /api/jobs/</code> com o alvo e steps desejados.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
