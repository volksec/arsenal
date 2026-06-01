import { useState } from 'react'
import { GitMerge, Plus, Trash2, ChevronUp, ChevronDown, X, Download, GripVertical } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'

const STEP_TYPES = [
  { id: 'recon',      label: 'Recon',        color: '#6366f1' },
  { id: 'initial',    label: 'Initial Access', color: '#ec4899' },
  { id: 'execution',  label: 'Execution',    color: '#f97316' },
  { id: 'privesc',    label: 'Priv Esc',     color: '#eab308' },
  { id: 'lateral',    label: 'Lateral Move', color: '#f59e0b' },
  { id: 'persistence',label: 'Persistence',  color: '#22c55e' },
  { id: 'discovery',  label: 'Discovery',    color: '#84cc16' },
  { id: 'collection', label: 'Collection',   color: '#10b981' },
  { id: 'exfil',      label: 'Exfiltration', color: '#a855f7' },
  { id: 'impact',     label: 'Impact',       color: '#ef4444' },
  { id: 'other',      label: 'Other',        color: '#64748b' },
]

function newPath() {
  return {
    id: crypto.randomUUID(),
    name: 'Untitled Attack Path',
    objective: '',
    steps: [],
    createdAt: new Date().toISOString(),
  }
}

function newStep() {
  return {
    id: crypto.randomUUID(),
    type: 'initial',
    title: '',
    technique: '',
    tool: '',
    outcome: '',
    notes: '',
    findingId: '',
  }
}

export default function AttackPathBuilder() {
  const [paths, setPaths] = useLocalStorage('pa::attack-paths', [])
  const [findings] = useLocalStorage('pa::findings', [])
  const [selectedPath, setSelectedPath] = useState(null)
  const [editingStep, setEditingStep] = useState(null)
  const [showPathForm, setShowPathForm] = useState(false)
  const [newPathName, setNewPathName] = useState('')
  const [newPathObjective, setNewPathObjective] = useState('')

  const path = paths.find(p => p.id === selectedPath)

  const handleCreatePath = () => {
    const p = { ...newPath(), name: newPathName || 'Untitled Attack Path', objective: newPathObjective }
    setPaths([...paths, p])
    setSelectedPath(p.id)
    setShowPathForm(false)
    setNewPathName('')
    setNewPathObjective('')
  }

  const handleDeletePath = (id) => {
    setPaths(paths.filter(p => p.id !== id))
    if (selectedPath === id) setSelectedPath(null)
  }

  const updatePath = (updates) => {
    setPaths(paths.map(p => p.id === selectedPath ? { ...p, ...updates } : p))
  }

  const handleAddStep = () => {
    const step = newStep()
    updatePath({ steps: [...(path?.steps || []), step] })
    setEditingStep(step.id)
  }

  const handleUpdateStep = (stepId, updates) => {
    updatePath({
      steps: path.steps.map(s => s.id === stepId ? { ...s, ...updates } : s)
    })
  }

  const handleDeleteStep = (stepId) => {
    updatePath({ steps: path.steps.filter(s => s.id !== stepId) })
    if (editingStep === stepId) setEditingStep(null)
  }

  const handleMoveStep = (stepId, dir) => {
    const steps = [...path.steps]
    const idx = steps.findIndex(s => s.id === stepId)
    if (idx < 0) return
    const target = idx + dir
    if (target < 0 || target >= steps.length) return
    ;[steps[idx], steps[target]] = [steps[target], steps[idx]]
    updatePath({ steps })
  }

  const handleExport = () => {
    if (!path) return
    const lines = [
      `# Attack Path: ${path.name}`,
      `**Objective:** ${path.objective || '—'}`,
      `**Date:** ${new Date(path.createdAt).toLocaleDateString()}`,
      '',
      '## Steps',
      '',
    ]
    path.steps.forEach((step, i) => {
      const type = STEP_TYPES.find(t => t.id === step.type)
      lines.push(`### Step ${i + 1}: ${step.title || '(untitled)'}`)
      lines.push(`**Phase:** ${type?.label || step.type}`)
      if (step.technique) lines.push(`**Technique:** ${step.technique}`)
      if (step.tool) lines.push(`**Tool:** ${step.tool}`)
      if (step.outcome) lines.push(`**Outcome:** ${step.outcome}`)
      if (step.notes) lines.push(`**Notes:** ${step.notes}`)
      lines.push('')
    })

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `attack-path-${path.name.replace(/\s+/g, '-').toLowerCase()}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const editStep = path?.steps.find(s => s.id === editingStep)

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <GitMerge size={18} className="text-cyber-accent" />
            <h2 className="text-sm font-semibold text-slate-200">Attack Path Builder</h2>
          </div>
          <button
            onClick={() => setShowPathForm(true)}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus size={13} />
            New Path
          </button>
        </div>

        {showPathForm && (
          <div className="mb-4 p-4 bg-cyber-panel border border-cyber-border rounded-md space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Path Name</label>
              <input
                autoFocus
                value={newPathName}
                onChange={e => setNewPathName(e.target.value)}
                placeholder="e.g. External to Domain Admin"
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
                onKeyDown={e => e.key === 'Enter' && handleCreatePath()}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Objective</label>
              <input
                value={newPathObjective}
                onChange={e => setNewPathObjective(e.target.value)}
                placeholder="e.g. Full domain compromise via unauthenticated RCE"
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowPathForm(false)} className="text-xs text-slate-500 hover:text-slate-300 px-3 py-1.5">Cancel</button>
              <button onClick={handleCreatePath} className="btn-primary px-4 py-1.5 text-xs">Create</button>
            </div>
          </div>
        )}

        {paths.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm">
            No attack paths yet. Create one to document your exploitation chain.
          </div>
        ) : (
          <div className="space-y-2">
            {paths.map(p => (
              <div
                key={p.id}
                onClick={() => setSelectedPath(p.id === selectedPath ? null : p.id)}
                className={`flex items-center justify-between px-4 py-3 rounded-md border cursor-pointer transition-all ${
                  selectedPath === p.id
                    ? 'border-cyber-accent bg-cyber-accent/5'
                    : 'border-cyber-border hover:border-cyber-accent/30 hover:bg-cyber-panel/40'
                }`}
              >
                <div>
                  <div className="text-sm font-medium text-slate-200">{p.name}</div>
                  {p.objective && (
                    <div className="text-[10px] text-slate-500 mt-0.5">{p.objective}</div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-slate-500">{p.steps.length} steps</span>
                  <button
                    onClick={e => { e.stopPropagation(); handleDeletePath(p.id) }}
                    className="text-slate-600 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {path && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <input
                value={path.name}
                onChange={e => updatePath({ name: e.target.value })}
                className="text-base font-semibold text-slate-200 bg-transparent border-none outline-none focus:underline decoration-cyber-accent/50 w-full"
              />
              <input
                value={path.objective}
                onChange={e => updatePath({ objective: e.target.value })}
                placeholder="Objective..."
                className="text-xs text-slate-500 bg-transparent border-none outline-none w-full mt-0.5 placeholder-slate-700"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleExport}
                disabled={path.steps.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-cyber-border rounded-md text-slate-300 hover:border-cyber-accent/50 disabled:opacity-40 transition-colors"
              >
                <Download size={12} />
                Export MD
              </button>
              <button
                onClick={handleAddStep}
                className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Plus size={13} />
                Add Step
              </button>
            </div>
          </div>

          {path.steps.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm border border-dashed border-cyber-border rounded-md">
              No steps yet. Add the first step of your attack chain.
            </div>
          ) : (
            <div className="space-y-2">
              {path.steps.map((step, idx) => {
                const stepType = STEP_TYPES.find(t => t.id === step.type) || STEP_TYPES[STEP_TYPES.length - 1]
                const isEditing = editingStep === step.id
                const linkedFinding = findings.find(f => f.id === step.findingId)

                return (
                  <div key={step.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-1"
                        style={{ backgroundColor: stepType.color + 'cc' }}
                      >
                        {idx + 1}
                      </div>
                      {idx < path.steps.length - 1 && (
                        <div className="w-px flex-1 mt-1 mb-1" style={{ backgroundColor: stepType.color + '44' }} />
                      )}
                    </div>

                    <div className="flex-1 border border-cyber-border rounded-md overflow-hidden mb-2">
                      <div
                        onClick={() => setEditingStep(isEditing ? null : step.id)}
                        className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-cyber-panel/50 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0"
                            style={{ backgroundColor: stepType.color + '22', color: stepType.color }}
                          >
                            {stepType.label}
                          </span>
                          <span className="text-xs text-slate-200 truncate">
                            {step.title || <span className="text-slate-500 italic">Untitled step</span>}
                          </span>
                          {step.technique && (
                            <span className="text-[10px] text-slate-500 hidden sm:block truncate">— {step.technique}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            onClick={e => { e.stopPropagation(); handleMoveStep(step.id, -1) }}
                            disabled={idx === 0}
                            className="text-slate-600 hover:text-slate-300 disabled:opacity-30 transition-colors"
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); handleMoveStep(step.id, 1) }}
                            disabled={idx === path.steps.length - 1}
                            className="text-slate-600 hover:text-slate-300 disabled:opacity-30 transition-colors"
                          >
                            <ChevronDown size={13} />
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); handleDeleteStep(step.id) }}
                            className="text-slate-600 hover:text-red-400 transition-colors ml-1"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="border-t border-cyber-border p-3 space-y-3 bg-cyber-panel/30">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">Phase</label>
                              <select
                                value={step.type}
                                onChange={e => handleUpdateStep(step.id, { type: e.target.value })}
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
                              >
                                {STEP_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">Title</label>
                              <input
                                autoFocus
                                value={step.title}
                                onChange={e => handleUpdateStep(step.id, { title: e.target.value })}
                                placeholder="e.g. SQL Injection on /login"
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">ATT&CK Technique</label>
                              <input
                                value={step.technique}
                                onChange={e => handleUpdateStep(step.id, { technique: e.target.value })}
                                placeholder="e.g. T1190, T1078..."
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 font-mono placeholder-slate-600"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">Tool / Payload</label>
                              <input
                                value={step.tool}
                                onChange={e => handleUpdateStep(step.id, { tool: e.target.value })}
                                placeholder="e.g. sqlmap, Burp Suite..."
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block mb-1">Outcome</label>
                            <input
                              value={step.outcome}
                              onChange={e => handleUpdateStep(step.id, { outcome: e.target.value })}
                              placeholder="e.g. Obtained admin credentials from users table"
                              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">Link to Finding</label>
                              <select
                                value={step.findingId}
                                onChange={e => handleUpdateStep(step.id, { findingId: e.target.value })}
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
                              >
                                <option value="">— None —</option>
                                {findings.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-1">Notes</label>
                              <input
                                value={step.notes}
                                onChange={e => handleUpdateStep(step.id, { notes: e.target.value })}
                                placeholder="Any additional context..."
                                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
                              />
                            </div>
                          </div>
                          {linkedFinding && (
                            <div className="text-[10px] text-slate-500 flex items-center gap-1">
                              Linked: <span className="text-cyber-accent">{linkedFinding.title}</span>
                              <span className="text-slate-600">({linkedFinding.severity})</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div className="card p-4">
        <div className="flex flex-wrap gap-3 text-[10px] text-slate-500">
          {STEP_TYPES.map(t => (
            <span key={t.id} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
              {t.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
