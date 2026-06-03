import { useState, useRef, useCallback, useMemo } from 'react'
import DOMPurify from 'dompurify'
import {
  FileText, Plus, Trash2, GripVertical, Eye, Edit3,
  Download, Copy, Check, ChevronDown, ChevronUp, X,
  LayoutTemplate, RefreshCw, Sparkles, Loader2,
} from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { api } from '../lib/api.js'

// ─── Section type definitions ─────────────────────────────────────────────────
const SECTION_TYPES = {
  executive_summary: {
    label: 'Sumário Executivo',
    icon: '📋',
    defaultContent: (ctx) => `# Sumário Executivo

## Visão Geral

Este relatório apresenta os resultados do teste de penetração realizado em **${ctx.target || '[ALVO]'}**.

## Principais Conclusões

- Total de vulnerabilidades identificadas: **${ctx.totalFindings || 0}**
- Críticas/Altas: **${(ctx.critical || 0) + (ctx.high || 0)}**
- Médias/Baixas: **${(ctx.medium || 0) + (ctx.low || 0)}**

## Recomendação

Recomendamos a correção imediata das vulnerabilidades críticas e altas antes do próximo ciclo de deploy.
`,
  },
  scope: {
    label: 'Escopo',
    icon: '🎯',
    defaultContent: (ctx) => `# Escopo do Teste

## Alvos Testados

| Alvo | Tipo | Incluído |
|------|------|---------|
| ${ctx.target || '[DOMÍNIO]'} | Aplicação Web | ✅ |

## Fora de Escopo

- Ataques de engenharia social
- Testes de negação de serviço (DoS)
`,
  },
  methodology: {
    label: 'Metodologia',
    icon: '🔬',
    defaultContent: () => `# Metodologia

O teste foi conduzido seguindo as diretrizes do **OWASP Testing Guide v4.2** e **PTES (Penetration Testing Execution Standard)**, abrangendo as seguintes fases:

1. **Reconhecimento** — coleta de informações passiva e ativa
2. **Enumeração** — mapeamento de superfície de ataque
3. **Exploração** — tentativa de exploração controlada
4. **Pós-exploração** — avaliação de impacto
5. **Relatório** — documentação e recomendações
`,
  },
  findings_table: {
    label: 'Tabela de Vulnerabilidades',
    icon: '📊',
    defaultContent: (ctx) => {
      const rows = (ctx.findings || []).slice(0, 20).map(f =>
        `| ${f.title} | ${f.severity} | ${f.status} | ${f.targetName || '—'} |`
      ).join('\n')
      return `# Vulnerabilidades Identificadas

| Título | Severidade | Status | Alvo |
|--------|-----------|--------|------|
${rows || '| — | — | — | — |'}
`
    },
  },
  finding_detail: {
    label: 'Detalhe de Vulnerabilidade',
    icon: '🐛',
    defaultContent: (ctx) => {
      const f = ctx.selectedFinding
      if (!f) return '# [Selecione um Finding]\n\nEscolha um finding no painel lateral para preencher automaticamente.'
      return `# ${f.title}

**Severidade:** ${f.severity}
**Status:** ${f.status}
**Alvo:** ${f.targetName || '—'}
${f.cvss ? `**CVSS:** ${f.cvss}  ` : ''}
${f.cwes?.length ? `**CWE:** ${f.cwes.join(', ')}  ` : ''}

## Descrição

${f.description || '—'}

## Passos para Reprodução

${f.steps_to_reproduce || '—'}

## Impacto

${f.impact || '—'}

## Recomendação

${f.remediation || '—'}
`
    },
  },
  recommendations: {
    label: 'Recomendações',
    icon: '✅',
    defaultContent: (ctx) => {
      const criticals = (ctx.findings || []).filter(f => f.severity === 'critical' || f.severity === 'high')
      const recs = criticals.slice(0, 5).map((f, i) =>
        `${i + 1}. **${f.title}** — ${f.remediation || 'Aplicar patch e seguir melhores práticas de segurança'}`
      ).join('\n')
      return `# Recomendações

## Ações Imediatas (Críticas/Altas)

${recs || '1. Revisar e corrigir todas as vulnerabilidades identificadas'}

## Recomendações Gerais

- Implementar ciclo contínuo de testes de segurança (DevSecOps)
- Manter dependências e sistemas operacionais atualizados
- Treinar equipe de desenvolvimento em OWASP Top 10
- Implementar WAF e monitoramento de segurança
`
    },
  },
  custom: {
    label: 'Seção Personalizada',
    icon: '📝',
    defaultContent: () => `# Título da Seção

Insira o conteúdo aqui...
`,
  },
}

const SEV_COLORS = {
  critical: 'text-red-400', high: 'text-orange-400',
  medium: 'text-yellow-400', low: 'text-blue-400', info: 'text-slate-400',
}

// ─── Simple Markdown preview with DOMPurify sanitization ─────────────────────
function MdPreview({ content }) {
  const raw = content
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^# (.+)$/gm, '<h1 class="text-xl font-bold text-slate-100 mt-5 mb-2">$1</h1>')
    .replace(/^## (.+)$/gm, '<h2 class="text-base font-semibold text-cyber-accent mt-4 mb-1.5">$1</h2>')
    .replace(/^### (.+)$/gm, '<h3 class="text-sm font-semibold text-slate-200 mt-3 mb-1">$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-slate-200">$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code class="bg-cyber-panel px-1 rounded text-cyber-accent text-xs font-mono">$1</code>')
    .replace(/^\| (.+) \|$/gm, (_, row) => {
      const cells = row.split(' | ').map(c => `<td class="border border-cyber-border/40 px-2 py-1 text-xs text-slate-300">${c}</td>`).join('')
      return `<tr>${cells}</tr>`
    })
    .replace(/(<tr>.*<\/tr>\n?)+/g, m => `<table class="w-full border-collapse my-2">${m}</table>`)
    .replace(/^- (.+)$/gm, '<li class="ml-4 text-slate-400 text-sm">• $1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 text-slate-400 text-sm">$1. $2</li>')
    .replace(/\n\n/g, '</p><p class="text-slate-400 text-sm mb-2">')
    .replace(/\n/g, '<br/>')
  const html = DOMPurify.sanitize(`<p class="text-slate-400 text-sm mb-2">${raw}</p>`, {
    ALLOWED_TAGS: ['p','h1','h2','h3','strong','em','code','li','ul','ol','br','table','tr','td','th','span','div'],
    ALLOWED_ATTR: ['class'],
  })
  return (
    <div
      className="prose-sm text-slate-400 leading-relaxed"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

// ─── Single section card ──────────────────────────────────────────────────────
function SectionCard({
  section, idx, total, isEditing, onEdit, onDelete, onMoveUp, onMoveDown,
  onContentChange, onToggleCollapse, isDragging, onDragStart, onDragOver, onDrop,
}) {
  const type = SECTION_TYPES[section.type] || SECTION_TYPES.custom
  return (
    <div
      className={`border rounded-lg overflow-hidden transition-all ${
        isDragging ? 'opacity-40' : 'opacity-100'
      } ${isEditing ? 'border-cyber-accent/50' : 'border-cyber-border'}`}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {/* Header bar */}
      <div className={`flex items-center gap-2 px-3 py-2 ${isEditing ? 'bg-cyber-accent/10' : 'bg-cyber-panel/60'}`}>
        <span className="cursor-grab text-slate-600 hover:text-slate-400 shrink-0" title="Arrastar">
          <GripVertical size={14} />
        </span>
        <span className="text-sm">{type.icon}</span>
        <span className={`text-xs font-medium flex-1 ${isEditing ? 'text-cyber-accent' : 'text-slate-300'}`}>
          {section.title || type.label}
        </span>
        <div className="flex items-center gap-0.5">
          <button onClick={() => onMoveUp(idx)} disabled={idx === 0}
            className="p-1 text-slate-600 hover:text-slate-300 disabled:opacity-20 transition-colors">
            <ChevronUp size={13} />
          </button>
          <button onClick={() => onMoveDown(idx)} disabled={idx === total - 1}
            className="p-1 text-slate-600 hover:text-slate-300 disabled:opacity-20 transition-colors">
            <ChevronDown size={13} />
          </button>
          <button onClick={() => onEdit(section.id)}
            className={`p-1 transition-colors ${isEditing ? 'text-cyber-accent' : 'text-slate-500 hover:text-slate-300'}`}>
            <Edit3 size={13} />
          </button>
          <button onClick={() => onToggleCollapse(section.id)}
            className="p-1 text-slate-600 hover:text-slate-300 transition-colors">
            {section.collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
          <button onClick={() => onDelete(section.id)}
            className="p-1 text-slate-600 hover:text-red-400 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      {/* Body */}
      {!section.collapsed && (
        isEditing ? (
          <textarea
            className="w-full bg-cyber-bg text-slate-300 text-xs font-mono p-3 outline-none resize-none leading-relaxed min-h-[140px]"
            value={section.content}
            onChange={e => onContentChange(section.id, e.target.value)}
            spellCheck={false}
          />
        ) : (
          <div className="p-3 max-h-64 overflow-y-auto bg-cyber-bg/50">
            <MdPreview content={section.content} />
          </div>
        )
      )}
    </div>
  )
}

// ─── Add section dropdown ─────────────────────────────────────────────────────
function AddSectionMenu({ onAdd }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="btn-primary flex items-center gap-1.5 text-xs px-3 py-1.5"
      >
        <Plus size={13} /> Adicionar Seção
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-52 bg-cyber-panel border border-cyber-border rounded-lg shadow-lg z-20 py-1">
          {Object.entries(SECTION_TYPES).map(([key, t]) => (
            <button
              key={key}
              onClick={() => { onAdd(key); setOpen(false) }}
              className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-cyber-bg hover:text-slate-100 transition-colors flex items-center gap-2"
            >
              <span>{t.icon}</span> {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Report presets ───────────────────────────────────────────────────────────
const PRESETS = {
  pentest: {
    label: 'Pentest Completo',
    sections: ['executive_summary', 'scope', 'methodology', 'findings_table', 'recommendations'],
  },
  bugbounty: {
    label: 'Bug Bounty',
    sections: ['finding_detail', 'recommendations'],
  },
  executive: {
    label: 'Executivo',
    sections: ['executive_summary', 'findings_table', 'recommendations'],
  },
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ReportBuilder() {
  const [findings] = useLocalStorage('pa::findings', [])
  const [targets]  = useLocalStorage('pa::targets', [])

  const [sections, setSections]         = useState([])
  const [editingId, setEditingId]       = useState(null)
  const [reportTitle, setReportTitle]   = useState('Relatório de Pentest')
  const [selectedTarget, setSelectedTarget] = useState('')
  const [selectedFindingId, setSelectedFindingId] = useState('')
  const [viewMode, setViewMode]         = useState('edit') // 'edit' | 'preview'
  const [copied, setCopied]             = useState(false)
  const [generating, setGenerating]     = useState(false)
  const [genError, setGenError]         = useState('')
  const dragIdx                         = useRef(null)

  const selectedFinding = findings.find(f => f.id === selectedFindingId) || null
  const filteredFindings = selectedTarget
    ? findings.filter(f => f.targetName === selectedTarget || f.targetId === selectedTarget)
    : findings

  const ctx = useMemo(() => {
    const base = filteredFindings
    return {
      target: selectedTarget
        ? (targets.find(t => t.id === selectedTarget)?.name || selectedTarget)
        : (targets[0]?.name || ''),
      findings: base,
      totalFindings: base.length,
      critical: base.filter(f => f.severity === 'critical').length,
      high:     base.filter(f => f.severity === 'high').length,
      medium:   base.filter(f => f.severity === 'medium').length,
      low:      base.filter(f => f.severity === 'low').length,
      selectedFinding,
    }
  }, [filteredFindings, targets, selectedTarget, selectedFinding])

  function uid() { return `sec_${Date.now()}_${Math.random().toString(36).slice(2,6)}` }

  function addSection(typeKey) {
    const type = SECTION_TYPES[typeKey]
    const newSec = {
      id: uid(),
      type: typeKey,
      title: type.label,
      content: type.defaultContent(ctx),
      collapsed: false,
    }
    setSections(prev => [...prev, newSec])
    setEditingId(newSec.id)
  }

  function applyPreset(presetKey) {
    const preset = PRESETS[presetKey]
    if (!preset) return
    setSections(preset.sections.map(typeKey => {
      const type = SECTION_TYPES[typeKey]
      return {
        id: uid(),
        type: typeKey,
        title: type.label,
        content: type.defaultContent(ctx),
        collapsed: false,
      }
    }))
  }

  function deleteSection(id) {
    setSections(prev => prev.filter(s => s.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function updateContent(id, content) {
    setSections(prev => prev.map(s => s.id === id ? { ...s, content } : s))
  }

  function moveSection(idx, dir) {
    setSections(prev => {
      const next = [...prev]
      const target = idx + dir
      if (target < 0 || target >= next.length) return prev
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
  }

  function toggleCollapse(id) {
    setSections(prev => prev.map(s => s.id === id ? { ...s, collapsed: !s.collapsed } : s))
  }

  // Drag-and-drop
  function handleDragStart(idx) { dragIdx.current = idx }
  function handleDragOver(e) { e.preventDefault() }
  function handleDrop(dropIdx) {
    if (dragIdx.current === null || dragIdx.current === dropIdx) return
    setSections(prev => {
      const next = [...prev]
      const [moved] = next.splice(dragIdx.current, 1)
      next.splice(dropIdx, 0, moved)
      dragIdx.current = null
      return next
    })
  }

  // Regenerate a single section with fresh ctx data
  function regenerateSection(id) {
    setSections(prev => prev.map(s => {
      if (s.id !== id) return s
      const type = SECTION_TYPES[s.type]
      return { ...s, content: type.defaultContent(ctx) }
    }))
  }

  // Full markdown export
  const fullMarkdown = [
    `# ${reportTitle}\n`,
    ...sections.map(s => s.content),
  ].join('\n\n---\n\n')

  function copyMarkdown() {
    navigator.clipboard.writeText(fullMarkdown).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 1500)
    })
  }

  function downloadMarkdown() {
    const blob = new Blob([fullMarkdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${reportTitle.replace(/\s+/g, '-').toLowerCase()}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  function downloadHtml() {
    const body = fullMarkdown
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>')
    const html = `<!DOCTYPE html><html lang="pt"><head><meta charset="UTF-8">
<title>${reportTitle}</title>
<style>body{font-family:system-ui;max-width:900px;margin:40px auto;color:#e2e8f0;background:#0f172a;line-height:1.6}
h1,h2,h3{color:#f1f5f9}h2{color:#00ff88}code{background:#1e293b;padding:2px 6px;border-radius:4px;font-size:90%}
table{width:100%;border-collapse:collapse}td,th{border:1px solid #334155;padding:8px 12px;text-align:left}
hr{border-color:#334155;margin:32px 0}</style></head>
<body><h1>${reportTitle}</h1><p>${body}</p></body></html>`
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${reportTitle.replace(/\s+/g, '-').toLowerCase()}.html`
    a.click(); URL.revokeObjectURL(url)
  }

  async function generateWithAI() {
    if (!filteredFindings.length) return
    setGenerating(true); setGenError('')
    try {
      const result = await api.aiGenerateReport(filteredFindings, ctx.target, 'pentest', 'pt')
      const content = result.report || result.content || ''
      if (!content) throw new Error('AI não retornou conteúdo')
      setSections([{
        id: uid(), type: 'custom', title: 'Relatório Gerado por IA',
        content, collapsed: false,
      }])
      setViewMode('preview')
    } catch (err) {
      setGenError(err.message || 'Erro ao gerar relatório')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="flex h-screen max-h-[calc(100vh-60px)] overflow-hidden">
      {/* Left sidebar: config + finding picker */}
      <div className="w-56 border-r border-cyber-border flex flex-col bg-cyber-bg/50 shrink-0">
        <div className="p-3 border-b border-cyber-border space-y-3">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <LayoutTemplate size={13} className="text-cyber-accent" />
            Presets
          </div>
          <div className="grid grid-cols-1 gap-1">
            {Object.entries(PRESETS).map(([key, p]) => (
              <button key={key} onClick={() => applyPreset(key)}
                className="text-left text-[11px] px-2 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 hover:text-slate-200 transition-colors">
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 border-b border-cyber-border space-y-2">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Filtrar por alvo</div>
          <select
            value={selectedTarget}
            onChange={e => setSelectedTarget(e.target.value)}
            className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-[11px] text-slate-200"
          >
            <option value="">Todos os alvos</option>
            {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <div className="text-[10px] text-slate-600">{filteredFindings.length} finding{filteredFindings.length !== 1 ? 's' : ''}</div>
        </div>

        {/* Finding picker for detail sections */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-2 text-[10px] text-slate-500 uppercase tracking-wider">Findings</div>
          {filteredFindings.slice(0, 50).map(f => (
            <button
              key={f.id}
              onClick={() => setSelectedFindingId(f.id === selectedFindingId ? '' : f.id)}
              className={`w-full text-left px-2.5 py-1.5 text-[10px] transition-colors flex items-center gap-1.5 ${
                selectedFindingId === f.id
                  ? 'bg-cyber-accent/15 text-cyber-accent'
                  : 'text-slate-500 hover:bg-cyber-panel hover:text-slate-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                f.severity === 'critical' ? 'bg-red-500' :
                f.severity === 'high' ? 'bg-orange-500' :
                f.severity === 'medium' ? 'bg-yellow-500' : 'bg-blue-500'
              }`} />
              <span className="truncate">{f.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main editor */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-cyber-border bg-cyber-bg/80 shrink-0 flex-wrap">
          <FileText size={15} className="text-cyber-accent" />
          <input
            value={reportTitle}
            onChange={e => setReportTitle(e.target.value)}
            className="flex-1 bg-transparent text-sm font-semibold text-slate-200 outline-none border-none min-w-0"
          />
          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
            {/* AI Generate */}
            <button
              onClick={generateWithAI}
              disabled={generating || !filteredFindings.length}
              className="flex items-center gap-1 text-xs px-3 py-1.5 border border-cyber-accent/30 rounded text-cyber-accent hover:bg-cyber-accent/10 disabled:opacity-40 transition-colors"
            >
              {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              Gerar com IA
            </button>
            {/* View toggle */}
            {['edit', 'preview'].map(m => (
              <button key={m} onClick={() => setViewMode(m)}
                className={`px-2.5 py-1.5 text-[11px] rounded transition-colors ${
                  viewMode === m ? 'bg-cyber-accent/20 text-cyber-accent' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {m === 'edit' ? <Edit3 size={12} /> : <Eye size={12} />}
              </button>
            ))}
            <AddSectionMenu onAdd={addSection} />
            {/* Export */}
            <button onClick={copyMarkdown} className="p-1.5 text-slate-500 hover:text-slate-300">
              {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
            </button>
            <button onClick={downloadMarkdown} title="Download Markdown"
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 transition-colors">
              <Download size={12} /> .md
            </button>
            <button onClick={downloadHtml} title="Download HTML"
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 transition-colors">
              <Download size={12} /> .html
            </button>
          </div>
        </div>

        {genError && (
          <div className="mx-4 mt-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded px-3 py-2">{genError}</div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {sections.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-4">
              <FileText size={48} className="opacity-10" />
              <p className="text-sm">Relatório vazio</p>
              <p className="text-xs text-center max-w-xs">Escolha um preset no painel esquerdo ou adicione seções individualmente com o botão "Adicionar Seção"</p>
              <div className="flex gap-2">
                {Object.entries(PRESETS).map(([key, p]) => (
                  <button key={key} onClick={() => applyPreset(key)} className="btn-primary text-xs px-3 py-1.5">
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          ) : viewMode === 'preview' ? (
            <div className="max-w-3xl mx-auto space-y-6">
              <h1 className="text-2xl font-bold text-slate-100">{reportTitle}</h1>
              {sections.map(s => (
                <div key={s.id}>
                  <MdPreview content={s.content} />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {sections.map((s, idx) => (
                <div key={s.id} className="relative group">
                  <SectionCard
                    section={s}
                    idx={idx}
                    total={sections.length}
                    isEditing={editingId === s.id}
                    onEdit={id => setEditingId(editingId === id ? null : id)}
                    onDelete={deleteSection}
                    onMoveUp={i => moveSection(i, -1)}
                    onMoveDown={i => moveSection(i, 1)}
                    onContentChange={updateContent}
                    onToggleCollapse={toggleCollapse}
                    isDragging={false}
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(idx)}
                  />
                  {/* Regenerate button */}
                  <button
                    onClick={() => regenerateSection(s.id)}
                    className="absolute top-2 right-24 opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-slate-600 hover:text-cyber-accent flex items-center gap-0.5"
                    title="Regenerar com dados atuais"
                  >
                    <RefreshCw size={10} /> Regenerar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
