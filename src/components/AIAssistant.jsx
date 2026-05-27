import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Bot, X, Send, Loader2, Sparkles, AlertCircle,
  ChevronRight, Settings, Check, Eye, EyeOff, RefreshCw, Trash2, ExternalLink, FolderOpen,
} from 'lucide-react'
import { api } from '../lib/api.js'

// ---------------------------------------------------------------------------
// Markdown-lite renderer
// ---------------------------------------------------------------------------
function renderContent(text) {
  if (!text) return null
  const parts = []
  const codeBlockRe = /```[\s\S]*?```/g
  let lastIdx = 0, match
  while ((match = codeBlockRe.exec(text)) !== null) {
    if (match.index > lastIdx) parts.push({ type: 'text', content: text.slice(lastIdx, match.index) })
    const code = match[0].replace(/^```[^\n]*\n?/, '').replace(/```$/, '')
    parts.push({ type: 'code', content: code })
    lastIdx = match.index + match[0].length
  }
  if (lastIdx < text.length) parts.push({ type: 'text', content: text.slice(lastIdx) })

  return parts.map((part, pi) => {
    if (part.type === 'code') return (
      <pre key={pi} className="my-2 p-2 bg-cyber-bg border border-cyber-border rounded text-xs font-mono text-slate-200 overflow-x-auto whitespace-pre-wrap">
        {part.content}
      </pre>
    )
    const segments = part.content.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    return (
      <span key={pi}>
        {segments.map((seg, si) => {
          if (seg.startsWith('**') && seg.endsWith('**'))
            return <strong key={si} className="font-semibold text-slate-100">{seg.slice(2, -2)}</strong>
          if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2)
            return <code key={si} className="px-1 py-0.5 bg-cyber-bg border border-cyber-border rounded text-xs font-mono text-cyber-accent">{seg.slice(1, -1)}</code>
          return seg.split('\n').map((line, li, arr) =>
            li < arr.length - 1
              ? <span key={li}>{line}<br /></span>
              : <span key={li}>{line}</span>
          )
        })}
      </span>
    )
  })
}

// ---------------------------------------------------------------------------
// Provider metadata
// ---------------------------------------------------------------------------
const PROVIDERS = [
  {
    id: 'anthropic',
    label: 'Claude (Anthropic)',
    emoji: '🟣',
    keyLabel: 'Anthropic API Key',
    keyPlaceholder: 'sk-ant-...',
    loginUrl: 'https://claude.ai',
    loginLabel: 'Entrar no Claude.ai',
    loginNote: 'Faça login e copie sua API Key em: Configurações → API Keys',
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      'claude-haiku-4-5-20251001',
      'claude-sonnet-4-6',
      'claude-opus-4-7',
      'claude-3-5-sonnet-20241022',
      'claude-3-haiku-20240307',
    ],
  },
  {
    id: 'openai',
    label: 'ChatGPT (OpenAI)',
    emoji: '🟢',
    keyLabel: 'OpenAI API Key',
    keyPlaceholder: 'sk-...',
    loginUrl: 'https://chat.openai.com',
    loginLabel: 'Entrar no ChatGPT',
    loginNote: 'Após login, acesse platform.openai.com → API Keys para gerar sua chave',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    emoji: '🔵',
    keyLabel: 'DeepSeek API Key',
    keyPlaceholder: 'sk-...',
    loginUrl: 'https://chat.deepseek.com',
    loginLabel: 'Entrar no DeepSeek',
    loginNote: 'Após login, acesse platform.deepseek.com → API Keys para gerar sua chave',
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    models: ['deepseek-chat', 'deepseek-coder', 'deepseek-reasoner'],
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    emoji: '🦙',
    keyLabel: null,
    keyPlaceholder: null,
    loginUrl: 'https://ollama.com/download',
    loginLabel: 'Baixar Ollama',
    loginNote: null,
    apiKeyUrl: null,
    models: ['llama3.2', 'llama3.1', 'llama3', 'mistral', 'phi3', 'qwen2.5', 'gemma2', 'codellama'],
  },
]

const SUGGESTED_PROMPTS = [
  'Sugira payloads para SQL Injection em parâmetros GET',
  'Como explorar uma vulnerabilidade SSRF para LFI?',
  'Escreva um relatório de XSS refletido com impacto e remediação',
  'Explique a diferença entre IDOR e BAC (Broken Access Control)',
  'Quais são os melhores templates Nuclei para recon inicial?',
  'Como encadear CSRF + XSS para account takeover?',
]

// ---------------------------------------------------------------------------
// Settings Panel
// ---------------------------------------------------------------------------
function SettingsPanel({ onClose, onSaved }) {
  const [cfg, setCfg]         = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving]   = useState(false)
  const [clearing, setClearing] = useState(null)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')

  const [provider, setProvider]     = useState('anthropic')
  const [model, setModel]           = useState('')
  const [anthropicKey, setAnthKey]  = useState('')
  const [openaiKey, setOaiKey]      = useState('')
  const [deepseekKey, setDsKey]     = useState('')
  const [ollamaUrl, setOllamaUrl]   = useState('http://localhost:11434')
  const [showKeys, setShowKeys]     = useState({ anthropic: false, openai: false, deepseek: false })
  const [ollamaModels, setOllamaModels] = useState([])

  const loadCfg = () => {
    api.getAiConfig()
      .then(data => {
        setCfg(data)
        setProvider(data.provider || 'anthropic')
        setModel(data.model || '')
        if (data.ollama_url) setOllamaUrl(data.ollama_url)
      })
      .catch(() => setError('Falha ao carregar config.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadCfg() }, [])

  useEffect(() => {
    if (provider === 'ollama') {
      api.getOllamaModels()
        .then(data => { if (data.models?.length) setOllamaModels(data.models) })
        .catch(() => {})
    }
  }, [provider, ollamaUrl])

  const currentProvider = PROVIDERS.find(p => p.id === provider) || PROVIDERS[0]

  async function handleSave() {
    setSaving(true); setError(''); setSuccess('')
    try {
      const body = { provider, model: model || undefined }
      if (anthropicKey.trim()) body.anthropic_key = anthropicKey.trim()
      if (openaiKey.trim())    body.openai_key    = openaiKey.trim()
      if (deepseekKey.trim())  body.deepseek_key  = deepseekKey.trim()
      if (provider === 'ollama') body.ollama_url = ollamaUrl.trim() || 'http://localhost:11434'
      await api.updateAiConfig(body)
      setSuccess('Configurações salvas!')
      setAnthKey(''); setOaiKey(''); setDsKey('')
      setTimeout(() => { setSuccess(''); onSaved() }, 1200)
    } catch (err) {
      setError(err.message || 'Erro ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  async function handleClearKey(keyName) {
    if (!confirm(`Remover chave ${keyName.replace('_key', '').toUpperCase()}?`)) return
    setClearing(keyName); setError('')
    try {
      await api.updateAiConfig({ clear_keys: [keyName] })
      setSuccess('Chave removida.')
      loadCfg()
      setTimeout(() => setSuccess(''), 1500)
    } catch (err) {
      setError(err.message || 'Erro ao remover chave.')
    } finally {
      setClearing(null)
    }
  }

  function toggleShow(id) {
    setShowKeys(prev => ({ ...prev, [id]: !prev[id] }))
  }

  if (loading) return (
    <div className="flex-1 flex items-center justify-center text-slate-500 gap-2 text-sm">
      <Loader2 size={16} className="animate-spin" /> Carregando...
    </div>
  )

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-semibold text-slate-200">Configurar AI Assistant</h3>
        <button onClick={onClose} className="btn-ghost p-1 text-slate-400 hover:text-slate-200">
          <X size={14} />
        </button>
      </div>

      {/* Provider selector — 2×2 grid */}
      <div>
        <label className="label text-xs">Provider</label>
        <div className="grid grid-cols-2 gap-1.5 mt-1">
          {PROVIDERS.map(p => (
            <button
              key={p.id}
              onClick={() => { setProvider(p.id); setModel(p.models[0]) }}
              className={`px-2 py-2 rounded-lg border text-xs font-medium transition-colors text-center ${
                provider === p.id
                  ? 'border-cyber-accent bg-cyber-accent/10 text-cyber-accent'
                  : 'border-cyber-border text-slate-400 hover:border-slate-500 hover:text-slate-200'
              }`}
            >
              {p.emoji} {p.id === 'anthropic' ? 'Claude' : p.id === 'openai' ? 'ChatGPT' : p.id === 'deepseek' ? 'DeepSeek' : 'Ollama (Local)'}
            </button>
          ))}
        </div>

        {/* Login / access buttons for selected provider */}
        {(() => {
          const p = PROVIDERS.find(x => x.id === provider)
          if (!p) return null
          return (
            <div className="mt-2 space-y-1.5">
              {/* Primary: open web chat */}
              <button
                type="button"
                onClick={() => window.open(p.loginUrl, '_blank', 'noopener,noreferrer')}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-cyber-accent/30 bg-cyber-accent/5 text-xs text-cyber-accent hover:bg-cyber-accent/10 transition-colors font-medium"
              >
                <ExternalLink size={12} />
                {p.loginLabel}
              </button>

              {/* Secondary: go directly to API keys page */}
              {p.apiKeyUrl && (
                <button
                  type="button"
                  onClick={() => window.open(p.apiKeyUrl, '_blank', 'noopener,noreferrer')}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyber-border text-[11px] text-slate-500 hover:text-slate-300 hover:border-slate-500 transition-colors"
                >
                  <ExternalLink size={11} />
                  Ir para página de API Keys
                </button>
              )}

              {/* Hint note */}
              {p.loginNote && (
                <p className="text-[10px] text-slate-600 px-1">{p.loginNote}</p>
              )}
              {p.id === 'ollama' && (
                <p className="text-[10px] text-slate-600 px-1">
                  Gratuito, sem chave API. Após instalar, execute{' '}
                  <code className="font-mono text-cyber-accent/80">ollama pull llama3.2</code>
                </p>
              )}
            </div>
          )
        })()}
      </div>

      {/* Ollama URL (only for ollama provider) */}
      {provider === 'ollama' && (
        <div>
          <label className="label text-xs">URL do Ollama</label>
          <input
            className="input w-full text-sm mt-1 font-mono"
            value={ollamaUrl}
            onChange={e => setOllamaUrl(e.target.value)}
            placeholder="http://localhost:11434"
          />
        </div>
      )}

      {/* Model selector */}
      <div>
        <label className="label text-xs">Modelo</label>
        {provider === 'ollama' && ollamaModels.length > 0 ? (
          <select
            className="input w-full text-sm mt-1"
            value={model}
            onChange={e => setModel(e.target.value)}
          >
            {ollamaModels.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        ) : (
          <select
            className="input w-full text-sm mt-1"
            value={model}
            onChange={e => setModel(e.target.value)}
          >
            {currentProvider.models.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        )}
        <input
          className="input w-full text-sm mt-1 font-mono"
          value={model}
          onChange={e => setModel(e.target.value)}
          placeholder={provider === 'ollama' ? 'Ou insira: mistral, codellama, llama3...' : 'Ou insira um modelo customizado...'}
        />
        {provider === 'ollama' && ollamaModels.length > 0 && (
          <p className="text-[10px] text-green-400 mt-1">{ollamaModels.length} modelo{ollamaModels.length !== 1 ? 's' : ''} local detectado{ollamaModels.length !== 1 ? 's' : ''}</p>
        )}
        {provider === 'ollama' && ollamaModels.length === 0 && (
          <p className="text-[10px] text-slate-600 mt-1">Ollama não detectado — usando lista padrão. Execute <code className="text-cyber-accent/80">ollama serve</code> para auto-detectar.</p>
        )}
      </div>

      {/* API Keys (hidden for ollama) */}
      {provider !== 'ollama' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Chaves API (insira apenas para atualizar)</p>
          {PROVIDERS.filter(p => p.id !== 'ollama').map(p => {
            const keyVal   = p.id === 'anthropic' ? anthropicKey : p.id === 'openai' ? openaiKey : deepseekKey
            const setKey   = p.id === 'anthropic' ? setAnthKey   : p.id === 'openai' ? setOaiKey  : setDsKey
            const hasSaved = cfg?.[`has_${p.id}`]
            const visible  = showKeys[p.id]
            const cfgKey   = `${p.id}_key`
            return (
              <div key={p.id} className={`rounded-lg border p-3 space-y-1.5 ${
                provider === p.id ? 'border-cyber-accent/30 bg-cyber-accent/5' : 'border-cyber-border'
              }`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">{p.keyLabel}</label>
                  <div className="flex items-center gap-2">
                    {/* Open web chat */}
                    <button
                      type="button"
                      onClick={() => window.open(p.loginUrl, '_blank', 'noopener,noreferrer')}
                      className="text-[10px] text-slate-500 hover:text-cyber-accent flex items-center gap-1 transition-colors"
                      title={p.loginLabel}
                    >
                      <ExternalLink size={10} />
                      {p.id === 'anthropic' ? 'Claude.ai' : p.id === 'openai' ? 'ChatGPT' : 'DeepSeek'}
                    </button>
                    {p.apiKeyUrl && (
                      <button
                        type="button"
                        onClick={() => window.open(p.apiKeyUrl, '_blank', 'noopener,noreferrer')}
                        className="text-[10px] text-slate-500 hover:text-yellow-400 flex items-center gap-1 transition-colors"
                        title="Página de API Keys"
                      >
                        <ExternalLink size={10} /> API Key
                      </button>
                    )}
                    {hasSaved && (
                      <>
                        <span className="text-[10px] text-green-400 flex items-center gap-1">
                          <Check size={10} /> Configurada
                        </span>
                        <button
                          type="button"
                          onClick={() => handleClearKey(cfgKey)}
                          disabled={clearing === cfgKey}
                          className="text-slate-600 hover:text-red-400 transition-colors"
                          title="Remover chave"
                        >
                          {clearing === cfgKey
                            ? <Loader2 size={11} className="animate-spin" />
                            : <Trash2 size={11} />
                          }
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex gap-1">
                  <input
                    className="input flex-1 text-xs font-mono"
                    type={visible ? 'text' : 'password'}
                    value={keyVal}
                    onChange={e => setKey(e.target.value)}
                    placeholder={hasSaved ? '••••••• (mantida)' : p.keyPlaceholder}
                  />
                  <button
                    type="button"
                    onClick={() => toggleShow(p.id)}
                    className="btn-ghost px-2 text-slate-500 hover:text-slate-300"
                  >
                    {visible ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {error   && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={12} />{error}</p>}
      {success && <p className="text-xs text-green-400 flex items-center gap-1"><Check size={12} />{success}</p>}

      <button
        onClick={handleSave}
        disabled={saving}
        className="btn-primary w-full flex items-center justify-center gap-2 text-sm"
      >
        {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
        {saving ? 'Salvando...' : 'Salvar configurações'}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export default function AIAssistant({ isOpen, onClose, context, activeProject = 'all', projects = [], findings = [] }) {
  const storageKey = `pa::ai::chat::${activeProject}`
  const [messages, setMessages]       = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]') } catch { return [] }
  })
  const [input, setInput]             = useState('')
  const [loading, setLoading]         = useState(false)
  const [status, setStatus]           = useState(null)
  const [statusError, setStatusError] = useState(null)
  const [activeCtx, setActiveCtx]     = useState(context ?? null)
  const [error, setError]             = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [useFindings, setUseFindings]   = useState(false)

  const messagesEndRef = useRef(null)
  const textareaRef    = useRef(null)

  const projectFindings = useMemo(() =>
    activeProject === 'all' ? findings : findings.filter(f => f.project_id === activeProject),
    [findings, activeProject]
  )

  const projectName = useMemo(() => {
    if (activeProject === 'all') return 'Todos os Projetos'
    return projects.find(p => p.id === activeProject)?.name || activeProject
  }, [projects, activeProject])

  const findingsContext = useMemo(() => {
    if (!useFindings || projectFindings.length === 0) return null
    const sevOrder = ['critical', 'high', 'medium', 'low', 'info']
    const sorted = [...projectFindings].sort((a, b) =>
      sevOrder.indexOf(a.severity || 'info') - sevOrder.indexOf(b.severity || 'info')
    )
    const lines = sorted.slice(0, 20).map(f =>
      `- [${(f.severity || 'info').toUpperCase()}] ${f.title}${f.description ? `: ${f.description.slice(0, 100)}` : ''}`
    )
    return `Projeto: ${projectName}\nFindings (${projectFindings.length}):\n${lines.join('\n')}`
  }, [useFindings, projectFindings, projectName])

  useEffect(() => { setActiveCtx(context ?? null) }, [context])

  // Persist messages to localStorage per project
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30))) } catch {}
  }, [messages, storageKey])

  // Load messages when project changes
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || '[]')
      setMessages(stored)
    } catch { setMessages([]) }
  }, [storageKey])

  const checkStatus = useCallback(() => {
    setStatusError(null)
    api.aiStatus()
      .then(data => setStatus(data))
      .catch(err => {
        setStatusError(err.message || 'Backend não conectado.')
        setStatus({ available: false })
      })
  }, [])

  useEffect(() => {
    if (!isOpen) return
    checkStatus()
  }, [isOpen, checkStatus])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    if (isOpen && status?.available && !showSettings && textareaRef.current) {
      setTimeout(() => textareaRef.current?.focus(), 100)
    }
  }, [isOpen, status?.available, showSettings])

  const sendMessage = useCallback(async (text) => {
    const content = (text ?? input).trim()
    if (!content || loading) return
    setError(null)
    setInput('')
    const userMsg = { role: 'user', content }
    const nextMessages = [...messages, userMsg].slice(-20)
    setMessages(nextMessages)
    setLoading(true)
    try {
      const ctx = findingsContext || activeCtx || null
      const data = await api.aiChat(nextMessages, ctx)
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }].slice(-30))
    } catch (err) {
      setError(err.message || 'Erro ao comunicar com o assistente.')
    } finally {
      setLoading(false)
    }
  }, [input, loading, messages, activeCtx, findingsContext])

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  if (!isOpen) return null

  const isAvailable = status?.available === true
  const isChecking  = status === null && !statusError
  const providerLabel = PROVIDERS.find(p => p.id === status?.provider)?.label || status?.provider || ''

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden" onClick={onClose} />

      <div className="fixed right-0 top-0 h-full z-50 flex flex-col bg-cyber-card border-l border-cyber-border shadow-2xl" style={{ width: '420px' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-cyber-border shrink-0 bg-cyber-panel">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-cyber-accent/10 border border-cyber-accent/20">
              <Sparkles size={15} className="text-cyber-accent" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">AI Assistant</h2>
              {status && (
                <span className="text-[10px] text-cyber-accent/70 font-mono">
                  {providerLabel}{status.model ? ` · ${status.model}` : ''}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowSettings(s => !s)}
              className={`btn-ghost p-1.5 ${showSettings ? 'text-cyber-accent' : 'text-slate-400'}`}
              title="Configurações"
            >
              <Settings size={15} />
            </button>
            <button onClick={onClose} className="btn-ghost p-1.5 text-slate-400" aria-label="Fechar">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* Settings panel */}
          {showSettings && (
            <SettingsPanel
              onClose={() => setShowSettings(false)}
              onSaved={() => { setShowSettings(false); checkStatus() }}
            />
          )}

          {/* Chat panel */}
          {!showSettings && (
            <>
              {isChecking && (
                <div className="flex items-center justify-center flex-1 text-slate-500 gap-2 text-sm">
                  <Loader2 size={16} className="animate-spin" /> Verificando...
                </div>
              )}

              {statusError && !isChecking && (
                <div className="m-4 flex items-start gap-2 bg-red-900/20 border border-red-700/30 rounded-lg px-4 py-3 text-xs text-red-400">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{statusError}</span>
                </div>
              )}

              {status && !isAvailable && !statusError && (
                <div className="m-4 space-y-3">
                  <div className="flex items-start gap-2 bg-yellow-900/10 border border-yellow-700/20 rounded-lg px-4 py-3 text-xs text-yellow-400/90">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>Nenhuma chave API configurada. Clique no ícone <Settings size={11} className="inline" /> para configurar o provider.</span>
                  </div>
                  <button
                    onClick={() => setShowSettings(true)}
                    className="btn-primary w-full flex items-center justify-center gap-2 text-sm mx-0"
                  >
                    <Settings size={14} /> Configurar API Key
                  </button>
                </div>
              )}

              {status && isAvailable && (
                <>
                  {/* Project findings context toggle + context chip */}
                  <div className="flex items-center gap-2 px-4 pt-3 shrink-0 flex-wrap">
                    {projectFindings.length > 0 && (
                      <button
                        onClick={() => setUseFindings(v => !v)}
                        className={`flex items-center gap-1 text-[10px] px-2 py-1 rounded-full border transition-colors ${
                          useFindings
                            ? 'border-cyber-accent/40 bg-cyber-accent/10 text-cyber-accent'
                            : 'border-cyber-border text-slate-500 hover:border-slate-500 hover:text-slate-300'
                        }`}
                        title="Incluir findings do projeto como contexto"
                      >
                        <FolderOpen size={10} />
                        {projectFindings.length} findings ({projectName})
                        {useFindings && <Check size={9} className="ml-0.5" />}
                      </button>
                    )}
                    {activeCtx && (
                      <span className="chip text-xs text-cyber-accent border-cyber-accent/20 max-w-full flex items-center gap-1">
                        <Bot size={10} className="shrink-0" />
                        <span className="truncate">Contexto: {activeCtx}</span>
                        <button onClick={() => setActiveCtx(null)} className="hover:text-red-400 transition-colors shrink-0 ml-1">
                          <X size={9} />
                        </button>
                      </span>
                    )}
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                    {messages.length === 0 && (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-500 mb-3">Sugestões de prompt:</p>
                        {SUGGESTED_PROMPTS.map((prompt, i) => (
                          <button
                            key={i}
                            onClick={() => sendMessage(prompt)}
                            disabled={loading}
                            className="w-full text-left text-xs text-slate-300 bg-cyber-panel border border-cyber-border hover:border-cyber-accent/40 hover:bg-cyber-accent/5 rounded-lg px-3 py-2.5 flex items-center gap-2 transition-colors disabled:opacity-50"
                          >
                            <ChevronRight size={12} className="shrink-0 text-cyber-accent" />
                            <span>{prompt}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {messages.map((msg, i) => (
                      <div
                        key={i}
                        className={[
                          'max-w-[88%] rounded-lg px-3 py-2.5 text-xs leading-relaxed',
                          msg.role === 'user'
                            ? 'ml-auto bg-cyber-accent/10 border border-cyber-accent/30 text-slate-100'
                            : 'mr-auto bg-cyber-card border border-cyber-border text-slate-200',
                        ].join(' ')}
                      >
                        {msg.role === 'assistant' && (
                          <div className="flex items-center gap-1 text-[10px] text-cyber-accent/70 mb-1.5 font-medium uppercase tracking-wide">
                            <Bot size={9} /> Assistente
                          </div>
                        )}
                        <div className="break-words">{renderContent(msg.content)}</div>
                      </div>
                    ))}

                    {loading && (
                      <div className="mr-auto max-w-[88%] bg-cyber-card border border-cyber-border rounded-lg px-3 py-2.5">
                        <div className="flex items-center gap-1 text-[10px] text-cyber-accent/70 mb-1.5 font-medium uppercase tracking-wide">
                          <Bot size={9} /> Assistente
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <Loader2 size={12} className="animate-spin text-cyber-accent" />
                          Pensando...
                        </div>
                      </div>
                    )}

                    {error && (
                      <div className="flex items-start gap-2 bg-red-900/20 border border-red-700/30 rounded-lg px-3 py-2 text-xs text-red-400">
                        <AlertCircle size={12} className="shrink-0 mt-0.5" />
                        <span>{error}</span>
                        {error.includes('chave') || error.includes('API') ? (
                          <button onClick={() => setShowSettings(true)} className="ml-auto text-cyber-accent hover:underline whitespace-nowrap">
                            Configurar
                          </button>
                        ) : null}
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input */}
                  <div className="shrink-0 border-t border-cyber-border p-3 bg-cyber-panel">
                    <div className="flex items-end gap-2">
                      <textarea
                        ref={textareaRef}
                        className="input flex-1 resize-none text-xs leading-relaxed"
                        style={{ minHeight: '60px', maxHeight: '140px' }}
                        placeholder="Faça uma pergunta... (Enter envia, Shift+Enter nova linha)"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={loading}
                        rows={2}
                      />
                      <button
                        onClick={() => sendMessage()}
                        disabled={loading || !input.trim()}
                        className="btn-primary shrink-0 p-2.5"
                      >
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between mt-1.5">
                      {messages.length > 0 ? (
                        <button
                          onClick={() => {
                            setMessages([])
                            setError(null)
                            try { localStorage.removeItem(storageKey) } catch {}
                          }}
                          className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors"
                        >
                          Limpar conversa
                        </button>
                      ) : <span />}
                      <button onClick={checkStatus} className="text-[10px] text-slate-600 hover:text-cyber-accent transition-colors flex items-center gap-1">
                        <RefreshCw size={9} /> {providerLabel}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
