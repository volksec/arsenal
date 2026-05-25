# PentestArsenal

Workspace web profissional para **pentesters** e caçadores de **bug bounty**, construído em React + Vite + Tailwind. Funciona 100% no navegador (modo offline) com persistência em `localStorage` e, opcionalmente, com um backend Python para automação avançada.

## Módulos Offline

- **Dashboard** — visão geral de alvos, findings, severidades e atalhos.
- **Targets / Escopo** — cadastro de programas (HackerOne, Bugcrowd, etc.) com escopo in/out, status e notas.
- **Findings** — tracker de vulnerabilidades com severidade, status, CVSS 3.1, CVE/CWE multi-tag, integração NIST NVD, upload de POC (base64), repro, impacto, remediação e notas privadas; filtros avançados por escopo, tipo, severidade e status.
- **Checklists** — OWASP Top 10 (2021), OWASP API Security Top 10 (2023), Recon Checklist e Pre-Report QA, com progresso por alvo.
- **Payloads** — biblioteca curada (XSS, SQLi, SSRF, LFI, CMDi, XXE, Open Redirect, SSTI, JWT, CSRF/CORS, miscelânea) com copy-to-clipboard.
- **Wordlists** — 5 wordlists builtin (diretórios, parâmetros, extensões, subdomínios, paths de API REST) + CRUD para wordlists customizadas, download `.txt`.
- **Tools** — calculadora **CVSS 3.1**, **encoder/decoder** multi-formato, **JWT decoder**, **hash generator**, **security headers analyzer**, **UUID/token generator**, **gerador CPF/CNPJ em massa** com validador.
- **Recon** — comandos parametrizáveis (subfinder, amass, httpx, nuclei, sqlmap, etc.) + grupos de **Google Dorks**, **Shodan Dorks** e **GitHub Dorks**.
- **Reports** — templates Markdown (HackerOne, Bugcrowd, Pentest Executive, Burp Suite/OAST, Caido, Intigriti, Custom) com preview renderizado, edição manual do Markdown, variáveis editáveis e export PDF (nativo + servidor).
- **Personas** — gerador de identidades fictícias (BR + 13 países) para ambientes de teste autorizados; campos completos (CPF, RG válidos para BR; IDs locais para outros países), export JSON.

## Módulos Backend (Python FastAPI)

- **Auto Recon** — pipeline de 7 etapas (subfinder → dnsx → httpx → gowitness → ffuf → nuclei → nikto) com filas, pause/resume/cancel e live log via WebSocket.
- **AI Assistant** — chat com Claude (claude-haiku-4-5), sugestão de payloads, análise de findings, janela de 20 mensagens com contexto injetável.
- **OCR** — extração de texto de screenshots via pytesseract; resultado inserível diretamente nas notas de findings.
- **PDF Server** — geração de PDF server-side via WeasyPrint com tema profissional.
- **Integrações** — export de findings para Notion (database), Jira (issues) e Slack (webhook).
- **Bug Programs** — proxy para APIs HackerOne e Bugcrowd; lista programas ativos com escopo.
- **SysReptor** — integração bidirecional completa: import JSON/ZIP/pull remoto, export JSON/ZIP/push, sync com detecção de conflitos, templates.
- **System** — monitoramento de CPU, memória, disco, rede; checagem e auto-install de tools.
- **Logs** — visualizador de logs com filtros de nível, source e texto.
- **Monitors** — monitores de URLs/arquivos para detecção automática de novos targets.
- **Users** — gestão de usuários com roles admin/user (somente admin).
- **Settings** — configuração de concorrência, retenção, HTTPS e CORS.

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

Todos os módulos locais funcionam sem backend. Basta Node.js instalado.

```bash
# 1. Clone o repositório (se ainda não tiver)
git clone https://github.com/volksec/pentest-arsenal.git
cd pentest-arsenal

# 2. Instale as dependências
npm install

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

Acesse **http://localhost:5173** — o navegador abre automaticamente.

> Para gerar o build de produção e servir localmente:
> ```bash
> npm run build
> npm run preview   # http://localhost:4173
> ```

---

### Opção 2 — Frontend + Backend (modo completo)

Habilita Auto Recon, System Monitor, Logs, Monitors, Users e Settings.

**Terminal 1 — Frontend:**
```bash
npm install
npm run dev          # http://localhost:5173
```

**Terminal 2 — Backend:**
```bash
# Windows
backend\start.bat

# Linux / macOS
bash backend/start.sh
```

O script cria automaticamente um `.venv`, instala as dependências Python e sobe o servidor em **http://localhost:5000**.

Credenciais padrão: `admin / admin123` — **troque na primeira vez que logar**.

> O frontend detecta o backend automaticamente. Quando conectado, os módulos **Backend** ficam disponíveis na sidebar (ponto verde).

---

### Opção 3 — Docker (tudo-em-um)

Frontend + backend + tools numa só imagem. Requer [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
docker compose up -d
```

Acesse **http://localhost:5000**. Os dados ficam no volume `pentest_data`.

```bash
docker compose down          # para
docker compose logs -f       # logs em tempo real
```

---

## Testes

```bash
# Frontend (Vitest)
npm test              # modo watch (re-executa ao salvar)
npm run test:run      # executa uma vez e sai
npm run test:coverage # relatório de cobertura em coverage/

# Backend (pytest)
cd backend
pip install pytest pytest-asyncio
pytest tests/ -v
```

## Personas Fictícias

O módulo **Personas** gera identidades 100% fictícias para uso em formulários de teste, seed de banco de dados, QA e CTF:

- **Brasil**: CPF com dígitos verificadores corretos (algoritmo Receita Federal), RG, dados de todos os 27 estados, 6 domínios de e-mail nacionais.
- **Internacional**: 13 países (US, GB, DE, FR, ES, IT, PT, AU, CA, AR, MX, CO, JP) com formatos de telefone e documento locais.
- Gere de 1 a 100 personas, filtre por país/sexo/faixa etária, exporte JSON, copie campo a campo.
- Endpoint backend: `POST /api/personas/generate`.

## CVE / NIST NVD

No módulo **Findings**, cada CVE adicionado pode ser consultado na [NIST NVD](https://nvd.nist.gov/) diretamente do navegador:

- Busca com cache de 1h no `localStorage` para evitar sobrecarga da API.
- Exibe score CVSS V3.1/V3.0/V2, severidade, vetor, CWEs, referências e descrição em inglês.
- Timeout de 8s com retry automático em erros 5xx.

## Backup & Restauração

Use os botões no rodapé da sidebar:

- **Exportar backup** — gera `pentest-arsenal-backup-<timestamp>.json`.
- **Importar backup** — restaura a partir de um JSON exportado.
- **Sync Supabase** — sincronização opcional via Supabase REST (sem SDK extra).
- **Limpar tudo** — apaga todos os dados locais.

## Estrutura

```
pentest-arsenal/
├── backend/                  # FastAPI backend
│   ├── main.py               # App principal + todos os routers
│   ├── auth.py               # JWT + gestão de usuários
│   ├── jobs.py               # Fila de jobs assíncrona
│   ├── pipeline.py           # Pipeline de recon (7 etapas)
│   ├── persona.py            # Gerador de personas (mirror Python)
│   ├── ai_assistant.py       # Claude API chat endpoint
│   ├── ocr_service.py        # OCR via pytesseract
│   ├── pdf_export.py         # PDF server-side via WeasyPrint
│   ├── integrations.py       # Notion / Jira / Slack export
│   ├── bug_programs.py       # Proxy HackerOne / Bugcrowd
│   ├── sysreptor.py          # Integração bidirecional SysReptor
│   ├── monitor.py            # Monitores de URL/arquivo
│   ├── system_monitor.py     # Métricas psutil
│   ├── cleanup.py            # Limpeza automática agendada
│   ├── config.py             # Pydantic Settings
│   ├── tools_check.py        # Checagem e install de tools
│   ├── requirements.txt
│   ├── start.sh / start.bat
│   └── tests/
│       ├── test_persona.py
│       └── test_sysreptor.py
├── src/
│   ├── lib/
│   │   ├── api.js            # Cliente HTTP para o backend
│   │   ├── nistApi.js        # Fetch NIST NVD com cache
│   │   ├── epssApi.js        # EPSS + CISA KEV
│   │   ├── personaGen.js     # Gerador de personas (JS)
│   │   ├── printReport.js    # Export PDF via print window
│   │   ├── sync.js           # Sync Supabase
│   │   └── utils.js
│   ├── components/           # Todos os módulos React
│   └── tests/
│       ├── personaGen.test.js
│       └── nistApi.test.js
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Roadmap

### ✅ v1.5 — Concluído

- [x] Integração com HackerOne / Bugcrowd APIs via proxy backend
- [x] OCR de screenshots para extração automática de evidências
- [x] Export para Notion / Jira / Slack
- [x] EPSS score + CISA KEV overlay nos CVEs
- [x] ExploitDB lookup por CVE
- [x] Relatórios em PDF server-side (WeasyPrint)
- [x] Assistente IA para sugestão de payloads e análise de findings
- [x] Integração bidirecional com SysReptor (import / export / sync / templates)
- [x] Edição manual de Markdown nos Report Templates

### 🔜 v1.6 — Próximas funcionalidades

- [ ] **CVSS 4.0** — calculadora paralela à 3.1 existente, com comparativo de score
- [ ] **Import Burp Suite XML / OWASP ZAP** — ingestão automática de findings a partir de exports das ferramentas
- [ ] **Notificações Telegram / Discord** — alerta automático ao concluir jobs de recon ou detectar findings críticos
- [ ] **Mapa de superfície de ataque** — visualização em grafo (alvos → subdomínios → findings) com D3.js
- [ ] **Editor visual de templates** — UI para criar e editar templates de relatório sem editar Markdown cru
- [ ] **2FA (TOTP)** — autenticação de dois fatores para login no backend (RFC 6238)
- [ ] **Audit log imutável** — histórico de todas as alterações de findings com diff side-by-side
- [ ] **Interactsh / Burp Collaborator** — geração de payloads com callback e detecção de interações blind (SSRF, XXE, etc.)
- [ ] **Geração automática de relatório** — converte os findings do tracker em relatório preenchido via IA + template selecionado
- [ ] **Múltiplos projetos** — isolamento completo de dados por projeto (findings, targets, checklists, recon)

## Aviso Ético

Esta aplicação é destinada a **testes em ambientes autorizados** — laboratórios próprios, contratos de pentest assinados e programas oficiais de bug bounty. **Não** a use para testar sistemas sem autorização explícita. Os dados de personas são 100% fictícios. O autor não se responsabiliza por uso indevido.
