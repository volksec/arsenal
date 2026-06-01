import { useState, useEffect, useRef } from 'react'
import { Plus, X, Zap } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid } from '../lib/utils.js'

const SEVERITY_OPTS = [
  { value: 'critical', label: 'Critical', cls: 'text-red-400' },
  { value: 'high',     label: 'High',     cls: 'text-orange-400' },
  { value: 'medium',   label: 'Medium',   cls: 'text-yellow-400' },
  { value: 'low',      label: 'Low',      cls: 'text-blue-400' },
  { value: 'info',     label: 'Info',     cls: 'text-slate-400' },
]

export default function QuickCapture({ onCreated }) {
  const [open, setOpen]       = useState(false)
  const [title, setTitle]     = useState('')
  const [severity, setSeverity] = useState('medium')
  const [targetId, setTargetId] = useState('')
  const [url, setUrl]         = useState('')
  const [toast, setToast]     = useState('')
  const titleRef              = useRef(null)

  const [targets] = useLocalStorage('pa::targets', [])
  const [, setFindings] = useLocalStorage('pa::findings', [])

  // Keyboard shortcut: Ctrl+Shift+N
  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey && e.shiftKey && e.key === 'N') {
        e.preventDefault()
        setOpen(o => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open && titleRef.current) {
      setTimeout(() => titleRef.current?.focus(), 50)
    }
  }, [open])

  function capture(e) {
    e.preventDefault()
    if (!title.trim()) return
    const now = new Date().toISOString()
    const target = targets.find(t => t.id === targetId)
    const finding = {
      id: uid('fnd'),
      title: title.trim(),
      severity,
      status: 'open',
      targetId: targetId || '',
      targetName: target?.name || '',
      url: url.trim(),
      scope: 'web',
      description: '',
      impact: '',
      remediation: '',
      cves: [], cwes: [], pocImages: [], comments: [], retests: [],
      notes: '', references: '', reproSteps: '', affectedComponent: '',
      cvss: '', vulnType: '', vulnTypeCustom: '', environment: '',
      dueDate: '', likelihood: '',
      createdAt: now,
      updatedAt: now,
    }
    setFindings(prev => [finding, ...prev])
    setTitle('')
    setUrl('')
    setOpen(false)
    setToast(`✓ "${finding.title}" capturado`)
    setTimeout(() => setToast(''), 3000)
    if (onCreated) onCreated(finding)
  }

  return (
    <>
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 right-4 z-50 bg-green-900/90 border border-green-500/40 text-green-300 text-xs px-3 py-2 rounded-lg shadow-xl fade-in">
          {toast}
        </div>
      )}

      {/* FAB */}
      <button
        onClick={() => setOpen(o => !o)}
        title="Quick capture finding (Ctrl+Shift+N)"
        className="fixed bottom-20 right-6 z-40 w-11 h-11 rounded-full bg-cyber-accent/90 text-cyber-bg shadow-lg hover:bg-cyber-accent transition-all flex items-center justify-center group border border-cyber-accent/50"
      >
        {open ? <X size={20} /> : <Plus size={22} />}
        <span className="absolute right-14 bg-cyber-card border border-cyber-border text-[10px] text-slate-300 px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          Quick capture (Ctrl+Shift+N)
        </span>
      </button>

      {/* Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end p-6 pb-36"
          onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
        >
          <div className="bg-cyber-card border border-cyber-border rounded-xl shadow-2xl w-80 p-4 space-y-3 fade-in">
            <div className="flex items-center gap-2 mb-1">
              <Zap size={14} className="text-cyber-accent" />
              <span className="text-sm font-semibold text-slate-100">Quick Capture</span>
              <button onClick={() => setOpen(false)} className="ml-auto text-slate-600 hover:text-slate-400">
                <X size={14} />
              </button>
            </div>

            <form onSubmit={capture} className="space-y-2">
              <input
                ref={titleRef}
                className="input w-full text-sm"
                placeholder="Título do finding *"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
              />

              <div className="grid grid-cols-2 gap-2">
                <select className="input text-xs" value={severity} onChange={e => setSeverity(e.target.value)}>
                  {SEVERITY_OPTS.map(s => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <select className="input text-xs" value={targetId} onChange={e => setTargetId(e.target.value)}>
                  <option value="">— Alvo —</option>
                  {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              <input
                className="input w-full text-xs font-mono"
                placeholder="URL (opcional)"
                value={url}
                onChange={e => setUrl(e.target.value)}
              />

              <button
                type="submit"
                disabled={!title.trim()}
                className="btn-primary w-full text-sm disabled:opacity-50"
              >
                <Plus size={14} /> Capturar finding
              </button>
            </form>

            <p className="text-[10px] text-slate-600 text-center">
              Ctrl+Shift+N · Esc para fechar
            </p>
          </div>
        </div>
      )}
    </>
  )
}
