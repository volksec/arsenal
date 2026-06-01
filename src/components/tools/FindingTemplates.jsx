import { useState } from 'react'
import { Plus, Trash2, Copy, Check, BookMarked, ChevronDown, ChevronRight } from 'lucide-react'
import { useLocalStorage } from '../../hooks/useLocalStorage.js'
import { uid } from '../../lib/utils.js'

const BUILTIN_TEMPLATES = [
  {
    id: 'tpl_xss_reflected',
    title: 'Reflected XSS',
    severity: 'high',
    vulnType: 'XSS (Reflected)',
    description: 'A aplicação reflete entrada de usuário sem sanitização adequada, permitindo a execução de scripts arbitrários no navegador da vítima.',
    impact: 'Roubo de sessão/cookies, redirecionamento malicioso, defacing, phishing contextual.',
    remediation: 'Escapar todas as saídas com htmlspecialchars() ou equivalente. Implementar CSP restritivo. Usar frameworks que fazem escape automático (React, Vue).',
    references: 'https://owasp.org/www-community/attacks/xss/\nhttps://portswigger.net/web-security/cross-site-scripting/reflected',
    cwes: ['CWE-79'],
  },
  {
    id: 'tpl_xss_stored',
    title: 'Stored XSS',
    severity: 'critical',
    vulnType: 'XSS (Stored)',
    description: 'A aplicação armazena e posteriormente renderiza input do usuário sem sanitização, permitindo que scripts maliciosos afetem todos os usuários que visualizarem o conteúdo.',
    impact: 'Comprometimento massivo de sessões de usuários, exfiltração de dados, distribuição de malware.',
    remediation: 'Sanitizar na entrada (DOMPurify, bleach). Escapar na saída. Implementar CSP. Validar Content-Type das respostas.',
    references: 'https://owasp.org/www-community/attacks/xss/',
    cwes: ['CWE-79'],
  },
  {
    id: 'tpl_sqli',
    title: 'SQL Injection',
    severity: 'critical',
    vulnType: 'SQL Injection',
    description: 'Parâmetros controlados pelo usuário são inseridos diretamente em queries SQL sem uso de prepared statements, permitindo manipulação da lógica do banco de dados.',
    impact: 'Extração de dados sensíveis, bypass de autenticação, modificação/deleção de dados, execução de comandos (via xp_cmdshell, INTO OUTFILE etc.).',
    remediation: 'Usar prepared statements / parameterized queries em todas as queries. ORMs seguros. WAF como camada adicional, não substituto.',
    references: 'https://owasp.org/www-community/attacks/SQL_Injection\nhttps://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html',
    cwes: ['CWE-89'],
  },
  {
    id: 'tpl_idor',
    title: 'IDOR / BOLA',
    severity: 'high',
    vulnType: 'IDOR / BOLA',
    description: 'A API expõe referências diretas a objetos (IDs) sem verificar se o usuário autenticado tem autorização para acessá-los, permitindo acesso a dados de outros usuários.',
    impact: 'Acesso não autorizado a dados de outros usuários, modificação de recursos alheios, vazamento de PII.',
    remediation: 'Verificar autorização no servidor para cada acesso a recursos. Nunca confiar em IDs enviados pelo cliente sem validação. Usar UUIDs ou IDs indiretos.',
    references: 'https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/',
    cwes: ['CWE-639', 'CWE-284'],
  },
  {
    id: 'tpl_ssrf',
    title: 'SSRF',
    severity: 'high',
    vulnType: 'SSRF',
    description: 'A aplicação realiza requisições HTTP a URLs fornecidas pelo usuário sem validação adequada, permitindo que atacantes façam o servidor acessar serviços internos ou metadados de cloud.',
    impact: 'Acesso à rede interna, leitura de metadados de instância cloud (credenciais IAM), port scan interno, acesso a serviços sem autenticação.',
    remediation: 'Validar e bloquear IPs privados/loopback/link-local. Usar allowlist de domínios. Desabilitar redirecionamentos ou seguir apenas para hosts permitidos.',
    references: 'https://owasp.org/www-community/attacks/Server_Side_Request_Forgery\nhttps://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html',
    cwes: ['CWE-918'],
  },
  {
    id: 'tpl_auth_bypass',
    title: 'Authentication Bypass',
    severity: 'critical',
    vulnType: 'Authentication Bypass',
    description: 'É possível contornar a autenticação da aplicação através de manipulação de parâmetros, tokens previsíveis ou falhas na validação de credenciais.',
    impact: 'Acesso não autorizado à aplicação e seus dados como qualquer usuário, incluindo administradores.',
    remediation: 'Implementar autenticação robusta com MFA. Validar tokens no servidor a cada requisição. Usar bibliotecas de autenticação auditadas.',
    cwes: ['CWE-287'],
  },
  {
    id: 'tpl_open_redirect',
    title: 'Open Redirect',
    severity: 'medium',
    vulnType: 'Open Redirect',
    description: 'A aplicação redireciona usuários para URLs externas controladas por parâmetros sem validação, facilitando ataques de phishing e bypass de CSP.',
    impact: 'Phishing, bypass de políticas de segurança, abuso de confiança no domínio legítimo.',
    remediation: 'Usar allowlist de destinos de redirecionamento. Nunca usar input do usuário diretamente em Location headers. Validar que o destino é relativo ou pertence ao domínio.',
    cwes: ['CWE-601'],
  },
  {
    id: 'tpl_default_creds',
    title: 'Default Credentials',
    severity: 'critical',
    vulnType: 'Default Credentials',
    description: 'O sistema utiliza credenciais padrão do fornecedor que não foram alteradas, permitindo acesso imediato por qualquer atacante que conheça o padrão.',
    impact: 'Acesso administrativo completo ao sistema afetado.',
    remediation: 'Forçar alteração de senha no primeiro acesso. Remover contas padrão. Implementar política de senha forte.',
    cwes: ['CWE-798'],
  },
  {
    id: 'tpl_info_disclosure',
    title: 'Information Disclosure',
    severity: 'low',
    vulnType: 'Information Disclosure',
    description: 'A aplicação expõe informações sensíveis em respostas de erro, headers HTTP, comentários HTML ou endpoints não protegidos.',
    impact: 'Vazamento de stack traces, versões de software, estrutura interna, paths do servidor — facilita ataques direcionados.',
    remediation: 'Configurar mensagens de erro genéricas em produção. Remover headers de versão (Server, X-Powered-By). Revisar comentários em código frontend.',
    cwes: ['CWE-200'],
  },
  {
    id: 'tpl_cors',
    title: 'CORS Misconfiguration',
    severity: 'medium',
    vulnType: 'CORS Misconfig',
    description: 'A política CORS permite origens não confiáveis ou reflete a origem do request sem validação, permitindo que sites maliciosos façam requests autenticados à API.',
    impact: 'Roubo de dados de API autenticada a partir de sites maliciosos.',
    remediation: 'Definir allowlist estrita de origens. Nunca usar Access-Control-Allow-Origin: * com credenciais. Não refletir a origem do request diretamente.',
    cwes: ['CWE-942'],
  },
]

function TemplateCard({ tpl, onUse, onDelete, isBuiltin }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  function copy() {
    const text = `Title: ${tpl.title}\nSeverity: ${tpl.severity}\nType: ${tpl.vulnType || ''}\n\nDescription:\n${tpl.description || ''}\n\nImpact:\n${tpl.impact || ''}\n\nRemediation:\n${tpl.remediation || ''}`
    navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const SEV_CLS = {
    critical: 'text-red-400 bg-red-500/10 border-red-500/20',
    high:     'text-orange-400 bg-orange-500/10 border-orange-500/20',
    medium:   'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
    low:      'text-blue-400 bg-blue-500/10 border-blue-500/20',
    info:     'text-slate-400 bg-slate-500/10 border-slate-500/20',
  }

  return (
    <div className="card p-3 space-y-2">
      <div className="flex items-center gap-2">
        <button onClick={() => setOpen(o => !o)} className="flex-1 flex items-center gap-1.5 text-left">
          {open ? <ChevronDown size={12} className="text-slate-500 shrink-0" /> : <ChevronRight size={12} className="text-slate-500 shrink-0" />}
          <span className="text-sm font-medium text-slate-200">{tpl.title}</span>
          {tpl.severity && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ml-1 ${SEV_CLS[tpl.severity] || SEV_CLS.info}`}>
              {tpl.severity}
            </span>
          )}
          {tpl.vulnType && (
            <span className="text-[10px] text-slate-600 ml-1 truncate">{tpl.vulnType}</span>
          )}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={copy} className="btn-ghost p-1.5 text-xs" title="Copiar como texto">
            {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
          </button>
          <button onClick={onUse} className="btn-primary text-xs py-1 px-2">Usar</button>
          {!isBuiltin && (
            <button onClick={onDelete} className="btn-ghost p-1.5 text-xs text-red-400 hover:bg-red-500/10">
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>
      {open && (
        <div className="space-y-2 text-xs text-slate-400 pl-4 border-l border-cyber-border">
          {tpl.description && <p>{tpl.description}</p>}
          {tpl.impact && <p><span className="text-slate-500">Impact: </span>{tpl.impact}</p>}
          {tpl.remediation && <p><span className="text-slate-500">Remediation: </span>{tpl.remediation}</p>}
          {tpl.cwes?.length > 0 && (
            <p><span className="text-slate-500">CWE: </span>{tpl.cwes.join(', ')}</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function FindingTemplates({ onUse }) {
  const [userTemplates, setUserTemplates] = useLocalStorage('pa::finding_templates', [])
  const [showAdd, setShowAdd] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ title: '', severity: 'medium', vulnType: '', description: '', impact: '', remediation: '', references: '' })

  function saveTemplate() {
    if (!form.title.trim()) return
    const tpl = { ...form, id: uid('tpl'), cwes: [] }
    setUserTemplates(prev => [tpl, ...prev])
    setForm({ title: '', severity: 'medium', vulnType: '', description: '', impact: '', remediation: '', references: '' })
    setShowAdd(false)
  }

  function deleteTemplate(id) {
    setUserTemplates(prev => prev.filter(t => t.id !== id))
  }

  const q = search.toLowerCase()
  const filteredBuiltin = BUILTIN_TEMPLATES.filter(t =>
    !q || t.title.toLowerCase().includes(q) || (t.vulnType || '').toLowerCase().includes(q)
  )
  const filteredUser = userTemplates.filter(t =>
    !q || t.title.toLowerCase().includes(q) || (t.vulnType || '').toLowerCase().includes(q)
  )

  function handleUse(tpl) {
    const pending = {
      title: tpl.title,
      severity: tpl.severity || 'medium',
      vulnType: tpl.vulnType || '',
      description: tpl.description || '',
      impact: tpl.impact || '',
      remediation: tpl.remediation || '',
      references: tpl.references || '',
      cwes: tpl.cwes || [],
    }
    localStorage.setItem('pa::template_pending', JSON.stringify(pending))
    if (onUse) onUse(pending)
    else alert('Template copiado! Ao criar um novo finding, clique em "Carregar template".')
  }

  return (
    <div className="space-y-4">
      {/* Header actions */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <input
            className="input w-full pl-3 text-sm"
            placeholder="Buscar templates..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <button onClick={() => setShowAdd(o => !o)} className="btn-primary flex items-center gap-1.5 text-sm">
          <Plus size={14} /> Novo template
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="card p-4 space-y-3 border-cyber-accent/30">
          <p className="text-xs text-slate-400 font-medium">Novo template personalizado</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Título *</label>
              <input className="input" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex.: JWT Algorithm Confusion" />
            </div>
            <div>
              <label className="label">Severidade</label>
              <select className="input" value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value }))}>
                {['critical','high','medium','low','info'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label">Tipo de vuln</label>
            <input className="input" value={form.vulnType} onChange={e => setForm(f => ({ ...f, vulnType: e.target.value }))} placeholder="Ex.: JWT Issue" />
          </div>
          <div>
            <label className="label">Descrição</label>
            <textarea className="input min-h-[60px] text-sm" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Impacto</label>
              <textarea className="input min-h-[50px] text-sm" value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))} />
            </div>
            <div>
              <label className="label">Remediação</label>
              <textarea className="input min-h-[50px] text-sm" value={form.remediation} onChange={e => setForm(f => ({ ...f, remediation: e.target.value }))} />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={saveTemplate} disabled={!form.title.trim()} className="btn-primary text-xs disabled:opacity-50">Salvar template</button>
            <button onClick={() => setShowAdd(false)} className="btn-ghost text-xs">Cancelar</button>
          </div>
        </div>
      )}

      {/* User templates */}
      {filteredUser.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Meus templates ({filteredUser.length})</p>
          {filteredUser.map(tpl => (
            <TemplateCard
              key={tpl.id}
              tpl={tpl}
              isBuiltin={false}
              onUse={() => handleUse(tpl)}
              onDelete={() => deleteTemplate(tpl.id)}
            />
          ))}
        </div>
      )}

      {/* Built-in templates */}
      <div className="space-y-2">
        <p className="text-xs text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          <BookMarked size={11} /> Templates integrados ({filteredBuiltin.length})
        </p>
        {filteredBuiltin.map(tpl => (
          <TemplateCard
            key={tpl.id}
            tpl={tpl}
            isBuiltin={true}
            onUse={() => handleUse(tpl)}
            onDelete={() => {}}
          />
        ))}
      </div>
    </div>
  )
}
