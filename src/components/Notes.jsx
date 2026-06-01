import { useState } from 'react'
import { StickyNote, Plus, Trash2, Search, Tag, Clock } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import PageHeader from './PageHeader.jsx'

const TAG_COLORS = {
  recon: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  exploit: 'text-red-400 bg-red-500/10 border-red-500/20',
  todo: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  finding: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  misc: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
}

const TAGS = Object.keys(TAG_COLORS)

function formatTs(ts) {
  const d = new Date(ts)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function NoteCard({ note, onEdit, onDelete, selected, onSelect }) {
  return (
    <div
      className={`card p-3 cursor-pointer transition-all ${selected ? 'border-cyber-accent/50 bg-cyber-accent/5' : 'hover:border-slate-600'}`}
      onClick={() => onSelect(note.id)}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <h3 className="text-sm font-medium text-slate-200 truncate flex-1">{note.title || 'Sem título'}</h3>
        <button
          onClick={e => { e.stopPropagation(); onDelete(note.id) }}
          className="text-slate-600 hover:text-red-400 transition-colors shrink-0"
        >
          <Trash2 size={12} />
        </button>
      </div>
      <p className="text-xs text-slate-500 line-clamp-2 mb-2">{note.body || '(vazio)'}</p>
      <div className="flex items-center gap-2 flex-wrap">
        {note.tag && (
          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${TAG_COLORS[note.tag] || TAG_COLORS.misc}`}>
            {note.tag}
          </span>
        )}
        {note.target && (
          <span className="text-[10px] text-slate-600 font-mono truncate max-w-[120px]">{note.target}</span>
        )}
        <span className="text-[10px] text-slate-700 ml-auto flex items-center gap-1">
          <Clock size={9} /> {formatTs(note.updatedAt)}
        </span>
      </div>
    </div>
  )
}

export default function Notes() {
  const [notes, setNotes] = useLocalStorage('pa::notes', [])
  const [selectedId, setSelectedId] = useState(null)
  const [search, setSearch] = useState('')
  const [filterTag, setFilterTag] = useState('')

  const selected = notes.find(n => n.id === selectedId) || null

  function newNote() {
    const note = {
      id: Date.now().toString(),
      title: '',
      body: '',
      tag: 'misc',
      target: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setNotes(prev => [note, ...prev])
    setSelectedId(note.id)
  }

  function updateNote(field, value) {
    setNotes(prev => prev.map(n =>
      n.id === selectedId
        ? { ...n, [field]: value, updatedAt: new Date().toISOString() }
        : n
    ))
  }

  function deleteNote(id) {
    setNotes(prev => prev.filter(n => n.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  const filtered = notes.filter(n => {
    const q = search.toLowerCase()
    const matchSearch = !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || (n.target || '').toLowerCase().includes(q)
    const matchTag = !filterTag || n.tag === filterTag
    return matchSearch && matchTag
  })

  return (
    <>
      <PageHeader icon={StickyNote} title="Notas" subtitle="Notas rápidas por alvo ou fase do pentest" />

      <div className="flex gap-4 h-[calc(100vh-200px)]">
        {/* Sidebar */}
        <div className="w-72 shrink-0 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                className="input w-full pl-7 text-xs"
                placeholder="Buscar notas..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button onClick={newNote} className="btn-primary p-2 shrink-0">
              <Plus size={14} />
            </button>
          </div>

          {/* Tag filter */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setFilterTag('')}
              className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${!filterTag ? 'border-cyber-accent/50 text-cyber-accent' : 'border-cyber-border text-slate-500 hover:text-slate-300'}`}
            >
              Todas
            </button>
            {TAGS.map(t => (
              <button
                key={t}
                onClick={() => setFilterTag(t === filterTag ? '' : t)}
                className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${filterTag === t ? TAG_COLORS[t] : 'border-cyber-border text-slate-500 hover:text-slate-300'}`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Note list */}
          <div className="flex-1 overflow-auto space-y-2 pr-1">
            {filtered.length === 0 && (
              <div className="text-xs text-slate-600 text-center pt-8">Nenhuma nota</div>
            )}
            {filtered.map(n => (
              <NoteCard
                key={n.id}
                note={n}
                selected={n.id === selectedId}
                onSelect={setSelectedId}
                onEdit={updateNote}
                onDelete={deleteNote}
              />
            ))}
          </div>
        </div>

        {/* Editor */}
        <div className="flex-1 card p-4 flex flex-col gap-3 overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-600 gap-2">
              <StickyNote size={32} className="opacity-30" />
              <span className="text-sm">Selecione ou crie uma nota</span>
              <button onClick={newNote} className="btn-primary text-xs flex items-center gap-1.5 mt-2">
                <Plus size={13} /> Nova nota
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <input
                  className="input flex-1 text-sm font-medium"
                  placeholder="Título da nota"
                  value={selected.title}
                  onChange={e => updateNote('title', e.target.value)}
                />
                <select
                  className="input text-xs py-1.5"
                  value={selected.tag}
                  onChange={e => updateNote('tag', e.target.value)}
                >
                  {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <input
                  className="input text-xs py-1.5 w-40 font-mono"
                  placeholder="Alvo (opcional)"
                  value={selected.target}
                  onChange={e => updateNote('target', e.target.value)}
                />
              </div>
              <textarea
                className="input flex-1 font-mono text-sm resize-none leading-relaxed"
                placeholder="Conteúdo da nota… suporta texto livre, comandos, snippets"
                value={selected.body}
                onChange={e => updateNote('body', e.target.value)}
                spellCheck={false}
              />
              <div className="text-[10px] text-slate-700 flex items-center gap-1">
                <Clock size={9} /> Última edição: {formatTs(selected.updatedAt)}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
