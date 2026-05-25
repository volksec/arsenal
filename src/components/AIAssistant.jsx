import { useState, useEffect, useRef, useCallback } from 'react'
import { Bot, X, Send, Loader2, Sparkles, AlertCircle, ChevronRight } from 'lucide-react'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TOKEN_KEY = 'pa::auth::token'

function getBaseUrl() {
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return 'http://localhost:5000'
  }
  return ''
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

async function apiFetch(method, path, body) {
  const base = getBaseUrl()
  const token = getToken()
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })

  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const data = await res.json()
      detail = data.detail || data.message || detail
    } catch (_) {
      // ignore
    }
    const err = new Error(detail)
    err.status = res.status
    throw err
  }

  return res.json()
}

// ---------------------------------------------------------------------------
// Markdown-lite renderer
// Supports: **bold**, `inline code`, ```code blocks```, newlines
// ---------------------------------------------------------------------------

function renderContent(text) {
  if (!text) return null

  // Split into code-block segments and regular text
  const parts = []
  const codeBlockRe = /```[\s\S]*?```/g
  let lastIdx = 0
  let match

  // eslint-disable-next-line no-cond-assign
  while ((match = codeBlockRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: 'text', content: text.slice(lastIdx, match.index) })
    }
    const code = match[0].replace(/^```[^\n]*\n?/, '').replace(/```$/, '')
    parts.push({ type: 'code', content: code })
    lastIdx = match.index + match[0].length
  }
  if (lastIdx < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIdx) })
  }

  return parts.map((part, pi) => {
    if (part.type === 'code') {
      return (
        <pre
          key={pi}
          className="my-2 p-2 bg-cyber-bg border border-cyber-border rounded text-xs font-mono text-slate-200 overflow-x-auto whitespace-pre-wrap"
        >
          {part.content}
        </pre>
      )
    }

    // Regular text: handle **bold**, `inline code`, and newlines
    const segments = part.content.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    return (
      <span key={pi}>
        {segments.map((seg, si) => {
          if (seg.startsWith('**') && seg.endsWith('**')) {
            return <strong key={si} className="font-semibold text-slate-100">{seg.slice(2, -2)}</strong>
          }
          if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
            return (
              <code key={si} className="px-1 py-0.5 bg-cyber-bg border border-cyber-border rounded text-xs font-mono text-cyber-accent">
                {seg.slice(1, -1)}
              </code>
            )
          }
          // Render newlines as <br>
          return seg.split('\n').map((line, li, arr) => (
            li < arr.length - 1
              ? <span key={li}>{line}<br /></span>
              : <span key={li}>{line}</span>
          ))
        })}
      </span>
    )
  })
}

// ---------------------------------------------------------------------------
// Suggested prompts
// ---------------------------------------------------------------------------

const SUGGESTED_PROMPTS = [
  'Sugira payloads para SQL Injection',
  'Analise este finding e sugira impacto e remediação',
  'Como escrever um bom relatório de XSS?',
  'Explique a diferença entre SSRF e CSRF',
]

// ---------------------------------------------------------------------------
// AIAssistant component
// ---------------------------------------------------------------------------

export default function AIAssistant({ isOpen, onClose, context }) {
  const [messages, setMessages]     = useState([])          // { role, content }[]
  const [input, setInput]           = useState('')
  const [loading, setLoading]       = useState(false)
  const [status, setStatus]         = useState(null)        // null | { available, model }
  const [statusError, setStatusError] = useState(null)
  const [activeCtx, setActiveCtx]   = useState(context ?? null)
  const [error, setError]           = useState(null)

  const messagesEndRef = useRef(null)
  const textareaRef    = useRef(null)

  // Sync context prop → local state when it changes externally
  useEffect(() => {
    setActiveCtx(context ?? null)
  }, [context])

  // Check AI status when panel opens
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false

    setStatusError(null)
    apiFetch('GET', '/api/ai/status')
      .then(data => {
        if (!cancelled) setStatus(data)
      })
      .catch(err => {
        if (!cancelled) {
          setStatusError(err.message || 'Erro ao verificar status da IA.')
          setStatus({ available: false, model: '' })
        }
      })

    return () => { cancelled = true }
  }, [isOpen])

  // Auto-scroll to latest message
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, loading])

  // Focus textarea when panel opens and AI is available
  useEffect(() => {
    if (isOpen && status?.available && textareaRef.current) {
      setTimeout(() => textareaRef.current?.focus(), 100)
    }
  }, [isOpen, status?.available])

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
      const data = await apiFetch('POST', '/api/ai/chat', {
        messages: nextMessages,
        context: activeCtx || null,
      })
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }].slice(-20))
    } catch (err) {
      setError(err.message || 'Erro ao comunicar com o assistente.')
    } finally {
      setLoading(false)
    }
  }, [input, loading, messages, activeCtx])

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  if (!isOpen) return null

  const isAvailable = status?.available === true
  const isChecking  = status === null && !statusError

  return (
    <>
      {/* Backdrop (mobile) */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="fixed right-0 top-0 h-full z-50 flex flex-col bg-cyber-card border-l border-cyber-border shadow-2xl"
        style={{ width: '400px' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-cyber-border shrink-0 bg-cyber-panel">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-cyber-accent/10 border border-cyber-accent/20">
              <Sparkles size={15} className="text-cyber-accent" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">AI Assistant</h2>
              {status?.model && (
                <span className="text-[10px] text-cyber-accent/70 font-mono">{status.model}</span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5" aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* Status checking */}
          {isChecking && (
            <div className="flex items-center justify-center flex-1 text-slate-500 gap-2 text-sm">
              <Loader2 size={16} className="animate-spin" />
              Verificando disponibilidade...
            </div>
          )}

          {/* Status error */}
          {statusError && !isChecking && (
            <div className="m-4 flex items-start gap-2 bg-red-900/20 border border-red-700/30 rounded-lg px-4 py-3 text-xs text-red-400">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{statusError}</span>
            </div>
          )}

          {/* Not available */}
          {status && !isAvailable && !statusError && (
            <div className="m-4 flex items-start gap-2 bg-yellow-900/10 border border-yellow-700/20 rounded-lg px-4 py-3 text-xs text-yellow-400/90">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>
                Configure <code className="font-mono bg-cyber-bg px-1 rounded">ANTHROPIC_API_KEY</code> no
                backend para usar o assistente.
              </span>
            </div>
          )}

          {/* Chat area */}
          {status && isAvailable && (
            <>
              {/* Context chip */}
              {activeCtx && (
                <div className="flex items-center gap-1.5 px-4 pt-3 shrink-0">
                  <span className="chip text-xs text-cyber-accent border-cyber-accent/20 max-w-full flex items-center gap-1">
                    <Bot size={10} className="shrink-0" />
                    <span className="truncate">Contexto: {activeCtx}</span>
                    <button
                      onClick={() => setActiveCtx(null)}
                      className="hover:text-red-400 transition-colors shrink-0 ml-1"
                      aria-label="Remover contexto"
                    >
                      <X size={9} />
                    </button>
                  </span>
                </div>
              )}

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
                        <Bot size={9} />
                        Assistente
                      </div>
                    )}
                    <div className="break-words">{renderContent(msg.content)}</div>
                  </div>
                ))}

                {loading && (
                  <div className="mr-auto max-w-[88%] bg-cyber-card border border-cyber-border rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-1 text-[10px] text-cyber-accent/70 mb-1.5 font-medium uppercase tracking-wide">
                      <Bot size={9} />
                      Assistente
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
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input area */}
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
                    aria-label="Enviar"
                  >
                    {loading
                      ? <Loader2 size={16} className="animate-spin" />
                      : <Send size={16} />
                    }
                  </button>
                </div>
                {messages.length > 0 && (
                  <button
                    onClick={() => { setMessages([]); setError(null) }}
                    className="mt-2 text-[10px] text-slate-600 hover:text-slate-400 transition-colors"
                  >
                    Limpar conversa
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
