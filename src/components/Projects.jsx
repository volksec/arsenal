import { useState, useMemo } from 'react'
import { FolderOpen, Plus, Edit3, Trash2, X, Check, Calendar, Tag } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { uid, formatDate } from '../lib/utils.js'

const COLORS = [
  'bg-cyan-500',    'bg-blue-500',  'bg-purple-500',
  'bg-green-500',   'bg-yellow-500', 'bg-orange-500',
  'bg-red-500',     'bg-pink-500',  'bg-slate-500',
]

const emptyForm = { id: '', name: '', description: '', color: 'bg-cyan-500', createdAt: '', updatedAt: '' }

export default function Projects({ activeProject, onSelectProject }) {
  const [projects, setProjects] = useLocalStorage('pa::projects', [])
  const [findings] = useLocalStorage('pa::findings', [])
  const [editing, setEditing] = useState(null)

  function startNew() {
    setEditing({ ...emptyForm })
  }

  function save() {
    if (!editing.name.trim()) { alert('Nome do projeto é obrigatório.'); return }
    const now = new Date().toISOString()
    if (editing.id) {
      setProjects(prev => prev.map(p => p.id === editing.id ? { ...editing, updatedAt: now } : p))
    } else {
      const newProj = { ...editing, id: uid('proj'), createdAt: now, updatedAt: now }
      setProjects(prev => [newProj, ...prev])
      onSelectProject(newProj.id)
    }
    setEditing(null)
  }

  function remove(id) {
    if (!confirm('Remover projeto? Os findings associados não serão excluídos.')) return
    setProjects(prev => prev.filter(p => p.id !== id))
    if (activeProject === id) onSelectProject('all')
  }

  function findingCount(id) {
    return findings.filter(f => f.project_id === id).length
  }

  return (
    <>
      <PageHeader
        icon={FolderOpen}
        title="Projetos"
        subtitle="Organize seus engagements e findings por projeto"
        actions={
          <button onClick={startNew} className="btn-primary flex items-center gap-1.5 text-sm">
            <Plus className="w-4 h-4" /> Novo Projeto
          </button>
        }
      />

      {/* Project list */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* "All Projects" card */}
        <button
          onClick={() => onSelectProject('all')}
          className={`card border p-4 text-left transition-all hover:border-cyber-accent/50 ${
            activeProject === 'all' ? 'border-cyber-accent bg-cyber-accent/5' : 'border-cyber-border'
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-3 h-3 rounded-full bg-slate-500" />
            <span className="font-semibold text-slate-200 text-sm">Todos os Projetos</span>
            {activeProject === 'all' && <Check className="w-3.5 h-3.5 text-cyber-accent ml-auto" />}
          </div>
          <p className="text-xs text-slate-500">{findings.length} findings totais</p>
        </button>

        {projects.map(proj => {
          const count = findingCount(proj.id)
          const isActive = activeProject === proj.id
          return (
            <div
              key={proj.id}
              className={`card border p-4 transition-all ${
                isActive ? 'border-cyber-accent bg-cyber-accent/5' : 'border-cyber-border'
              }`}
            >
              <div className="flex items-start gap-2 mb-2">
                <button onClick={() => onSelectProject(proj.id)} className="flex items-center gap-2 flex-1 text-left">
                  <div className={`w-3 h-3 rounded-full shrink-0 ${proj.color}`} />
                  <span className="font-semibold text-slate-200 text-sm truncate">{proj.name}</span>
                  {isActive && <Check className="w-3.5 h-3.5 text-cyber-accent shrink-0" />}
                </button>
                <button onClick={() => setEditing({ ...proj })} className="text-slate-600 hover:text-slate-300 transition-colors">
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => remove(proj.id)} className="text-slate-600 hover:text-red-400 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {proj.description && (
                <p className="text-xs text-slate-500 mb-2 line-clamp-2">{proj.description}</p>
              )}

              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="flex items-center gap-1"><Tag className="w-3 h-3" />{count} finding{count !== 1 ? 's' : ''}</span>
                <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(proj.createdAt)}</span>
              </div>
            </div>
          )
        })}

        {projects.length === 0 && (
          <div className="col-span-full text-center py-16 text-slate-600">
            <FolderOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">Nenhum projeto ainda. Crie o primeiro!</p>
          </div>
        )}
      </div>

      {/* Edit/Create modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="card border border-cyber-border w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-200">
                {editing.id ? 'Editar Projeto' : 'Novo Projeto'}
              </h2>
              <button onClick={() => setEditing(null)} className="btn-ghost p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="label">Nome *</label>
              <input
                className="input w-full"
                value={editing.name}
                onChange={e => setEditing(p => ({ ...p, name: e.target.value }))}
                placeholder="Cliente A - Q1 2025"
                autoFocus
              />
            </div>

            <div>
              <label className="label">Descrição</label>
              <textarea
                className="input w-full min-h-[64px] resize-y"
                value={editing.description}
                onChange={e => setEditing(p => ({ ...p, description: e.target.value }))}
                placeholder="Detalhes do engagement..."
              />
            </div>

            <div>
              <label className="label mb-2 block">Cor</label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map(c => (
                  <button
                    key={c}
                    onClick={() => setEditing(p => ({ ...p, color: c }))}
                    className={`w-6 h-6 rounded-full ${c} transition-transform hover:scale-110 ${
                      editing.color === c ? 'ring-2 ring-white ring-offset-1 ring-offset-cyber-bg scale-110' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="btn-secondary text-sm">Cancelar</button>
              <button onClick={save} className="btn-primary text-sm flex items-center gap-1.5">
                <Check className="w-4 h-4" /> Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
