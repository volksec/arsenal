// Bug bounty / pentest report templates.
// Variables use {{name}} syntax. Edit and refine to your style.

export const REPORT_TEMPLATES = [
  {
    id: 'h1-generic',
    title: 'HackerOne-style — Generic vulnerability',
    description: 'Estrutura clássica de report (resumo, repro, impacto, fix).',
    template: `## Summary
{{summary}}

## Affected URL / Endpoint
\`\`\`
{{url}}
\`\`\`

## Steps to Reproduce
{{repro}}

## Proof of Concept
{{poc}}

## Impact
{{impact}}

## Suggested Remediation
{{remediation}}

## References
- {{references}}

---
**Severity (CVSS 3.1):** {{cvss}}
**Reporter:** {{handle}}
`
  },
  {
    id: 'h1-xss',
    title: 'HackerOne — Stored / Reflected XSS',
    description: 'Template específico para reportar XSS.',
    template: `## Summary
{{title}} permite execução de JavaScript no contexto da vítima através de input não sanitizado em {{location}}.

## Affected Endpoint
\`\`\`
{{url}}
\`\`\`

## Steps to Reproduce
1. Acesse \`{{url}}\` autenticado como qualquer usuário.
2. Em {{location}}, envie o payload:
   \`\`\`
   {{payload}}
   \`\`\`
3. Quando outra vítima visualizar {{trigger}}, o JavaScript será executado em sua sessão.

## Proof of Concept
{{poc}}

## Impact
Um atacante pode:
- Roubar cookies de sessão (caso \`HttpOnly\` não esteja definido).
- Executar ações em nome da vítima (CSRF amplificado).
- Realizar phishing/keylogging dentro do contexto confiável da aplicação.
- Comprometer contas administrativas se um admin visualizar o payload.

## Suggested Remediation
- Sanitizar saída em todos os pontos de renderização (escape contextual).
- Implementar uma CSP estrita restringindo \`script-src\`.
- Marcar cookies de sessão como \`HttpOnly\` e \`Secure\`.

## References
- CWE-79: https://cwe.mitre.org/data/definitions/79.html
- OWASP XSS Prevention Cheat Sheet
- {{references}}

**CVSS 3.1:** {{cvss}}
`
  },
  {
    id: 'h1-idor',
    title: 'HackerOne — IDOR / Broken Access Control',
    description: 'Modelo para reportar acesso não autorizado a recursos.',
    template: `## Summary
O endpoint \`{{endpoint}}\` é vulnerável a Insecure Direct Object Reference (IDOR), permitindo que qualquer usuário autenticado acesse/modifique recursos pertencentes a outros usuários alterando o parâmetro \`{{param}}\`.

## Affected Endpoint
\`\`\`
{{endpoint}}
\`\`\`

## Steps to Reproduce
1. Logue como **Usuário A** e capture um request legítimo para o recurso próprio.
2. Identifique o parâmetro de identificação: \`{{param}}\`.
3. Logue como **Usuário B** (ou crie nova conta).
4. Repita a requisição substituindo \`{{param}}\` pelo valor do recurso do Usuário A.
5. Observe que a resposta retorna/modifica dados que não pertencem ao Usuário B.

## Proof of Concept
{{poc}}

## Impact
- Vazamento de dados privados de outros usuários.
- Modificação/deleção não autorizada de recursos.
- Possível elevação para acesso a dados administrativos dependendo do escopo.

## Suggested Remediation
- Implementar verificações de autorização server-side em todo recurso, validando ownership.
- Considerar uso de identificadores opacos (UUIDs aleatórios) em vez de IDs sequenciais.
- Adicionar testes automatizados de autorização nos endpoints críticos.

## References
- CWE-639: https://cwe.mitre.org/data/definitions/639.html
- OWASP API Security Top 10 — API1:2023 BOLA

**CVSS 3.1:** {{cvss}}
`
  },
  {
    id: 'h1-ssrf',
    title: 'HackerOne — SSRF',
    description: 'Template para Server-Side Request Forgery.',
    template: `## Summary
O endpoint \`{{endpoint}}\` aceita uma URL controlada pelo usuário através do parâmetro \`{{param}}\` sem validação adequada, permitindo Server-Side Request Forgery (SSRF) para serviços internos e metadata de cloud.

## Affected Endpoint
\`\`\`
{{endpoint}}
\`\`\`

## Steps to Reproduce
1. Envie uma requisição para \`{{endpoint}}\` com \`{{param}}=http://169.254.169.254/latest/meta-data/\`.
2. Observe que a resposta retorna conteúdo do serviço de metadata AWS (não acessível externamente).
3. {{additionalSteps}}

## Proof of Concept
\`\`\`
{{poc}}
\`\`\`

## Impact
- Acesso a serviços internos (Redis, ElasticSearch, dashboards admin).
- Leitura de credenciais temporárias IAM via metadata AWS — potencial pivot total para a conta cloud.
- Port scanning da rede interna.
- Em alguns casos, RCE via Redis/memcached.

## Suggested Remediation
- Validar URLs server-side com allowlist de domínios.
- Bloquear ranges privados (RFC 1918) e link-local (169.254.0.0/16).
- Resolver DNS e validar IP antes de seguir o request.
- Quando AWS, habilitar IMDSv2 (token requirement).
- Desabilitar redirects automáticos.

## References
- CWE-918: https://cwe.mitre.org/data/definitions/918.html
- OWASP API Security Top 10 — API7:2023 SSRF

**CVSS 3.1:** {{cvss}}
`
  },
  {
    id: 'pentest-exec',
    title: 'Pentest — Executive Summary',
    description: 'Sumário executivo para entregas de pentest.',
    template: `# Pentest Report — {{client}}

**Período:** {{period}}
**Escopo:** {{scope}}
**Metodologia:** OWASP WSTG, OWASP Top 10, PTES
**Responsável:** {{tester}}

## Resumo Executivo
Foram identificadas **{{totalFindings}}** vulnerabilidades durante o engagement, distribuídas em:

| Severidade | Quantidade |
|------------|------------|
| Critical   | {{critical}} |
| High       | {{high}} |
| Medium     | {{medium}} |
| Low        | {{low}} |
| Info       | {{info}} |

## Principais Achados
{{topFindings}}

## Recomendações Estratégicas
{{strategicRecs}}

## Próximos Passos
- Priorizar remediação dos achados Critical/High em {{slaHigh}} dias.
- Retestar findings após correção.
- Avaliar implantação de WAF/RASP para defesa em camadas.
`
  },
  {
    id: 'bugcrowd',
    title: 'Bugcrowd VRT-style',
    description: 'Formato compatível com Vulnerability Rating Taxonomy.',
    template: `**Vulnerability Type:** {{vrtCategory}}
**VRT Sub-category:** {{vrtSub}}
**Asset:** {{asset}}
**Severity (estimated):** {{severity}}

## Description
{{description}}

## Steps to Reproduce
{{repro}}

## Supporting Material / References
{{references}}

## Impact
{{impact}}
`
  },
  {
    id: 'burp-oast',
    title: 'Burp Suite — OAST / Collaborator',
    description: 'SSRF, XXE, blind injection detectados via Burp Collaborator ou interactsh.',
    template: `## Summary
O endpoint \`{{endpoint}}\` é vulnerável a **{{vulnType}}** com interação out-of-band (OAST), confirmada através de callback no servidor Burp Collaborator/interactsh.

## Affected Endpoint
\`\`\`
{{endpoint}}
\`\`\`

## Burp Collaborator Payload
\`\`\`
{{collaboratorPayload}}
\`\`\`

## Steps to Reproduce
1. Configure o Burp Suite Professional e obtenha um payload do Collaborator (ou use interactsh: \`interactsh-client\`).
2. Envie a seguinte requisição para \`{{endpoint}}\`:
\`\`\`
{{request}}
\`\`\`
3. No painel do Burp Collaborator, observe uma ou mais interações DNS/HTTP originárias do servidor alvo.
4. {{additionalSteps}}

## Collaborator Interactions (PoC)
\`\`\`
{{interactions}}
\`\`\`

## Impact
{{impact}}

## Suggested Remediation
- Implementar allowlist de domínios/IPs para qualquer funcionalidade de fetch remoto.
- Bloquear ranges privados (RFC 1918) e link-local no servidor.
- Para XXE: desabilitar processamento de entidades externas no parser XML.
- Para OAST em headers: sanitizar inputs que propagam para lookups DNS/HTTP.

## References
- CWE-918 (SSRF), CWE-611 (XXE), CWE-74 (Injection)
- OWASP Testing Guide — WSTG-INPV-19
- {{references}}

**CVSS 3.1:** {{cvss}}
`
  },
  {
    id: 'caido',
    title: 'Caido — Web Proxy Finding',
    description: 'Template estruturado para achados capturados via Caido proxy.',
    template: `## Vulnerability: {{title}}

**Target:** {{target}}
**Endpoint:** \`{{endpoint}}\`
**Method:** {{method}}
**Parameter:** \`{{param}}\`
**Severity:** {{severity}}
**CWE:** {{cwe}}

---

## Description
{{description}}

## Request (Caido Replay)
\`\`\`http
{{request}}
\`\`\`

## Response
\`\`\`http
{{response}}
\`\`\`

## Steps to Reproduce
{{repro}}

## Proof of Concept
{{poc}}

## Impact
{{impact}}

## Remediation
{{remediation}}

## References
- {{references}}

---
**CVSS 3.1:** {{cvss}}
**Tested with:** Caido v{{caidoVersion}}
`
  },
  {
    id: 'intigriti',
    title: 'Intigriti — Standard Report',
    description: 'Formato otimizado para submissão na plataforma Intigriti.',
    template: `## Description
{{description}}

## Domain / Asset
\`{{asset}}\`

## Steps to Reproduce
{{repro}}

## Proof of Concept
{{poc}}

## Observed vs Expected
**Observed:** {{observed}}
**Expected:** {{expected}}

## Impact
{{impact}}

## Recommended Fix
{{remediation}}

## References
{{references}}

---
**Severity:** {{severity}}
**CVSS 3.1:** {{cvss}}
**CWE:** {{cwe}}
`
  },
  {
    id: 'custom-blank',
    title: 'Custom — Template em branco',
    description: 'Ponto de partida livre — edite o template direto neste campo.',
    template: `# {{title}}

**Data:** {{date}}
**Alvo:** {{target}}
**Severidade:** {{severity}}

## Descrição
{{description}}

## Reprodução
{{repro}}

## Impacto
{{impact}}

## Remediação
{{remediation}}
`
  },
  {
    id: 'sysreptor-finding',
    title: 'SysReptor — Finding Template',
    description: 'Template de achado no formato SysReptor (campos: title, cvss, severity, affected_components, description, impact, recommendation, poc, references).',
    template: `# {{title}}

| Field                  | Value |
|------------------------|-------|
| **Severity**           | {{severity}} |
| **CVSS Vector**        | \`{{cvss}}\` |
| **CVSS Score**         | {{cvss_score}} |
| **CWE**                | {{cwe}} |
| **Affected Components**| {{affected_components}} |

---

## Description
{{description}}

## Impact
{{impact}}

## Proof of Concept
\`\`\`
{{proof_of_concept}}
\`\`\`

## Recommendation
{{recommendation}}

### Short Recommendation
{{short_recommendation}}

## References
{{references}}
`
  },
  {
    id: 'sysreptor-report',
    title: 'SysReptor — Full Pentest Report',
    description: 'Estrutura completa de relatório de pentest no formato SysReptor (executive summary + findings list).',
    template: `# Penetration Test Report

## Document Information

| Field        | Value |
|--------------|-------|
| **Client**   | {{customer}} |
| **Project**  | {{title}} |
| **Version**  | {{report_version}} |
| **Date**     | {{report_date}} |
| **Pentesters** | {{pentesters}} |
| **Reviewed by** | {{reviewer}} |

---

## Executive Summary

{{executive_summary}}

### Findings Overview

| Severity   | Count |
|------------|-------|
| Critical   | {{count_critical}} |
| High       | {{count_high}} |
| Medium     | {{count_medium}} |
| Low        | {{count_low}} |
| Info       | {{count_info}} |
| **Total**  | **{{count_total}}** |

---

## Scope

### In-Scope Assets
{{scope_description}}

### Out-of-Scope
{{out_of_scope}}

### Testing Period
{{start_date}} — {{end_date}}

---

## Methodology

{{methodology}}

---

## Findings

### Finding #1 — {{finding_1_title}}

**Severity:** {{finding_1_severity}}
**CVSS:** \`{{finding_1_cvss}}\`
**Affected Component:** {{finding_1_component}}

#### Description
{{finding_1_description}}

#### Impact
{{finding_1_impact}}

#### Proof of Concept
\`\`\`
{{finding_1_poc}}
\`\`\`

#### Recommendation
{{finding_1_recommendation}}

#### References
{{finding_1_references}}

---

## Remediation Plan

| Finding | Severity | Responsible | Deadline | Status |
|---------|----------|-------------|----------|--------|
| {{finding_1_title}} | {{finding_1_severity}} | {{responsible}} | {{deadline}} | Open |

---

## Conclusion

{{conclusion}}

---

*Report generated with [Pentest Arsenal](https://github.com/volksec/pentest-arsenal) · SysReptor template*
`
  }
]

// Extract {{vars}} from a template string preserving insertion order.
export function extractVars(tpl) {
  const seen = new Set()
  const re = /\{\{(\w+)\}\}/g
  let m
  while ((m = re.exec(tpl)) !== null) seen.add(m[1])
  return [...seen]
}

export function renderTemplate(tpl, values) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => values[k] ?? `{{${k}}}`)
}
