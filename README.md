# PentestArsenal v4.0

Workspace web profissional para **pentesters** e caçadores de **bug bounty**, construído em React + Vite + Tailwind. Funciona 100% no navegador (modo offline) com persistência em `localStorage` e, opcionalmente, com um backend Python para automação avançada.

## Módulos Offline

- **Dashboard** — visão geral de alvos, findings, severidades e atalhos.
- **Targets / Escopo** — cadastro de programas (HackerOne, Bugcrowd, etc.) com escopo in/out, status e notas.
- **Findings** — tracker de vulnerabilidades com severidade, status, CVSS 3.1, CVE/CWE multi-tag, integração NIST NVD, upload de POC (base64), repro, impacto, remediação e notas privadas; filtros avançados; **import: Burp Suite XML, OWASP ZAP XML, Nessus CSV, OpenVAS XML, Semgrep/Trivy/Grype JSON**; **GitHub Issues automático** por finding.
- **Checklists** — OWASP Top 10 (2021), OWASP API Security Top 10 (2023), Recon Checklist e Pre-Report QA, com progresso por alvo.
- **Payloads** — biblioteca curada (XSS, SQLi, SSRF, LFI, CMDi, XXE, Open Redirect, SSTI, JWT, CSRF/CORS, miscelânea) com copy-to-clipboard.
- **Wordlists** — 5 wordlists builtin (diretórios, parâmetros, extensões, subdomínios, paths de API REST) + CRUD para wordlists customizadas, download `.txt`.
- **Tools** — calculadora **CVSS 3.0/3.1/4.0** (unificada, comparativo de score), **encoder/decoder** multi-formato, **JWT decoder**, **hash generator**, **security headers analyzer**, **SSL/TLS analyzer**, **Scope Validator**, **ASN Lookup** (org, CIDRs, RDAP), **Nuclei template manager**, **UUID/token generator**, **gerador CPF/CNPJ em massa** com validador.
- **Recon** — comandos parametrizáveis (subfinder, amass, httpx, nuclei, sqlmap, etc.) + grupos de **Google Dorks**, **Shodan Dorks** e **GitHub Dorks**; domínios Multi: Web, API, Mobile, Network, Infra, Hardware, LLM, Cloud.
- **Reports** — templates Markdown (HackerOne, Bugcrowd, Pentest Executive, Burp Suite/OAST, Caido, Intigriti, Custom) com preview renderizado, edição manual do Markdown, variáveis editáveis, export PDF e **geração automática via IA**.
- **Personas** — gerador de identidades fictícias (BR + 13 países) para ambientes de teste autorizados; campos completos (CPF, RG válidos para BR; IDs locais para outros países), export JSON.

## Módulos Backend (Python FastAPI)

- **Auto Recon** — pipeline de 10 etapas (subfinder → dnsx → httpx → gowitness → ffuf → **nmap** → **subdomain takeover** → **JS secret finder** → nuclei → nikto) com filas, pause/resume/cancel e live log via WebSocket.
- **AI Assistant** — chat com Claude / ChatGPT / DeepSeek / **Ollama (local)** com contexto injetável e **threads persistentes por projeto**; **geração automática de relatório** a partir dos findings; **triage automático** de severidade/CWE/CVE.
- **Executive Dashboard** — Risk Score, MTTR, distribuição de severidades, tendência mensal, top vulnerabilidades.
- **Attack Surface Map** — grafo D3.js interativo: alvo → subdomínios → hosts → findings.
- **Timeline de Vulnerabilidades** — histórico visual de findings com filtros de severidade e status.
- **OCR** — extração de texto de screenshots via pytesseract.
- **PDF/DOCX** — geração de relatório server-side: PDF via WeasyPrint, **Word (.docx) via python-docx** com tabela de severidades colorida.
- **Integrações** — export para Notion, Jira, Slack; **GitHub Issues automático** por finding; **webhook genérico** com assinatura HMAC-SHA256; notificações Discord, Telegram e **Email SMTP**.
- **Bug Programs** — proxy para APIs HackerOne e Bugcrowd.
- **SysReptor** — integração bidirecional completa: import JSON/ZIP/pull, export JSON/ZIP/push, sync.
- **System** — monitoramento de CPU, memória, disco, rede; checagem e auto-install de tools.
- **Logs / Monitors / Users / Settings** — gestão operacional completa; **2FA TOTP**, **audit log imutável** (hash encadeado), **gerenciamento de sessões** (JTI revocation).

## Stack

- **Frontend**: React 18 + Vite 5, TailwindCSS 3 (tema dark cyberpunk), lucide-react
- **Backend**: FastAPI, Uvicorn, JWT auth (python-jose), bcrypt (passlib), asyncio, psutil, APScheduler
- **Testes**: Vitest + jsdom (frontend), pytest + pytest-asyncio (backend)
- **Docker**: suporte via `Dockerfile` + `docker-compose.yml`

## Como rodar localmente

### Pré-requisitos

| Ferramenta | Versão mínima | Necessário para |
|------------|--------------|-----------------|
| [Node.js](https://nodejs.org) | 18+ | Frontend |
| [Python](https://python.org) | 3.9+ | Backend (opcional) |
| [Docker](https://docker.com) | — | Opção tudo-em-um |

---

### Opção 1 — Só o Frontend (modo offline)

```bash
git clone https://github.com/volksec/pentest-arsenal.git
cd pentest-arsenal
npm install
npm run dev
```

Acesse **http://localhost:5173**.

---

### Opção 2 — Frontend + Backend (modo completo)

**Terminal 1 — Frontend:**
```bash
npm install && npm run dev
```

**Terminal 2 — Backend:**
```bash
# Windows
backend\start.bat

# Linux / macOS
bash backend/start.sh
```

Credenciais padrão: `admin / admin123` — **troque na primeira vez que logar**.

---

### Opção 3 — Docker

```bash
docker compose up -d   # http://localhost:5000
```

---

## Roadmap

### ✅ v1.5 — Concluído
- [x] Integração com HackerOne / Bugcrowd APIs
- [x] OCR de screenshots para extração de evidências
- [x] Export para Notion / Jira / Slack
- [x] EPSS score + CISA KEV overlay nos CVEs
- [x] ExploitDB lookup por CVE
- [x] Relatórios PDF server-side (WeasyPrint)
- [x] AI Assistant (Claude) para análise de findings
- [x] Integração bidirecional com SysReptor
- [x] Edição manual de Markdown nos Report Templates

### ✅ v1.6 — Concluído
- [x] CVSS 4.0 — calculadora paralela com comparativo 3.1 vs 4.0
- [x] Multi-domain support — Web, API, Mobile, Network, Infra, Hardware, LLM, Cloud
- [x] AI Agents pentest content (prompts especializados por domínio)

### ✅ v1.7 — Concluído
- [x] Wordlist upload em Auto Recon (substituiu dropdown fixo)
- [x] AI Assistant: Ollama (local/free), key-clear, botões de login direto para web chat
- [x] Findings Explorer — visualização tabulada por domínio (Resumo, Subdomínios, HTTP Probe, Vulns, Screenshots) com gráfico de severidade
- [x] Bulk delete para Concluídos Recentemente e dados de scan por alvo
- [x] Security hardening: 6 vulnerabilidades SAST corrigidas (path traversal, file read, auth, upload limit, screenshot auth, WebSocket auth)

### ✅ v2.0 — Concluído

#### 🔌 Import de Scanners
- [x] **Import Burp Suite XML** — ingestão de issues exportados do Burp direto nos Findings
- [x] **Import OWASP ZAP XML** — import de alertas ZAP com mapeamento de risco → severidade
- [x] **Import Nessus CSV** — import de findings Nessus com plugin ID, CVE e severidade
- [ ] **Import OpenVAS XML** — suporte ao formato GVM/OpenVAS

#### 🤖 IA Avançada
- [x] **Geração automática de relatório** — AI escreve relatório completo a partir dos findings selecionados (pentest, bug bounty, executive)
- [ ] **Triage inteligente** — AI sugere severidade e CWE com base na descrição
- [ ] **Sugestão de remediação** — AI gera remediação contextualizada para cada finding
- [ ] **Executive Summary automático** — resumo executivo em um clique

#### 🔍 Recon Avançado
- [x] **Nmap integration** — port scan (top ports + service detection) como etapa do pipeline
- [ ] **Subdomain takeover checker** — detecta CNAMEs apontando para serviços órfãos
- [ ] **JS secret finder** — extrai secrets/tokens de arquivos JavaScript (LinkFinder, JSFinder)
- [ ] **Nuclei custom templates** — upload e gestão de templates .yaml personalizados

#### 🔔 Notificações & Alertas
- [x] **Discord webhook** — embed rico ao concluir job ou cancelar pipeline
- [x] **Telegram webhook** — alerta via bot Telegram com formatação HTML
- [ ] **Email SMTP** — notificação por e-mail ao completar recon

#### 🔐 Segurança & Organização
- [x] **Security hardening v2.1** — 12 vulnerabilidades corrigidas (ver abaixo)
- [ ] **2FA TOTP** — Google Authenticator / Authy para login no backend
- [ ] **Audit log imutável** — histórico de todas as alterações de findings com diff
- [ ] **Múltiplos projetos** — isolamento completo de dados por projeto (findings, targets, checklists, scans)
- [ ] **Scope validator** — verifica se um URL/IP está no escopo do projeto ativo

#### 📊 Visualização
- [ ] **Attack surface map** — grafo D3.js: alvos → subdomínios → findings
- [ ] **Timeline de vulnerabilidades** — histórico visual de findings ao longo do tempo
- [ ] **SSL/TLS analyzer** — checar certificate, expiração, cifras fracas

---

### ✅ v3.0 — Concluído

#### 🔐 Autenticação & Controle de Acesso
- [x] **2FA TOTP** — Google Authenticator / Authy; QR code na primeira ativação, fallback via recovery codes
- [x] **Audit log imutável** — append-only log de todas as ações (login, CRUD findings, config changes) com hash encadeado
- [x] **Session management** — listagem e revogação de sessões ativas por usuário (JTI blocklist)
- [x] **Senha forte obrigatória** — complexidade mínima: maiúscula + número + símbolo

#### 🗂️ Gestão de Projetos
- [x] **Múltiplos projetos** — isolamento completo de dados por projeto (findings, targets, checklists, scans, relatórios)
- [x] **Scope validator** — verifica em tempo real se URL/IP está no escopo do projeto ativo
- [x] **Project templates** — modelos pré-configurados para web app, API, mobile, infra, cloud
- [x] **Export por projeto** — zip completo de um projeto (findings + relatórios + screenshots + evidências)

#### 🤖 IA Avançada
- [x] **Triage automático** — AI classifica severidade e sugere CWE/CVE ao criar finding
- [x] **Remediação contextualizada** — AI gera passos de remediação específicos por tecnologia detectada
- [x] **Chat com contexto de findings** — thread persistente referenciando findings do projeto ativo
- [x] **Análise de diff de scan** — AI compara dois scans e destaca o que piorou/melhorou
- [x] **Resumo executivo automático** — AI gera resumo executivo em linguagem não-técnica para gestores
- [ ] **Suporte a modelos locais avançados** — Mistral, CodeLlama, Llama 3 via Ollama (Ollama básico já suportado)

#### 🔍 Recon Avançado
- [x] **Subdomain takeover checker** — detecta CNAMEs apontando para serviços órfãos (GitHub Pages, S3, Heroku, etc.)
- [x] **JS secret finder** — extrai secrets/tokens/endpoints de arquivos JavaScript com 16+ padrões de regex
- [x] **Nuclei custom templates** — upload e gestão de templates `.yaml` personalizados via UI
- [x] **Historical recon diff** — compara resultados de scans anteriores e destaca novos subdomínios/portas/vulns
- [x] **Cloud asset discovery** — detecção de assets em AWS/Azure/GCP/Cloudflare/Vercel/Netlify/Heroku e 10+ provedores via fingerprints DNS e CNAME
- [x] **ASN lookup** — enumeração de CIDRs e IPs de um ASN alvo via bgpview.io + RDAP

#### 📊 Visualização & Relatórios
- [x] **Attack surface map** — grafo interativo D3.js: alvo → subdomínios → portas → findings (clicável)
- [x] **Timeline de vulnerabilidades** — histórico visual de abertura/fechamento de findings ao longo do tempo
- [x] **SSL/TLS analyzer** — certificate info, expiração, cifras fracas, HSTS, certificate transparency
- [x] **Executive dashboard** — métricas agregadas: MTTR, distribuição de severidades, tendência de riscos
- [x] **Relatório DOCX** — export Word para clientes que exigem `.docx` além de PDF/Markdown

#### 🔌 Integrações & Notificações
- [x] **Import OpenVAS/GVM XML** — suporte ao formato GVM 22+
- [x] **Import Semgrep/Trivy/Grype** — vulnerabilidades de código e containers
- [x] **Email SMTP** — notificação ao completar recon ou encontrar finding crítico
- [x] **Webhook genérico** — payload customizável com HMAC-SHA256 para integração com qualquer sistema
- [x] **GitHub Issues** — cria issue automaticamente para cada finding confirmado (com labels de severidade)

---

### ✅ v4.0 — Concluído

#### 🤖 IA & Automação
- [x] **Auto-import de findings de scan** — botão "Import to Findings" na aba Vulnerabilities do Job Report injeta achados do Nuclei diretamente no tracker de Findings, com deduplicação e vinculação ao projeto ativo
- [x] **Suporte a modelos locais avançados** — Ollama com listagem dinâmica de modelos instalados (Mistral, Llama 3, CodeLlama, etc.) via `/api/ai/models`
- [x] **AI-assisted payload mutation** — botão "AI" em cada payload gera 5 variações de bypass/evasão usando o provider AI configurado
- [x] **Análise de código-fonte** — ferramenta Code Review (AI) na aba Tools: cola código, AI retorna lista de vulnerabilidades com severidade, descrição, recomendação e CWE

#### 🔍 Recon & Discovery
- [x] **Port fingerprinting avançado** — aba Ports no Job Report exibe dados do nmap XML (IP, porta, protocolo, estado, serviço, produto/versão)
- [x] **GraphQL schema discovery** — ferramenta GraphQL Discovery na aba Tools: envia introspection query via backend (com proteção SSRF), renderiza árvore de tipos interativa
- [x] **Parameter discovery** — grupo "Parameter Discovery" nos Recon Commands com Arjun (GET/POST/JSON), x8, paramspider e gau
- [x] **Technology detection** — ferramenta Tech Detector na aba Tools: fingerprint de tecnologias por cabeçalhos HTTP e corpo da resposta (Wappalyzer-style, client-side)

#### 📊 Reporting & Compliance
- [x] **Templates de compliance** — ISO 27001:2022, PCI-DSS v4.0, OWASP ASVS 4.0 (L1/L2/L3) e NIST CSF 2.0 adicionados ao Report Templates
- [x] **Métricas de remediação SLA** — Executive Dashboard exibe SLA breaches por severidade (Crítico >7d, Alto >30d, Médio >90d), idade média de findings abertos e lista de violações
- [x] **Comparativo de scans** — Executive Dashboard com comparativo lado a lado entre projetos (total, críticos, altos, open, resolved, risk score, Δ)
- [ ] **Report co-autoria** — múltiplos usuários editando o mesmo relatório em tempo real

#### 🔐 Segurança & Multi-tenant
- [x] **RBAC completo** — 3 roles: Admin (full access), Pentester (write ops), Viewer (read-only); role badge na sidebar; admin-only nav items (Users, Settings); backend `require_pentester` dependency
- [ ] **SSO / SAML** — login via provedor corporativo (Okta, Azure AD)
- [x] **Vault de credenciais** — armazenamento local criptografado com AES-256-GCM (Web Crypto API, PBKDF2 key derivation), reveal/copy por campo, senha mestre não recuperável
- [x] **Audit log exportável** — botão "Audit Log" em Logs exporta o log imutável em JSON; endpoint `/api/audit/export` suporta JSON e CSV

#### 🔌 Integrações
- [x] **DefectDojo** — export de findings via API v2 (cria engagement + importa findings com severidade/status/verificação mapeados)
- [x] **Splunk / Elastic SIEM** — push para Splunk HEC e Elasticsearch bulk API; botão "SIEM Export" no header de Findings
- [ ] **Burp Suite Extension** — plugin Burp que envia findings diretamente para o PentestArsenal

---

## Aviso Ético

Esta aplicação é destinada a **testes em ambientes autorizados** — laboratórios próprios, contratos de pentest assinados e programas oficiais de bug bounty. **Não** a use para testar sistemas sem autorização explícita. Os dados de personas são 100% fictícios. O autor não se responsabiliza por uso indevido.
