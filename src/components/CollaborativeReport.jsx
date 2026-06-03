import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Users, Plus, Trash2, X, Save, Eye, Edit3, Loader2,
  CheckCircle, AlertTriangle, Clock, User, FileText,
  Copy, Download, Check,
} from 'lucide-react'
import DOMPurify from 'dompurify'
import { api } from '../lib/api.js'
import { useWebSocket } from '../lib/useWebSocket.js'

// Markdown renderer with DOMPurify sanitization (defense-in-depth against XSS)
function MarkdownPreview({ content }) {
  const raw = content
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<h3 class="text-base font-semibold text-slate-200 mt-4 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-lg font-semibold text-cyber-accent mt-5 mb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-xl font-bold text-slate-100 mt-6 mb-3">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-slate-200">$1</strong>')
    .replace(/\*(.+?)\*/g, '<em class="text-slate-300">$1</em>')
    .replace(/`(.+?)`/g, '<code class="bg-cyber-panel px-1 rounded text-cyber-accent font-mono text-xs">$1</code>')
    .replace(/^- (.+)$/gm, '<li class="ml-4 text-slate-300">• $1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 text-slate-300">$1. $2</li>')
    .replace(/\n\n/g, '</p><p class="text-slate-400 mb-2">')
    .replace(/\n/g, '<br/>')
  const html = DOMPurify.sanitize(`<p class="text-slate-400 mb-2">${raw}</p>`, {
    ALLOWED_TAGS: ['p','h1','h2','h3','strong','em','code','li','ul','ol','br','span','div','table','tr','td','th'],
    ALLOWED_ATTR: ['class'],
  })
  return (
    <div
      className="prose prose-invert max-w-none text-sm text-slate-400 leading-relaxed"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

// Presence indicator
function PresenceDot({ username, color }) {
  return (
    <div className="flex items-center gap-1.5" title={`${username} está editando`}>
      <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
        style={{ backgroundColor: color }}>
        {username[0].toUpperCase()}
      </div>
    </div>
  )
}

const PRESENCE_COLORS = ['#22d3ee','#a78bfa','#f97316','#ec4899','#84cc16','#fbbf24']

export default function CollaborativeReport({ backendOnline, currentUser }) {
  const [reports, setReports]         = useState([])
  const [selected, setSelected]       = useState(null)
  const [content, setContent]         = useState('')
  const [title, setTitle]             = useState('')
  const [loading, setLoading]         = useState(true)
  const [saving, setSaving]           = useState(false)
  const [saveMsg, setSaveMsg]         = useState('')
  const [mode, setMode]               = useState('edit') // 'edit' | 'preview' | 'split'
  const [presence, setPresence]       = useState({}) // { username: { color, lastSeen } }
  const [showNew, setShowNew]         = useState(false)
  const [newTitle, setNewTitle]       = useState('')
  const [conflict, setConflict]       = useState(null) // { remote, local }
  const [copied, setCopied]           = useState(false)
  const [localVersion, setLocalVersion] = useState(0)
  const saveTimer                     = useRef(null)
  const isDirty                       = useRef(false)
  const textareaRef                   = useRef(null)

  const loadReports = useCallback(async () => {
    if (!backendOnline) return
    try {
      const token = localStorage.getItem('pa::auth::token')
      const res = await fetch('/api/collab/', { headers: { Authorization: `Bearer ${token}` } })
      const data = await res.json()
      setReports(Array.isArray(data) ? data : [])
    } catch { setReports([]) }
    finally { setLoading(false) }
  }, [backendOnline])

  useEffect(() => { loadReports() }, [loadReports])

  async function selectReport(report) {
    setSelected(report)
    setContent(report.content)
    setTitle(report.title)
    setLocalVersion(report.version || 1)
    isDirty.current = false
    setSaveMsg('')
    setConflict(null)
  }

  // WebSocket handler for live updates
  const handleWsMsg = useCallback((msg) => {
    if (msg.type !== 'collab_update') return

    // Update report list
    setReports(prev => prev.map(r =>
      r.id === msg.report_id ? { ...r, content: msg.content, title: msg.title, updated_at: msg.updated_at, version: msg.version, updated_by: msg.updated_by } : r
    ))

    // Presence: mark user as active
    if (msg.updated_by && msg.updated_by !== currentUser?.username) {
      setPresence(prev => ({
        ...prev,
        [msg.updated_by]: { color: PRESENCE_COLORS[Object.keys(prev).length % PRESENCE_COLORS.length], lastSeen: Date.now() }
      }))
    }

    // If we're editing the same report
    if (selected?.id === msg.report_id && msg.updated_by !== currentUser?.username) {
      if (isDirty.current) {
        // Conflict: remote has newer version
        setConflict({ remote: msg.content, local: content, remoteVersion: msg.version })
      } else {
        // No local changes — apply remote update silently
        setContent(msg.content)
        setTitle(msg.title)
        setLocalVersion(msg.version)
        setSaveMsg(`Atualizado por ${msg.updated_by}`)
        setTimeout(() => setSaveMsg(''), 3000)
      }
    }
  }, [selected, content, currentUser])

  useWebSocket(handleWsMsg)

  // Prune stale presence (>2min)
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now()
      setPresence(prev => {
        const next = { ...prev }
        Object.entries(next).forEach(([u, d]) => {
          if (now - d.lastSeen > 120000) delete next[u]
        })
        return next
      })
    }, 30000)
    return () => clearInterval(iv)
  }, [])

  // Debounced auto-save
  function handleContentChange(val) {
    setContent(val)
    isDirty.current = true
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => saveReport(val), 2000)
  }

  async function saveReport(overrideContent) {
    if (!selected || !backendOnline) return
    const body = { content: overrideContent ?? content, title }
    setSaving(true)
    try {
      const token = localStorage.getItem('pa::auth::token')
      const res = await fetch(`/api/collab/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const updated = await res.json()
      setSelected(updated)
      setLocalVersion(updated.version)
      isDirty.current = false
      setSaveMsg('Salvo')
      setTimeout(() => setSaveMsg(''), 2000)
    } catch (err) {
      setSaveMsg(`Erro: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  async function createReport(e) {
    e.preventDefault()
    if (!newTitle.trim()) return
    const token = localStorage.getItem('pa::auth::token')
    try {
      const res = await fetch('/api/collab/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: newTitle.trim(), content: `# ${newTitle.trim()}\n\n` }),
      })
      const report = await res.json()
      setReports(prev => [...prev, report])
      selectReport(report)
      setNewTitle('')
      setShowNew(false)
    } catch (err) { alert(err.message) }
  }

  async function deleteReport(id) {
    if (!confirm('Excluir este relatório compartilhado?')) return
    const token = localStorage.getItem('pa::auth::token')
    await fetch(`/api/collab/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    setReports(prev => prev.filter(r => r.id !== id))
    if (selected?.id === id) { setSelected(null); setContent(''); setTitle('') }
  }

  function copyContent() {
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 1500)
    })
  }

  function downloadMd() {
    const blob = new Blob([content], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${title.replace(/\s+/g, '-').toLowerCase()}.md`
    a.click(); URL.revokeObjectURL(url)
  }

  function resolveConflict(useRemote) {
    if (!conflict) return
    if (useRemote) {
      setContent(conflict.remote)
      setLocalVersion(conflict.remoteVersion)
    } else {
      // Keep local — will be saved and broadcast
      saveReport(content)
    }
    setConflict(null)
    isDirty.current = !useRemote
  }

  const activePresence = Object.entries(presence)

  if (!backendOnline) {
    return (
      <div className="p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Users className="w-6 h-6 text-cyber-accent" />
          <h1 className="text-xl font-bold text-slate-100">Relatórios Colaborativos</h1>
        </div>
        <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <p className="text-sm text-yellow-400">Backend offline. Conecte-se para usar a edição colaborativa em tempo real.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen max-h-[calc(100vh-60px)] overflow-hidden">
      {/* Sidebar: report list */}
      <div className="w-64 border-r border-cyber-border flex flex-col bg-cyber-bg/50 shrink-0">
        <div className="p-3 border-b border-cyber-border">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Users size={14} className="text-cyber-accent" />
              <span className="text-xs font-semibold text-slate-300">Relatórios Compartilhados</span>
            </div>
            <button onClick={() => setShowNew(true)} className="text-cyber-accent hover:text-cyber-accent/70">
              <Plus size={14} />
            </button>
          </div>
          {showNew && (
            <form onSubmit={createReport} className="space-y-1.5 mt-2">
              <input
                autoFocus
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Título do relatório"
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600"
              />
              <div className="flex gap-1">
                <button type="submit" className="flex-1 text-[10px] bg-cyber-accent/20 text-cyber-accent py-1 rounded">Criar</button>
                <button type="button" onClick={() => setShowNew(false)} className="flex-1 text-[10px] text-slate-500 py-1 rounded">Cancelar</button>
              </div>
            </form>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
            <Loader2 size={14} className="animate-spin" />
          </div>
        ) : reports.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-slate-600 text-xs text-center px-3">
            Nenhum relatório. Crie um para começar.
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {reports.map(r => (
              <div
                key={r.id}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-md cursor-pointer transition-colors ${
                  selected?.id === r.id
                    ? 'bg-cyber-accent/15 text-cyber-accent'
                    : 'text-slate-400 hover:bg-cyber-panel hover:text-slate-200'
                }`}
                onClick={() => selectReport(r)}
              >
                <FileText size={12} className="shrink-0" />
                <span className="flex-1 text-[11px] truncate">{r.title}</span>
                <button
                  onClick={e => { e.stopPropagation(); deleteReport(r.id) }}
                  className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Active presence */}
        {activePresence.length > 0 && (
          <div className="p-3 border-t border-cyber-border">
            <div className="text-[9px] text-slate-600 uppercase tracking-wider mb-1.5">Online agora</div>
            <div className="flex gap-1 flex-wrap">
              {activePresence.map(([u, d]) => (
                <PresenceDot key={u} username={u} color={d.color} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Editor area */}
      {!selected ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-600 gap-3">
          <Users size={48} className="opacity-10" />
          <p className="text-sm">Selecione um relatório para editar</p>
          <button onClick={() => setShowNew(true)} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
            <Plus size={13} /> Novo Relatório
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-cyber-border bg-cyber-bg/80 shrink-0">
            <input
              value={title}
              onChange={e => { setTitle(e.target.value); isDirty.current = true }}
              onBlur={() => saveReport()}
              className="flex-1 bg-transparent text-sm font-semibold text-slate-200 outline-none border-none"
            />
            <div className="flex items-center gap-1.5 ml-auto">
              {/* Presence dots */}
              {activePresence.slice(0, 5).map(([u, d]) => (
                <PresenceDot key={u} username={u} color={d.color} />
              ))}
              {activePresence.length > 5 && (
                <span className="text-[10px] text-slate-500">+{activePresence.length - 5}</span>
              )}
              {/* Mode toggle */}
              {['edit', 'split', 'preview'].map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-2 py-1 text-[10px] rounded transition-colors capitalize ${
                    mode === m ? 'bg-cyber-accent/20 text-cyber-accent' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {m === 'edit' ? <Edit3 size={12} /> : m === 'preview' ? <Eye size={12} /> : '⟺'}
                </button>
              ))}
              <button onClick={copyContent} className="p-1.5 text-slate-500 hover:text-slate-300">
                {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
              </button>
              <button onClick={downloadMd} className="p-1.5 text-slate-500 hover:text-slate-300">
                <Download size={13} />
              </button>
              <button
                onClick={() => saveReport()}
                disabled={saving}
                className="flex items-center gap-1 px-3 py-1 text-xs bg-cyber-accent text-cyber-bg rounded font-medium hover:bg-cyber-accent/90 disabled:opacity-60"
              >
                {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                Salvar
              </button>
            </div>
          </div>

          {/* Status bar */}
          <div className="flex items-center gap-3 px-4 py-1 border-b border-cyber-border/50 text-[10px] text-slate-600 bg-cyber-bg/50 shrink-0">
            <span className="flex items-center gap-1">
              <Clock size={10} />
              {selected.updated_at ? new Date(selected.updated_at).toLocaleString() : '—'}
            </span>
            <span className="flex items-center gap-1">
              <User size={10} />
              {selected.updated_by || selected.created_by}
            </span>
            <span>v{localVersion}</span>
            {saveMsg && (
              <span className={`ml-auto flex items-center gap-1 ${
                saveMsg.startsWith('Erro') ? 'text-red-400' : 'text-green-400'
              }`}>
                {saveMsg.startsWith('Erro') ? <AlertTriangle size={10} /> : <CheckCircle size={10} />}
                {saveMsg}
              </span>
            )}
          </div>

          {/* Conflict banner */}
          {conflict && (
            <div className="mx-4 mt-3 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg flex items-start gap-3">
              <AlertTriangle size={16} className="text-yellow-400 shrink-0 mt-0.5" />
              <div className="flex-1 text-sm text-yellow-300">
                <p className="font-medium">Conflito de edição detectado</p>
                <p className="text-xs text-yellow-400 mt-0.5">Outro usuário editou este relatório. Escolha qual versão manter:</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => resolveConflict(false)} className="text-xs px-3 py-1.5 bg-cyber-accent/20 text-cyber-accent border border-cyber-accent/30 rounded hover:bg-cyber-accent/30">
                  Minha versão
                </button>
                <button onClick={() => resolveConflict(true)} className="text-xs px-3 py-1.5 bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 rounded hover:bg-yellow-500/30">
                  Versão remota
                </button>
              </div>
            </div>
          )}

          {/* Editor / Preview */}
          <div className={`flex-1 overflow-hidden ${mode === 'split' ? 'flex' : ''}`}>
            {(mode === 'edit' || mode === 'split') && (
              <textarea
                ref={textareaRef}
                value={content}
                onChange={e => handleContentChange(e.target.value)}
                className={`bg-cyber-bg text-slate-300 text-sm font-mono p-4 outline-none resize-none leading-relaxed ${
                  mode === 'split' ? 'flex-1 border-r border-cyber-border' : 'w-full h-full'
                }`}
                style={{ fontFamily: 'monospace', fontSize: '13px' }}
                placeholder="# Título do relatório&#10;&#10;Comece a escrever em Markdown..."
                spellCheck={false}
              />
            )}
            {(mode === 'preview' || mode === 'split') && (
              <div className={`overflow-y-auto p-4 bg-cyber-bg ${mode === 'split' ? 'flex-1' : 'w-full h-full'}`}>
                <MarkdownPreview content={content} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
