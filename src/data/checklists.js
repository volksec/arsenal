// Curated security testing checklists.
// Sources: OWASP Top 10 (2021), OWASP API Security Top 10 (2023),
// OWASP WSTG v4.2 (selected items), Mobile Top 10 (2024 RC).
// Adapted/condensed for daily bug-bounty use. Always defer to the
// official documents when reporting.

export const CHECKLISTS = [
  {
    id: 'owasp-top-10',
    title: 'OWASP Top 10 (2021)',
    description: 'Os 10 riscos mais críticos em aplicações web.',
    sections: [
      {
        id: 'a01',
        title: 'A01 — Broken Access Control',
        items: [
          'Verificar IDOR em endpoints com identificadores numéricos/UUIDs',
          'Testar bypass de role via parâmetros (admin=true, role=admin)',
          'Validar acesso a recursos de outros tenants/usuários',
          'Testar method override (POST→PUT/DELETE via X-HTTP-Method-Override)',
          'Verificar acesso direto a URLs administrativas sem auth',
          'Testar path traversal em downloads/uploads',
          'Bypass via case-sensitivity (/Admin vs /admin)',
          'Verificar exposição de chaves JWT/cookies entre subdomínios'
        ]
      },
      {
        id: 'a02',
        title: 'A02 — Cryptographic Failures',
        items: [
          'TLS configurado em todos endpoints (sem fallback HTTP)',
          'Headers HSTS presentes e com preload',
          'Cookies com flags Secure, HttpOnly, SameSite',
          'Algoritmos modernos (sem MD5/SHA1 em assinaturas)',
          'Dados sensíveis não trafegam em GET/URL',
          'JWT não usa "none" ou algoritmos fracos',
          'Senhas armazenadas com bcrypt/argon2/scrypt',
          'Tokens de sessão com entropia suficiente'
        ]
      },
      {
        id: 'a03',
        title: 'A03 — Injection',
        items: [
          'SQLi em todos parâmetros (GET, POST, headers, cookies)',
          'NoSQL injection em campos de login/busca',
          'Command injection em campos que aceitam input para processos',
          'LDAP injection em buscas de diretório',
          'XSS reflected, stored, DOM-based',
          'SSTI em campos renderizados como template',
          'XML injection / XXE em parsers XML',
          'CRLF injection em headers de resposta'
        ]
      },
      {
        id: 'a04',
        title: 'A04 — Insecure Design',
        items: [
          'Fluxos críticos têm rate limiting (login, reset, OTP)',
          'Funcionalidades sensíveis exigem re-autenticação',
          'Workflows de aprovação não podem ser pulados',
          'Limites de negócio enforced server-side (qtd, preço, etc)',
          'Captcha em endpoints públicos abusáveis'
        ]
      },
      {
        id: 'a05',
        title: 'A05 — Security Misconfiguration',
        items: [
          'Headers de segurança presentes (CSP, X-Frame, X-Content-Type)',
          'Sem painéis admin/debug expostos (/debug, /actuator, /phpinfo)',
          'Stack traces não vazam em produção',
          'Diretórios não listáveis',
          'Configs default alteradas (admin/admin, etc)',
          'CORS não usa * com credentials',
          'S3 buckets / blobs não públicos',
          'Versões de software ofuscadas (Server header)'
        ]
      },
      {
        id: 'a06',
        title: 'A06 — Vulnerable & Outdated Components',
        items: [
          'Identificar versões de libs JS via /static, sourcemaps',
          'Verificar CVEs conhecidos em frameworks/CMS',
          'Plugins WP/Drupal/Joomla atualizados',
          'Bibliotecas com prototype pollution conhecido',
          'Dependências do package.json sem vulnerabilidades (npm audit)'
        ]
      },
      {
        id: 'a07',
        title: 'A07 — Identification & Authentication Failures',
        items: [
          'Brute force protection no login e MFA',
          'Username enumeration via mensagens diferentes',
          'Política de senha forte',
          'Recuperação de senha sem tokens previsíveis',
          'Sessão invalida após logout server-side',
          'Sessão expira por inatividade',
          'MFA não pode ser bypassado',
          'OAuth: redirect_uri validado, state parameter, PKCE'
        ]
      },
      {
        id: 'a08',
        title: 'A08 — Software & Data Integrity Failures',
        items: [
          'Pacotes/CDNs verificados com SRI',
          'Updates assinados',
          'CI/CD não expõe segredos',
          'Deserialização insegura (Java, Python pickle, .NET BinaryFormatter)',
          'Webhooks autenticados (HMAC, mTLS)'
        ]
      },
      {
        id: 'a09',
        title: 'A09 — Security Logging & Monitoring Failures',
        items: [
          'Tentativas falhas geram log (sem expor passwords)',
          'Logs não permitem injection (CRLF, log forging)',
          'Alertas configurados para eventos críticos',
          'Logs não vazam dados sensíveis'
        ]
      },
      {
        id: 'a10',
        title: 'A10 — Server-Side Request Forgery (SSRF)',
        items: [
          'Endpoints que aceitam URL externa filtram metadata services',
          'Bypass via DNS rebinding, redirects, alternative IP encodings',
          'Schemes não-HTTP bloqueados (file://, gopher://, dict://)',
          'Cloud metadata (169.254.169.254, fd00:ec2::254) bloqueada',
          'Webhooks/imports/SSO callbacks validados'
        ]
      }
    ]
  },

  {
    id: 'api-top-10',
    title: 'OWASP API Security Top 10 (2023)',
    description: 'Riscos específicos para APIs REST e GraphQL.',
    sections: [
      {
        id: 'api1',
        title: 'API1 — Broken Object Level Authorization (BOLA)',
        items: [
          'Trocar IDs no path/body por IDs de outros usuários',
          'Testar UUIDs previsíveis',
          'Verificar /users/me vs /users/{id}',
          'GraphQL: testar queries com IDs arbitrários'
        ]
      },
      {
        id: 'api2',
        title: 'API2 — Broken Authentication',
        items: [
          'Tokens JWT verificados (alg, signature)',
          'Refresh tokens com rotação',
          'API keys não em URL/query string',
          'Brute force em endpoints de login'
        ]
      },
      {
        id: 'api3',
        title: 'API3 — Broken Object Property Level Authorization',
        items: [
          'Mass assignment via campos extras no body',
          'Excessive data exposure (resposta retorna mais do que UI mostra)',
          'GraphQL introspection vaza schema sensível'
        ]
      },
      {
        id: 'api4',
        title: 'API4 — Unrestricted Resource Consumption',
        items: [
          'Rate limit por usuário e por IP',
          'Limites em paginação (page_size=99999)',
          'Limites em uploads (size, contagem)',
          'GraphQL: query depth e complexity limits'
        ]
      },
      {
        id: 'api5',
        title: 'API5 — Broken Function Level Authorization',
        items: [
          'Endpoints admin acessíveis por user comum',
          'Method tampering (GET → POST/DELETE)',
          'Versões antigas de endpoints (/v1 vs /v2) com checks diferentes'
        ]
      },
      {
        id: 'api6',
        title: 'API6 — Unrestricted Access to Sensitive Business Flows',
        items: [
          'Compras em massa, registros, votos sem captcha/rate limit',
          'Workflows com etapas puláveis',
          'Reservas sem proteção contra scalping'
        ]
      },
      {
        id: 'api7',
        title: 'API7 — Server Side Request Forgery (SSRF)',
        items: [
          'Importação por URL (avatars, RSS, webhooks)',
          'PDF/screenshot generators',
          'OAuth/SAML callbacks',
          'Validar SSRF a metadata services'
        ]
      },
      {
        id: 'api8',
        title: 'API8 — Security Misconfiguration',
        items: [
          'Erros não vazam stack traces',
          'CORS configurado adequadamente',
          'Verbose error messages desabilitadas',
          'Versões de software não expostas em headers'
        ]
      },
      {
        id: 'api9',
        title: 'API9 — Improper Inventory Management',
        items: [
          'Endpoints /v1/, /v2/, /beta/, /old/, /test/',
          'Hosts: dev., staging., qa., internal., api2.',
          'Documentação Swagger/OpenAPI exposta',
          'Endpoints depreciados ainda funcionais'
        ]
      },
      {
        id: 'api10',
        title: 'API10 — Unsafe Consumption of APIs',
        items: [
          'APIs de terceiros consumidas sem validação',
          'Dados de upstream tratados como confiáveis',
          'Sem timeout/retries adequados',
          'TLS verification não desabilitada'
        ]
      }
    ]
  },

  {
    id: 'recon-checklist',
    title: 'Recon & Discovery Checklist',
    description: 'Roteiro de reconhecimento para um novo alvo de bug bounty.',
    sections: [
      {
        id: 'passive',
        title: 'Recon passivo',
        items: [
          'Enumerar subdomínios (subfinder, amass, assetfinder, crt.sh)',
          'Buscar em arquivos públicos (Wayback, Github, GitLab, Pastebin)',
          'Google dorks: site:target.com, ext:env, intext:"api_key"',
          'Shodan / Censys / FOFA por ASN e CIDRs',
          'DNS history (SecurityTrails, ViewDNS)',
          'Certificate transparency (crt.sh, censys.io)',
          'LinkedIn / OSINT para entender estrutura técnica',
          'Buscar leaks de credenciais (HaveIBeenPwned, dehashed)'
        ]
      },
      {
        id: 'active',
        title: 'Recon ativo',
        items: [
          'Resolução DNS dos subdomínios encontrados (dnsx, massdns)',
          'Port scanning (nmap, naabu) nos hosts vivos',
          'HTTP probing (httpx) - status, title, tech',
          'Screenshot dos endpoints (gowitness, aquatone)',
          'Tech fingerprinting (wappalyzer, whatweb)',
          'Crawl + JS parsing (katana, gospider)',
          'Endpoints/parâmetros (waymore, gau, paramspider)',
          'Diretórios e arquivos (ffuf, feroxbuster com wordlists adequadas)',
          'Buscar por VHosts (ffuf -H "Host: FUZZ.target.com")'
        ]
      },
      {
        id: 'analysis',
        title: 'Análise',
        items: [
          'Mapear superfície de ataque por tipo (web, API, mobile, S3)',
          'Identificar tech stack para focar payloads',
          'Anotar endpoints sem auth ou com auth fraca',
          'Listar uploads, redirects, SSRF candidates',
          'Documentar findings de baixo esforço primeiro'
        ]
      }
    ]
  },

  {
    id: 'pre-report',
    title: 'Pre-Report Quality Checklist',
    description: 'Antes de submeter o report, garanta o básico para evitar duplicatas/N/A.',
    sections: [
      {
        id: 'validation',
        title: 'Validação',
        items: [
          'Confirmei que o alvo está in-scope',
          'Reproduzi o bug em sessão limpa (browser anônimo, sem extensões)',
          'Verifiquei se não é comportamento conhecido/documentado',
          'PoC funciona consistentemente (não é race rara)',
          'Impacto explicado de forma clara e demonstrável',
          'Severidade alinhada com a política do programa',
          'Sem dados sensíveis de outros usuários no relatório',
          'Sem testes destrutivos (DELETE, DoS)'
        ]
      },
      {
        id: 'report',
        title: 'Conteúdo do report',
        items: [
          'Título objetivo: <vulnerabilidade> em <endpoint>',
          'Sumário em 1-2 frases',
          'Passos de reprodução numerados e mínimos',
          'Request/Response brutos (sem cookies pessoais)',
          'PoC (URL, código, vídeo) anexada',
          'Impacto de negócio claro',
          'Remediação sugerida',
          'Referências (OWASP, CWE, CVE)'
        ]
      }
    ]
  }
]
