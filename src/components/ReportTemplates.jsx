import { useMemo, useState } from 'react'
import { FileText, Download } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CopyButton from './CopyButton.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { REPORT_TEMPLATES, extractVars, renderTemplate } from '../data/reportTemplates.js'
import { downloadFile } from '../lib/utils.js'

export default function ReportTemplates() {
  const [activeId, setActiveId] = useLocalStorage('pa::reports::active', REPORT_TEMPLATES[0].id)
  const [valuesByTpl, setValuesByTpl] = useLocalStorage('pa::reports::values', {})

  const tpl = REPORT_TEMPLATES.find((t) => t.id === activeId) || REPORT_TEMPLATES[0]
  const vars = useMemo(() => extractVars(tpl.template), [tpl])
  const values = valuesByTpl[tpl.id] || {}
  const rendered = renderTemplate(tpl.template, values)

  function setVal(k, v) {
    setValuesByTpl({ ...valuesByTpl, [tpl.id]: { ...values, [k]: v } })
  }

  function clearAll() {
    if (!confirm('Limpar valores deste template?')) return
    setValuesByTpl({ ...valuesByTpl, [tpl.id]: {} })
  }

  function download() {
    const safeTitle = tpl.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadFile(`report-${safeTitle}.md`, rendered, 'text/markdown')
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
            <button onClick={download} className="btn-primary text-xs"><Download size={13} /> Baixar .md</button>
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
              <div className="font-medium">{t.title}</div>
              <div className="text-[10px] text-slate-500">{t.description}</div>
            </button>
          ))}
        </aside>

        <section className="lg:col-span-3 space-y-3">
          <div className="card p-4">
            <div className="text-sm font-semibold text-slate-100 mb-1">Variáveis</div>
            <div className="text-[11px] text-slate-500 mb-3">Preencha os campos abaixo — eles serão injetados no template à direita.</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {vars.length === 0
                ? <div className="text-xs text-slate-500">Nenhuma variável neste template.</div>
                : vars.map((v) => (
                  <div key={v}>
                    <label className="label">{v}</label>
                    {v === 'repro' || v === 'poc' || v === 'description' || v === 'impact'
                      || v === 'remediation' || v === 'summary' || v === 'references'
                      || v === 'topFindings' || v === 'strategicRecs' || v === 'additionalSteps' ? (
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
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold text-slate-100">Preview (Markdown)</div>
              <CopyButton value={rendered} />
            </div>
            <pre className="code-block whitespace-pre-wrap text-xs leading-relaxed">{rendered}</pre>
          </div>
        </section>
      </div>
    </>
  )
}
