# PentestArsenal

Workspace web profissional para **pentesters** e caçadores de **bug bounty**, construído em React + Vite + Tailwind. Funciona 100% no navegador, sem backend, com persistência em `localStorage` e backup/restore em JSON.

## Módulos

- **Dashboard** — visão geral de alvos, findings, severidades e atalhos.
- **Targets / Escopo** — cadastro de programas (HackerOne, Bugcrowd, etc.) com escopo in/out, status e notas.
- **Findings** — tracker de vulnerabilidades com severidade, status, CVSS, repro, impacto, remediação e referências; filtros e busca.
- **Checklists** — OWASP Top 10 (2021), OWASP API Security Top 10 (2023), Recon Checklist e Pre-Report QA, com progresso por alvo.
- **Payloads** — biblioteca curada (XSS, SQLi, SSRF, LFI, CMDi, XXE, Open Redirect, SSTI, JWT, CSRF/CORS, miscelânea) com copy-to-clipboard.
- **Tools** — calculadora **CVSS 3.1**, **encoder/decoder** multi-formato (Base64, URL, Hex, HTML, Unicode, Binary, ROT13), **JWT decoder** com alerts, **hash generator** (MD5/SHA-1/256/384/512), **security headers analyzer** com score, **gerador de UUID/tokens/senhas**.
- **Recon** — comandos parametrizáveis (subfinder, amass, httpx, dnsx, naabu, nmap, ffuf, feroxbuster, katana, nuclei, sqlmap, etc.) — preencha as variáveis uma vez e gere os comandos prontos.
- **Reports** — templates Markdown estilo HackerOne / Bugcrowd / Pentest Executive com variáveis editáveis, preview ao vivo e export `.md`.

## Stack

- React 18 + Vite 5
- TailwindCSS 3 (modo dark)
- lucide-react (ícones)
- Sem backend — tudo client-side. Dados em `localStorage` (chave prefixada `pa::`)

## Como rodar

```bash
# requer Node.js 18+
npm install
npm run dev      # http://localhost:5173
```

Build de produção:

```bash
npm run build
npm run preview  # http://localhost:4173
```

## Backup & restauração

Use os botões no rodapé da sidebar:

- **Exportar backup** — gera `pentest-arsenal-backup-<timestamp>.json` com tudo.
- **Importar backup** — restaura a partir de um JSON exportado.
- **Limpar tudo** — apaga todas as chaves `pa::*` do `localStorage`.

## Estrutura

```
pentest-arsenal/
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── index.css
    ├── hooks/
    │   └── useLocalStorage.js
    ├── lib/
    │   └── utils.js
    ├── data/
    │   ├── checklists.js
    │   ├── payloads.js
    │   ├── reconCommands.js
    │   └── reportTemplates.js
    └── components/
        ├── PageHeader.jsx
        ├── CopyButton.jsx
        ├── Dashboard.jsx
        ├── Targets.jsx
        ├── Findings.jsx
        ├── Checklists.jsx
        ├── Payloads.jsx
        ├── ReconCommands.jsx
        ├── ReportTemplates.jsx
        ├── Tools.jsx
        └── tools/
            ├── CvssCalculator.jsx
            ├── EncoderTool.jsx
            ├── JwtDecoder.jsx
            ├── HashTool.jsx
            ├── HeaderAnalyzer.jsx
            └── UuidGenerator.jsx
```

## Aviso ético

Esta aplicação é destinada a **testes em ambientes autorizados** — laboratórios próprios, contratos de pentest assinados e programas oficiais de bug bounty. **Não** a use para testar sistemas para os quais você não tenha autorização explícita. O autor não se responsabiliza por uso indevido.

## Próximos passos sugeridos

- Adicionar suporte a Markdown rendering no preview de reports.
- Sincronização opcional via WebDAV / Git / Supabase.
- Templates extras (Burp Suite, Caido) e wordlists customizadas.
- Integração com APIs de programas (HackerOne, Bugcrowd) via proxy próprio.
