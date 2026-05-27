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
  },

  // ── Compliance Templates ──────────────────────────────────────────────────────

  {
    id: 'iso27001',
    title: 'ISO/IEC 27001:2022 — Security Assessment',
    description: 'Relatório de avaliação de controles baseado no Anexo A da ISO 27001:2022.',
    template: `# ISO/IEC 27001:2022 — Security Assessment Report

**Organization:** {{company}}
**Assessment Date:** {{date}}
**Assessor:** {{handle}}
**Scope:** {{scope}}

---

## Executive Summary

{{summary}}

---

## Scope & Objectives

This assessment evaluates the implementation and effectiveness of information security controls in accordance with ISO/IEC 27001:2022, Annex A.

**Assets in scope:** {{scope}}
**Assessment period:** {{date}}

---

## Methodology

Controls were assessed against the 93 controls defined in ISO/IEC 27001:2022 Annex A, grouped into 4 themes:

| Theme | Controls |
|-------|----------|
| Organizational (A.5) | 37 controls |
| People (A.6) | 8 controls |
| Physical (A.7) | 14 controls |
| Technological (A.8) | 34 controls |

Rating scale: **Conformant** / **Partially Conformant** / **Non-Conformant** / **Not Applicable**

---

## Key Findings

### Non-Conformities

{{topFindings}}

### Risks Identified

{{impact}}

---

## Control Assessment Summary

| Control Domain | Status | Observations |
|----------------|--------|--------------|
| A.5 Organizational Controls | {{ctrl_org}} | {{obs_org}} |
| A.6 People Controls | {{ctrl_people}} | {{obs_people}} |
| A.7 Physical Controls | {{ctrl_physical}} | {{obs_physical}} |
| A.8 Technological Controls | {{ctrl_tech}} | {{obs_tech}} |

---

## Recommendations

{{strategicRecs}}

---

## Remediation Plan

| Non-Conformity | Control Ref | Priority | Owner | Target Date |
|----------------|-------------|----------|-------|-------------|
| {{finding_1_title}} | {{ctrl_ref}} | {{finding_1_severity}} | {{responsible}} | {{deadline}} |

---

## Conclusion

{{conclusion}}

---
*Assessment conducted per ISO/IEC 27001:2022. Generated with [Pentest Arsenal](https://github.com/volksec/pentest-arsenal).*
`
  },

  {
    id: 'pcidss',
    title: 'PCI-DSS v4.0 — Security Assessment Report',
    description: 'Report de avaliação de segurança alinhado ao PCI-DSS 4.0 (ROC/SAQ).',
    template: `# PCI-DSS v4.0 — Security Assessment Report (SAR)

**Merchant / Service Provider:** {{company}}
**Assessment Date:** {{date}}
**Qualified Security Assessor (QSA):** {{handle}}
**Assessment Type:** {{assessment_type}}

---

## Executive Summary

{{summary}}

---

## Scope

**Cardholder Data Environment (CDE):** {{scope}}
**Systems in scope:** {{scope}}
**Assessment period:** {{date}}

---

## PCI-DSS Requirements Summary

| Req | Title | Status | Findings |
|-----|-------|--------|----------|
| 1 | Network Security Controls | {{req1}} | |
| 2 | Secure Configurations | {{req2}} | |
| 3 | Protect Stored Account Data | {{req3}} | |
| 4 | Protect Data in Transit | {{req4}} | |
| 5 | Protect Against Malicious Software | {{req5}} | |
| 6 | Secure Systems and Software | {{req6}} | |
| 7 | Restrict Access by Business Need | {{req7}} | |
| 8 | Identify Users and Authenticate Access | {{req8}} | |
| 9 | Restrict Physical Access | {{req9}} | |
| 10 | Log and Monitor All Access | {{req10}} | |
| 11 | Test Security Regularly | {{req11}} | |
| 12 | Support Information Security with Policies | {{req12}} | |

---

## Vulnerabilities Found

{{topFindings}}

---

## Steps to Reproduce

{{repro}}

---

## Evidence

{{poc}}

---

## Impact Assessment

{{impact}}

---

## Remediation Requirements

{{strategicRecs}}

### Remediation Deadlines

| Finding | PCI Requirement | Priority | Deadline |
|---------|-----------------|----------|----------|
| {{finding_1_title}} | {{ctrl_ref}} | Immediate | {{deadline}} |

---

## Conclusion

{{conclusion}}

---

**Overall PCI-DSS Compliance Status:** {{compliance_status}}

*Report generated with [Pentest Arsenal](https://github.com/volksec/pentest-arsenal) · PCI-DSS v4.0*
`
  },

  {
    id: 'owasp-asvs',
    title: 'OWASP ASVS 4.0 — Application Security Verification',
    description: 'Verificação de segurança de aplicação conforme OWASP ASVS 4.0 Level 1/2/3.',
    template: `# OWASP ASVS 4.0 — Application Security Verification Report

**Application:** {{company}}
**Target URL:** {{url}}
**Assessment Date:** {{date}}
**Assessor:** {{handle}}
**ASVS Level:** {{asvs_level}}

---

## Executive Summary

{{summary}}

---

## Application Overview

**Target:** {{url}}
**Technology Stack:** {{stack}}
**ASVS Level Assessed:** {{asvs_level}} (Level 1 = automated, Level 2 = manual, Level 3 = complete)

---

## ASVS Chapter Results

| Chapter | Title | Pass | Fail | N/A |
|---------|-------|------|------|-----|
| V1 | Architecture, Design and Threat Modeling | | | |
| V2 | Authentication | | | |
| V3 | Session Management | | | |
| V4 | Access Control | | | |
| V5 | Validation, Sanitization and Encoding | | | |
| V6 | Stored Cryptography | | | |
| V7 | Error Handling and Logging | | | |
| V8 | Data Protection | | | |
| V9 | Communication | | | |
| V10 | Malicious Code | | | |
| V11 | Business Logic | | | |
| V12 | Files and Resources | | | |
| V13 | API and Web Service | | | |
| V14 | Configuration | | | |

---

## Failed Verification Requirements

{{topFindings}}

---

## Proof of Concept

{{poc}}

---

## Steps to Reproduce

{{repro}}

---

## Impact

{{impact}}

---

## HTTP Request / Response Evidence

**Request:**
\`\`\`http
{{request}}
\`\`\`

**Response:**
\`\`\`http
{{response}}
\`\`\`

---

## Recommendations

{{remediation}}

---

## References

- OWASP ASVS 4.0: https://owasp.org/www-project-application-security-verification-standard/
- {{references}}

---

**ASVS Compliance Score:** {{compliance_status}}

*Report generated with [Pentest Arsenal](https://github.com/volksec/pentest-arsenal) · OWASP ASVS 4.0*
`
  },

  {
    id: 'nist-csf',
    title: 'NIST CSF 2.0 — Cybersecurity Assessment',
    description: 'Avaliação de maturidade de segurança baseada no NIST Cybersecurity Framework 2.0.',
    template: `# NIST CSF 2.0 — Cybersecurity Assessment Report

**Organization:** {{company}}
**Assessment Date:** {{date}}
**Assessor:** {{handle}}
**Scope:** {{scope}}

---

## Executive Summary

{{summary}}

---

## Assessment Methodology

This assessment evaluates cybersecurity maturity across the six NIST CSF 2.0 Functions using a Tier scale (1–4):

| Tier | Label | Description |
|------|-------|-------------|
| 1 | Partial | Ad hoc, reactive |
| 2 | Risk Informed | Aware but inconsistent |
| 3 | Repeatable | Formal, consistent |
| 4 | Adaptive | Continuously improving |

---

## CSF Function Assessment

### GV — Govern
**Current Tier:** {{tier_govern}} / 4

{{obs_govern}}

---

### ID — Identify
**Current Tier:** {{tier_identify}} / 4

{{obs_identify}}

---

### PR — Protect
**Current Tier:** {{tier_protect}} / 4

{{obs_protect}}

---

### DE — Detect
**Current Tier:** {{tier_detect}} / 4

{{obs_detect}}

---

### RS — Respond
**Current Tier:** {{tier_respond}} / 4

{{obs_respond}}

---

### RC — Recover
**Current Tier:** {{tier_recover}} / 4

{{obs_recover}}

---

## Maturity Summary

| Function | Current Tier | Target Tier | Gap |
|----------|-------------|-------------|-----|
| GV Govern | {{tier_govern}} | {{target_govern}} | |
| ID Identify | {{tier_identify}} | {{target_identify}} | |
| PR Protect | {{tier_protect}} | {{target_protect}} | |
| DE Detect | {{tier_detect}} | {{target_detect}} | |
| RS Respond | {{tier_respond}} | {{target_respond}} | |
| RC Recover | {{tier_recover}} | {{target_recover}} | |

---

## Key Findings & Gaps

{{topFindings}}

---

## Impact Assessment

{{impact}}

---

## Strategic Recommendations

{{strategicRecs}}

---

## Improvement Roadmap

| Priority | Recommendation | Function | Owner | Timeline |
|----------|---------------|----------|-------|----------|
| High | {{finding_1_title}} | | {{responsible}} | {{deadline}} |

---

## Conclusion

{{conclusion}}

---

*Assessment based on NIST CSF 2.0 (Feb 2024). Generated with [Pentest Arsenal](https://github.com/volksec/pentest-arsenal).*
`
  },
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
