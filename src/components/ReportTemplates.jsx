import { useMemo, useState, useRef, useEffect } from 'react'
import { FileText, Download, Eye, Code, Edit2, RotateCcw, Printer, FileDown } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { REPORT_TEMPLATES, extractVars, renderTemplate } from '../data/reportTemplates.js'
import { downloadFile } from '../lib/utils.js'
import { printReport } from '../lib/printReport.js'

const TEXTAREA_VARS = new Set([
  'repro', 'poc', 'description', 'impact', 'remediation', 'summary',
  'references', 'topFindings', 'strategicRecs', 'additionalSteps',
  'request', 'response', 'interactions', 'observed', 'expected'
])

const MD_COMPONENTS = {
  h1: ({ children }) => <h1 className="text-lg font-bold text-slate-100 border-b border-cyber-border pb-2 mb-4 mt-6 first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="text-base font-semibold text-cyber-accent border-b border-cyber-border/50 pb-1 mb-3 mt-5 first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="text-sm font-semibold text-slate-200 mb-2 mt-4">{children}</h3>,
  h4: ({ children }) => <h4 className="text-xs font-semibold text-slate-300 mb-2 mt-3 uppercase tracking-wide">{children}</h4>,
  p: ({ children }) => <p className="text-slate-300 text-sm mb-3 leading-relaxed">{children}</p>,
  code({ inline, children }) {
    if (inline) {
      return <code className="bg-cyber-bg border border-cyber-border/60 text-cyber-accent px-1.5 py-0.5 rounded text-xs font-mono">{children}</code>
    }
    return <code className="block bg-cyber-bg border border-cyber-border rounded p-3 text-xs font-mono text-slate-300 mb-3 overflow-x-auto whitespace-pre leading-relaxed">{children}</code>
  },
  pre: ({ children }) => <div className="mb-3">{children}</div>,
  ul: ({ children }) => <ul className="list-disc list-outside ml-4 space-y-1 mb-3 text-sm">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal list-outside ml-4 space-y-1 mb-3 text-sm">{children}</ol>,
  li: ({ children }) => <li className="text-slate-300 leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-cyber-accent bg-cyber-accent/5 px-4 py-2 mb-3 rounded-r text-slate-300">
      {children}
    </blockquote>
  ),
  strong: ({ children }) => <strong className="font-semibold text-slate-100">{children}</strong>,
  em: ({ children }) => <em className="italic text-slate-300">{children}</em>,
  a: ({ href, children }) => (
    <a href={href} className="text-cyber-accent hover:underline" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  hr: () => <hr className="border-cyber-border my-5" />,
  table: ({ children }) => (
    <div className="overflow-x-auto mb-3">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead>{children}</thead>,
  th: ({ children }) => (
    <th className="text-left text-xs font-semibold text-slate-100 bg-cyber-card border border-cyber-border px-3 py-2">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-cyber-border px-3 py-2 text-slate-300 text-xs align-top">
      {children}
    </td>
  ),
  tr: ({ children }) => <tr className="even:bg-cyber-bg/40">{children}</tr>,
}

export default function ReportTemplates() {
  const [activeId, setActiveId] = useLocalStorage('pa::reports::active', REPORT_TEMPLATES[0].id)
  const [valuesByTpl, setValuesByTpl] = useLocalStorage('pa::reports::values', {})
  const [previewMode, setPreviewMode] = useState('rendered')
  const [pdfServerAvailable, setPdfServerAvailable] = useState(false)
  const [pdfServerLoading, setPdfServerLoading] = useState(false)
  const [manualContent, setManualContent] = useState('')
  const [isManualOverride, setIsManualOverride] = useState(false)

  const tpl = REPORT_TEMPLATES.find((t) => t.id === activeId) || REPORT_TEMPLATES[0]
  const vars = useMemo(() => extractVars(tpl.template), [tpl])
  const values = valuesByTpl[tpl.id] || {}
  const rendered = renderTemplate(tpl.template, values)
  const effectiveContent = isManualOverride ? manualContent : rendered

  // Reset override when switching templates
  useEffect(() => {
    setIsManualOverride(false)
    setManualContent('')
    setPreviewMode('rendered')
  }, [tpl.id])

  // Check server-side PDF availability on mount
  useEffect(() => {
    const port = window.location.port
    const base = port === '5173' ? 'http://localhost:5000' : ''
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2000)
    fetch(`${base}/api/pdf/status`, { signal: controller.signal })
      .then(r => r.json())
      .then(data => { if (data.available) setPdfServerAvailable(true) })
      .catch(() => {})
      .finally(() => clearTimeout(timer))
  }, [])

  function setVal(k, v) {
    setValuesByTpl({ ...valuesByTpl, [tpl.id]: { ...values, [k]: v } })
  }

  function clearAll() {
    if (!confirm('Limpar valores deste template?')) return
    setValuesByTpl({ ...valuesByTpl, [tpl.id]: {} })
  }

  function switchToEdit() {
    if (!isManualOverride) setManualContent(rendered)
    setPreviewMode('edit')
  }

  function resetToTemplate() {
    setIsManualOverride(false)
    setManualContent('')
    setPreviewMode('rendered')
  }

  function downloadMd() {
    const safeTitle = tpl.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadFile(`report-${safeTitle}.md`, effectiveContent, 'text/markdown')
  }

  function exportPdf() {
    printReport(tpl.title, effectiveContent)
  }

  async function exportPdfServer() {
    const port = window.location.port
    const base = port === '5173' ? 'http://localhost:5000' : ''
    const token = localStorage.getItem('pa::auth::token')
    setPdfServerLoading(true)
    try {
      const res = await fetch(`${base}/api/pdf/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ title: tpl.title, markdown: effectiveContent }),
      })
      if (!res.ok) {
        let detail = `HTTP ${res.status}`
        try { const j = await res.json(); detail = j.detail || detail } catch {}
        throw new Error(detail)
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${tpl.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      alert('Erro ao gerar PDF: ' + (err.message || String(err)))
    } finally {
      setPdfServerLoading(false)
    }
  }

  return (
    <>
      <PageHeader
        icon={FileText}
        title="Report Templates"
        subtitle="Templates Markdown para bug bounty e pentest, com substituição de variáveis"
        actions={
          <>
            <button onClick={clearAll} className="btn-ghost text-xs">Limpar valores</button>
            <button onClick={downloadMd} className="btn-ghost text-xs"><Download size={13} /> Baixar .md</button>
            <button onClick={exportPdf} className="btn-primary text-xs"><Printer size={13} /> Exportar PDF</button>
            {pdfServerAvailable && (
              <button
                onClick={exportPdfServer}
                disabled={pdfServerLoading}
                className="btn-secondary text-xs flex items-center gap-1 disabled:opacity-60"
              >
                {pdfServerLoading ? (
                  <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileDown size={13} />
                )}
                PDF (servidor)
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <aside className="lg:col-span-1 space-y-1">
          {REPORT_TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveId(t.id)}
              className={
                'w-full text-left px-3 py-2 rounded-md text-sm transition-colors ' +
                (t.id === activeId
                  ? 'bg-cyber-accent/10 text-cyber-accent border border-cyber-accent/30'
                  : 'text-slate-300 hover:bg-cyber-card border border-transparent')
              }
            >
              <div className="font-medium text-xs">{t.title}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{t.description}</div>
            </button>
          ))}
        </aside>

        <section className="lg:col-span-3 space-y-3">
          <div className="card p-4">
            <div className="text-sm font-semibold text-slate-100 mb-1">Variáveis</div>
            <div className="text-[11px] text-slate-500 mb-3">Preencha os campos — serão injetados no template ao lado.</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {vars.length === 0 ? (
                <div className="text-xs text-slate-500">Nenhuma variável neste template.</div>
              ) : vars.map((v) => (
                <div key={v}>
                  <label className="label">{v}</label>
                  {TEXTAREA_VARS.has(v) ? (
                    <textarea
                      className="input min-h-[70px] font-mono text-xs"
                      value={values[v] || ''}
                      onChange={(e) => setVal(v, e.target.value)}
                      placeholder={`{{${v}}}`}
                    />
                  ) : (
                    <input
                      className="input font-mono text-xs"
                      value={values[v] || ''}
                      onChange={(e) => setVal(v, e.target.value)}
                      placeholder={`{{${v}}}`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="text-sm font-semibold text-slate-100">Preview</div>
                {isManualOverride && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-medium">
                    <Edit2 size={9} /> editado manualmente
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isManualOverride && (
                  <button
                    onClick={resetToTemplate}
                    className="flex items-center gap-1 px-2 py-1 text-[10px] text-slate-400 hover:text-red-400 transition-colors"
                    title="Descartar edição manual e voltar ao template"
                  >
                    <RotateCcw size={10} /> Resetar template
                  </button>
                )}
                <CopyButton value={effectiveContent} />
                <div className="flex rounded-md overflow-hidden border border-cyber-border">
                  <button
                    onClick={() => setPreviewMode('rendered')}
                    className={`flex items-center gap-1 px-3 py-1 text-xs transition-colors ${
                      previewMode === 'rendered'
                        ? 'bg-cyber-accent/20 text-cyber-accent'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Eye size={12} /> Renderizado
                  </button>
                  <button
                    onClick={() => setPreviewMode('raw')}
                    className={`flex items-center gap-1 px-3 py-1 text-xs transition-colors border-l border-cyber-border ${
                      previewMode === 'raw'
                        ? 'bg-cyber-accent/20 text-cyber-accent'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Code size={12} /> Markdown
                  </button>
                  <button
                    onClick={switchToEdit}
                    className={`flex items-center gap-1 px-3 py-1 text-xs transition-colors border-l border-cyber-border ${
                      previewMode === 'edit'
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Edit2 size={12} /> Editar
                  </button>
                </div>
              </div>
            </div>

            {previewMode === 'rendered' && (
              <div className="min-h-[120px]">
                <ReactMarkdown components={MD_COMPONENTS} remarkPlugins={[remarkGfm]}>
                  {effectiveContent}
                </ReactMarkdown>
              </div>
            )}
            {previewMode === 'raw' && (
              <pre className="code-block whitespace-pre-wrap text-xs leading-relaxed">{effectiveContent}</pre>
            )}
            {previewMode === 'edit' && (
              <div className="space-y-2">
                <div className="text-[10px] text-amber-400/70">
                  Edite o Markdown diretamente. As alterações sobrescrevem o template e serão usadas nos exports.
                </div>
                <textarea
                  className="input w-full font-mono text-xs leading-relaxed"
                  style={{ minHeight: '480px', resize: 'vertical' }}
                  value={isManualOverride ? manualContent : rendered}
                  onChange={(e) => {
                    setManualContent(e.target.value)
                    setIsManualOverride(true)
                  }}
                  spellCheck={false}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
