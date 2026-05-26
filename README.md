# PentestArsenal

Workspace web profissional para **pentesters** e caçadores de **bug bounty**, construído em React + Vite + Tailwind. Funciona 100% no navegador (modo offline) com persistência em `localStorage` e, opcionalmente, com um backend Python para automação avançada.

## Módulos Offline

- **Dashboard** — visão geral de alvos, findings, severidades e atalhos.
- **Targets / Escopo** — cadastro de programas (HackerOne, Bugcrowd, etc.) com escopo in/out, status e notas.
- **Findings** — tracker de vulnerabilidades com severidade, status, CVSS 3.1, CVE/CWE multi-tag, integração NIST NVD, upload de POC (base64), repro, impacto, remediação e notas privadas; filtros avançados; **import direto de Burp Suite XML, OWASP ZAP XML e Nessus CSV**.
- **Checklists** — OWASP Top 10 (2021), OWASP API Security Top 10 (2023), Recon Checklist e Pre-Report QA, com progresso por alvo.
- **Payloads** — biblioteca curada (XSS, SQLi, SSRF, LFI, CMDi, XXE, Open Redirect, SSTI, JWT, CSRF/CORS, miscelânea) com copy-to-clipboard.
- **Wordlists** — 5 wordlists builtin (diretórios, parâmetros, extensões, subdomínios, paths de API REST) + CRUD para wordlists customizadas, download `.txt`.
- **Tools** — calculadora **CVSS 3.0/3.1/4.0** (unificada, comparativo de score), **encoder/decoder** multi-formato, **JWT decoder**, **hash generator**, **security headers analyzer**, **UUID/token generator**, **gerador CPF/CNPJ em massa** com validador.
- **Recon** — comandos parametrizáveis (subfinder, amass, httpx, nuclei, sqlmap, etc.) + grupos de **Google Dorks**, **Shodan Dorks** e **GitHub Dorks**; domínios Multi: Web, API, Mobile, Network, Infra, Hardware, LLM, Cloud.
- **Reports** — templates Markdown (HackerOne, Bugcrowd, Pentest Executive, Burp Suite/OAST, Caido, Intigriti, Custom) com preview renderizado, edição manual do Markdown, variáveis editáveis, export PDF e **geração automática via IA**.
- **Personas** — gerador de identidades fictícias (BR + 13 países) para ambientes de teste autorizados; campos completos (CPF, RG válidos para BR; IDs locais para outros países), export JSON.

## Módulos Backend (Python FastAPI)

- **Auto Recon** — pipeline de 9 etapas (subfinder → dnsx → httpx → gowitness → ffuf → nuclei → nikto → **nmap** → **subdomain takeover check**) com filas, pause/resume/cancel e live log via WebSocket.
- **AI Assistant** — chat com Claude / ChatGPT / DeepSeek / **Ollama (local)** com contexto injetável; **geração automática de relatório** a partir dos findings.
- **OCR** — extração de texto de screenshots via pytesseract.
- **PDF Server** — geração de PDF server-side via WeasyPrint com tema profissional.
- **Integrações** — export de findings para Notion, Jira e Slack; **webhooks de notificação Discord/Telegram** ao concluir jobs ou detectar findings críticos.
- **Bug Programs** — proxy para APIs HackerOne e Bugcrowd.
- **SysReptor** — integração bidirecional completa: import JSON/ZIP/pull, export JSON/ZIP/push, sync.
- **System** — monitoramento de CPU, memória, disco, rede; checagem e auto-install de tools.
- **Logs / Monitors / Users / Settings** — gestão operacional completa.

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
- [ ] **2FA TOTP** — Google Authenticator / Authy para login no backend
- [ ] **Audit log imutável** — histórico de todas as alterações de findings com diff
- [ ] **Múltiplos projetos** — isolamento completo de dados por projeto (findings, targets, checklists, scans)
- [ ] **Scope validator** — verifica se um URL/IP está no escopo do projeto ativo

#### 📊 Visualização
- [ ] **Attack surface map** — grafo D3.js: alvos → subdomínios → findings
- [ ] **Timeline de vulnerabilidades** — histórico visual de findings ao longo do tempo
- [ ] **SSL/TLS analyzer** — checar certificate, expiração, cifras fracas

---

## Aviso Ético

Esta aplicação é destinada a **testes em ambientes autorizados** — laboratórios próprios, contratos de pentest assinados e programas oficiais de bug bounty. **Não** a use para testar sistemas sem autorização explícita. Os dados de personas são 100% fictícios. O autor não se responsabiliza por uso indevido.
