import { useMemo, useState } from 'react'
import { Cpu, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react'

// Pattern-based technology fingerprinting (client-side, no backend needed)
const SIGNATURES = [
  // Servers
  { name: 'Apache',      category: 'Server',       pattern: /apache/i,                        header: 'server' },
  { name: 'Nginx',       category: 'Server',       pattern: /nginx/i,                          header: 'server' },
  { name: 'IIS',         category: 'Server',       pattern: /microsoft-iis/i,                  header: 'server' },
  { name: 'Caddy',       category: 'Server',       pattern: /caddy/i,                          header: 'server' },
  { name: 'LiteSpeed',   category: 'Server',       pattern: /litespeed/i,                      header: 'server' },
  { name: 'OpenResty',   category: 'Server',       pattern: /openresty/i,                      header: 'server' },
  { name: 'Cloudflare',  category: 'CDN',          pattern: /cloudflare/i,                     header: 'server' },
  { name: 'Vercel',      category: 'Hosting',      pattern: /vercel/i,                         header: 'server' },
  { name: 'Netlify',     category: 'Hosting',      pattern: /netlify/i,                        header: 'server' },

  // Frameworks / Languages (via headers + body)
  { name: 'PHP',         category: 'Language',     pattern: /php/i,                            header: 'x-powered-by' },
  { name: 'ASP.NET',     category: 'Framework',    pattern: /asp\.net/i,                       header: 'x-powered-by' },
  { name: 'Express',     category: 'Framework',    pattern: /express/i,                        header: 'x-powered-by' },
  { name: 'Ruby on Rails', category: 'Framework',  pattern: /phusion passenger|railsenv/i,     header: 'x-powered-by' },

  // Cookies → framework hints
  { name: 'Laravel',     category: 'Framework',    pattern: /laravel_session/i,                header: 'set-cookie' },
  { name: 'Django',      category: 'Framework',    pattern: /csrftoken|django/i,               header: 'set-cookie' },
  { name: 'Rails',       category: 'Framework',    pattern: /_rails_session/i,                 header: 'set-cookie' },
  { name: 'Spring Boot', category: 'Framework',    pattern: /jsessionid/i,                     header: 'set-cookie' },
  { name: 'WordPress',   category: 'CMS',          pattern: /wordpress_logged_in|wp-settings/i, header: 'set-cookie' },

  // Security headers (presence/absence detection)
  { name: 'HSTS',        category: 'Security',     pattern: /.+/,                              header: 'strict-transport-security' },
  { name: 'CSP',         category: 'Security',     pattern: /.+/,                              header: 'content-security-policy' },
  { name: 'X-Frame',     category: 'Security',     pattern: /.+/,                              header: 'x-frame-options' },
  { name: 'CORS',        category: 'Security',     pattern: /.+/,                              header: 'access-control-allow-origin' },

  // Interesting headers
  { name: 'WAF (Akamai)',      category: 'WAF',    pattern: /akamai/i,                         header: 'x-check-cacheable' },
  { name: 'WAF (Imperva)',     category: 'WAF',    pattern: /incap_ses|visid_incap/i,          header: 'set-cookie' },
  { name: 'WAF (AWS)',         category: 'WAF',    pattern: /awswaf|aws-cf/i,                  header: 'x-amzn-requestid' },
  { name: 'AWS S3',            category: 'Cloud',  pattern: /AmazonS3/i,                       header: 'server' },
  { name: 'AWS CloudFront',    category: 'CDN',    pattern: /cloudfront/i,                     header: 'via' },
  { name: 'Varnish',           category: 'Cache',  pattern: /varnish/i,                        header: 'via' },
  { name: 'Squid',             category: 'Cache',  pattern: /squid/i,                          header: 'via' },
]

// Body-based signatures
const BODY_SIGNATURES = [
  { name: 'WordPress',   category: 'CMS',      pattern: /wp-content|wp-includes|WordPress/i },
  { name: 'Joomla',      category: 'CMS',      pattern: /joomla|com_content/i },
  { name: 'Drupal',      category: 'CMS',      pattern: /drupal|Drupal\.settings/i },
  { name: 'React',       category: 'Frontend', pattern: /react\.development|__reactFiber|data-reactroot/i },
  { name: 'Vue.js',      category: 'Frontend', pattern: /vue\.runtime|__vue__|data-v-/i },
  { name: 'Angular',     category: 'Frontend', pattern: /ng-version|angular\.min|ng-app/i },
  { name: 'jQuery',      category: 'Frontend', pattern: /jquery\.min\.js|jQuery v\d/i },
  { name: 'Bootstrap',   category: 'Frontend', pattern: /bootstrap\.min\.css|bootstrap\.bundle/i },
  { name: 'Stripe',      category: 'Payment',  pattern: /stripe\.com\/v3|Stripe\(/i },
  { name: 'Google Analytics', category: 'Analytics', pattern: /UA-\d{6,}|gtag\(|google-analytics\.com/i },
  { name: 'Hotjar',      category: 'Analytics', pattern: /hotjar|hj\(\"create/i },
  { name: 'Sentry',      category: 'Monitoring', pattern: /sentry\.io|Sentry\.init/i },
  { name: 'phpinfo()',   category: 'Exposure', pattern: /<title>phpinfo\(\)<\/title>/i },
  { name: 'Swagger UI',  category: 'API Docs', pattern: /swagger-ui|swagger\.json/i },
]

const CAT_COLORS = {
  Server:    'bg-blue-500/15 text-blue-300 border-blue-500/30',
  CDN:       'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Hosting:   'bg-teal-500/15 text-teal-300 border-teal-500/30',
  Language:  'bg-purple-500/15 text-purple-300 border-purple-500/30',
  Framework: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  CMS:       'bg-pink-500/15 text-pink-300 border-pink-500/30',
  Frontend:  'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  Security:  'bg-green-500/15 text-green-300 border-green-500/30',
  WAF:       'bg-red-500/15 text-red-300 border-red-500/30',
  Cloud:     'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Cache:     'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  Analytics: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  Payment:   'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Monitoring:'bg-slate-500/15 text-slate-300 border-slate-500/30',
  Exposure:  'bg-red-600/20 text-red-300 border-red-600/40',
  'API Docs':'bg-amber-500/15 text-amber-300 border-amber-500/30',
}

const MISSING_SEC_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-frame-options',
  'x-content-type-options',
  'permissions-policy',
  'referrer-policy',
]

function parseHeaders(raw) {
  const map = {}
  for (const line of raw.split('\n')) {
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const k = line.slice(0, idx).trim().toLowerCase()
    const v = line.slice(idx + 1).trim()
    if (k && v) map[k] = v
  }
  return map
}

function detect(headers, body) {
  const found = []

  for (const sig of SIGNATURES) {
    const val = headers[sig.header]
    if (val && sig.pattern.test(val)) {
      found.push({ name: sig.name, category: sig.category, via: `${sig.header}: ${val.slice(0, 80)}` })
    }
  }

  for (const sig of BODY_SIGNATURES) {
    if (body && sig.pattern.test(body)) {
      found.push({ name: sig.name, category: sig.category, via: 'response body' })
    }
  }

  // Deduplicate by name
  return found.filter((t, i, a) => a.findIndex(x => x.name === t.name) === i)
}

function missingSecHeaders(headers) {
  return MISSING_SEC_HEADERS.filter(h => !headers[h])
}

export default function TechDetector() {
  const [headers, setHeaders] = useState('')
  const [body, setBody] = useState('')
  const [showMissing, setShowMissing] = useState(true)
  const [activeTab, setActiveTab] = useState('headers')

  const parsedHeaders = useMemo(() => parseHeaders(headers), [headers])
  const detected = useMemo(() => detect(parsedHeaders, body), [parsedHeaders, body])
  const missing = useMemo(() => missingSecHeaders(parsedHeaders), [parsedHeaders])

  const byCategory = useMemo(() => {
    const map = {}
    for (const t of detected) {
      ;(map[t.category] = map[t.category] || []).push(t)
    }
    return Object.entries(map)
  }, [detected])

  const hasInput = headers.trim().length > 0 || body.trim().length > 0

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <div className="flex gap-2 mb-2">
          {['headers', 'body'].map(t => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                activeTab === t ? 'bg-cyber-accent text-cyber-bg' : 'text-slate-300 hover:bg-cyber-panel'
              }`}
            >
              {t === 'headers' ? 'Cabeçalhos HTTP' : 'Corpo da Resposta'}
            </button>
          ))}
        </div>

        {activeTab === 'headers' && (
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[160px]"
            placeholder={'Cole os cabeçalhos HTTP aqui:\n\nHTTP/1.1 200 OK\nServer: nginx/1.18.0\nX-Powered-By: PHP/7.4.3\nSet-Cookie: PHPSESSID=abc; Path=/\nContent-Type: text/html; charset=UTF-8'}
            value={headers}
            onChange={e => setHeaders(e.target.value)}
            spellCheck={false}
          />
        )}

        {activeTab === 'body' && (
          <textarea
            className="input w-full font-mono text-xs resize-none min-h-[160px]"
            placeholder="Cole parte do HTML/JS da resposta aqui para detectar frameworks frontend, CMSs, analytics, etc."
            value={body}
            onChange={e => setBody(e.target.value)}
            spellCheck={false}
          />
        )}
      </div>

      {hasInput && (
        <div className="space-y-3">
          {detected.length === 0 ? (
            <div className="card p-4 text-center text-sm text-slate-500">
              <Cpu className="w-8 h-8 mx-auto mb-2 opacity-30" />
              Nenhuma tecnologia reconhecida nos dados fornecidos.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Cpu size={14} />
                <span>{detected.length} tecnologia{detected.length !== 1 ? 's' : ''} detectada{detected.length !== 1 ? 's' : ''}</span>
              </div>

              {byCategory.map(([cat, techs]) => {
                const cls = CAT_COLORS[cat] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className={`inline-flex px-2 py-0.5 rounded border text-xs font-semibold ${cls}`}>{cat}</div>
                    <div className="space-y-1 ml-2">
                      {techs.map((t, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs">
                          <span className="text-slate-200 font-medium w-32 shrink-0">{t.name}</span>
                          <span className="text-slate-500 font-mono truncate">{t.via}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {missing.length > 0 && (
            <div className="card p-4 border-yellow-500/20 bg-yellow-500/5">
              <button
                onClick={() => setShowMissing(o => !o)}
                className="flex items-center gap-2 text-xs font-semibold text-yellow-400 w-full"
              >
                {showMissing ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <AlertTriangle size={13} />
                {missing.length} Security Header{missing.length !== 1 ? 's' : ''} Ausente{missing.length !== 1 ? 's' : ''}
              </button>
              {showMissing && (
                <div className="mt-2 space-y-1">
                  {missing.map(h => (
                    <div key={h} className="text-xs text-yellow-300/80 font-mono">{h}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
