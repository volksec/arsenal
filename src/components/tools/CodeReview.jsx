import { useState } from 'react'
import { Loader2, ShieldAlert, Copy, Check, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'

const LANGUAGES = ['auto', 'python', 'javascript', 'typescript', 'java', 'go', 'php', 'ruby', 'c', 'c++', 'rust', 'bash', 'sql']

const SEV_COLORS = {
  critical: 'border-red-500/40 bg-red-500/5 text-red-300',
  high:     'border-orange-500/40 bg-orange-500/5 text-orange-300',
  medium:   'border-yellow-500/40 bg-yellow-500/5 text-yellow-300',
  low:      'border-blue-500/40 bg-blue-500/5 text-blue-300',
  info:     'border-slate-500/40 bg-slate-500/5 text-slate-300',
}

function IssueCard({ issue }) {
  const [open, setOpen] = useState(false)
  const sev = (issue.severity || 'info').toLowerCase()
  const cls = SEV_COLORS[sev] || SEV_COLORS.info
  return (
    <div className={`card p-3 border ${cls} cursor-pointer`} onClick={() => setOpen(o => !o)}>
      <div className="flex items-start gap-3">
        <span className={`shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${cls}`}>
          {sev}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-slate-200">{issue.title}</div>
          {issue.line && (
            <div className="text-xs text-slate-500 mt-0.5">Linha {issue.line}</div>
          )}
          {open && (
            <div className="mt-2 space-y-2 text-xs text-slate-300 leading-relaxed">
              {issue.description && <p>{issue.description}</p>}
              {issue.recommendation && (
                <div>
                  <span className="font-semibold text-cyber-accent">Recomendação: </span>
                  {issue.recommendation}
                </div>
              )}
              {issue.cwe && (
                <span className="chip inline-flex">{issue.cwe}</span>
              )}
            </div>
          )}
        </div>
        <span className="text-slate-600 text-xs shrink-0">{open ? '▲' : '▼'}</span>
      </div>
    </div>
  )
}

export default function CodeReview() {
  const [code, setCode] = useState('')
  const [lang, setLang] = useState('auto')
  const [context, setContext] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [issues, setIssues] = useState(null)
  const [summary, setSummary] = useState('')
  const [copied, setCopied] = useState(false)

  async function analyze() {
    if (!code.trim()) return
    setLoading(true)
    setError('')
    setIssues(null)
    setSummary('')
    try {
      const langHint = lang !== 'auto' ? ` Language: ${lang}.` : ''
      const ctxHint = context.trim() ? ` Context: ${context.trim()}.` : ''
      const prompt = `You are a security code reviewer. Analyze the following code for security vulnerabilities.${langHint}${ctxHint}

Return a JSON object with this exact structure:
{
  "summary": "brief overview",
  "issues": [
    {
      "title": "vulnerability name",
      "severity": "critical|high|medium|low|info",
      "line": "line number or range if identifiable",
      "description": "what the issue is",
      "recommendation": "how to fix it",
      "cwe": "CWE-XXX if applicable"
    }
  ]
}

Code:
\`\`\`
${code}
\`\`\``

      const res = await api.aiChat([{ role: 'user', content: prompt }])
      const text = res?.message || res?.content || ''

      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        setIssues(parsed.issues || [])
        setSummary(parsed.summary || '')
      } else {
        setSummary(text)
        setIssues([])
      }
    } catch (e) {
      setError(e.message || 'AI unavailable')
    } finally {
      setLoading(false)
    }
  }

  function copy() {
    navigator.clipboard.writeText(code).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const counts = issues ? ['critical', 'high', 'medium', 'low', 'info'].reduce((acc, s) => {
    acc[s] = issues.filter(i => (i.severity || 'info').toLowerCase() === s).length
    return acc
  }, {}) : {}

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Linguagem</label>
            <select className="input text-sm" value={lang} onChange={e => setLang(e.target.value)}>
              {LANGUAGES.map(l => (
                <option key={l} value={l}>{l === 'auto' ? 'Auto-detectar' : l}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="text-xs text-slate-400 block mb-1">Contexto / Foco (opcional)</label>
            <input
              className="input w-full text-sm"
              placeholder="ex: endpoint de autenticação, procurar SQLi e XSS"
              value={context}
              onChange={e => setContext(e.target.value)}
            />
          </div>
        </div>

        <div className="relative">
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[260px]"
            placeholder="Cole o código aqui para análise de segurança..."
            value={code}
            onChange={e => setCode(e.target.value)}
            spellCheck={false}
          />
          <div className="absolute top-2 right-2 flex items-center gap-1">
            <button onClick={copy} className="btn-ghost text-xs py-1 px-2 flex items-center gap-1">
              {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
            </button>
            <button onClick={() => setCode('')} className="btn-ghost text-xs py-1 px-2">
              <Trash2 size={11} />
            </button>
          </div>
        </div>

        <button
          onClick={analyze}
          disabled={loading || !code.trim()}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <ShieldAlert size={15} />}
          {loading ? 'Analisando…' : 'Analisar Segurança'}
        </button>
      </div>

      {error && (
        <div className="card p-3 border-red-500/30 bg-red-500/5 text-red-400 text-sm">
          {error} — configure o AI em Configurações.
        </div>
      )}

      {issues !== null && (
        <div className="space-y-3">
          {summary && (
            <div className="card p-4 border-cyber-accent/20 bg-cyber-accent/5">
              <div className="text-xs font-semibold text-cyber-accent mb-1">Resumo</div>
              <p className="text-sm text-slate-300 leading-relaxed">{summary}</p>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            {Object.entries(counts).filter(([, c]) => c > 0).map(([sev, c]) => {
              const cls = SEV_COLORS[sev] || SEV_COLORS.info
              return (
                <span key={sev} className={`px-2 py-1 rounded border text-xs font-semibold ${cls}`}>
                  {c} {sev}
                </span>
              )
            })}
            {issues.length === 0 && (
              <span className="text-xs text-green-400 font-semibold">Nenhum problema encontrado.</span>
            )}
          </div>

          <div className="space-y-2">
            {['critical', 'high', 'medium', 'low', 'info'].flatMap(sev =>
              issues.filter(i => (i.severity || 'info').toLowerCase() === sev)
                    .map((issue, j) => <IssueCard key={`${sev}-${j}`} issue={issue} />)
            )}
          </div>
        </div>
      )}
    </div>
  )
}
