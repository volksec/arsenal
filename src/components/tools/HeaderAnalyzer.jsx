import { useMemo, useState } from 'react'
import { ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react'

const CHECKS = [
  {
    id: 'csp',
    name: 'Content-Security-Policy',
    desc: 'Define quais recursos o navegador pode carregar.',
    detect: (h) => h['content-security-policy'],
    analyze: (v) => {
      if (!v) return { level: 'bad',  msg: 'Ausente — XSS em geral é totalmente possível.' }
      if (/unsafe-inline/.test(v) || /unsafe-eval/.test(v)) return { level: 'warn', msg: 'Contém unsafe-inline/unsafe-eval.' }
      if (/\*/.test(v)) return { level: 'warn', msg: 'Wildcards (*) presentes — política fraca.' }
      return { level: 'ok', msg: 'Presente e restritivo.' }
    }
  },
  {
    id: 'hsts',
    name: 'Strict-Transport-Security',
    desc: 'Força conexões HTTPS.',
    detect: (h) => h['strict-transport-security'],
    analyze: (v) => {
      if (!v) return { level: 'bad', msg: 'Ausente — vulnerável a downgrade attacks.' }
      const m = /max-age=(\d+)/i.exec(v)
      const age = m ? parseInt(m[1], 10) : 0
      if (age < 15552000) return { level: 'warn', msg: `max-age=${age} (< 180 dias).` }
      if (!/includeSubDomains/i.test(v)) return { level: 'warn', msg: 'Falta includeSubDomains.' }
      return { level: 'ok', msg: 'Configuração robusta.' }
    }
  },
  {
    id: 'xfo',
    name: 'X-Frame-Options',
    desc: 'Mitiga clickjacking (suplantado por CSP frame-ancestors).',
    detect: (h) => h['x-frame-options'],
    analyze: (v) => v ? { level: 'ok', msg: `Definido como ${v}.` } : { level: 'warn', msg: 'Ausente — verifique se CSP frame-ancestors está presente.' }
  },
  {
    id: 'xcto',
    name: 'X-Content-Type-Options',
    desc: 'Impede MIME sniffing.',
    detect: (h) => h['x-content-type-options'],
    analyze: (v) => v && /nosniff/i.test(v) ? { level: 'ok', msg: 'nosniff.' } : { level: 'bad', msg: 'Ausente ou incorreto.' }
  },
  {
    id: 'refp',
    name: 'Referrer-Policy',
    desc: 'Controla o envio do header Referer.',
    detect: (h) => h['referrer-policy'],
    analyze: (v) => v ? { level: 'ok', msg: v } : { level: 'warn', msg: 'Ausente — referrer completo pode vazar.' }
  },
  {
    id: 'pp',
    name: 'Permissions-Policy',
    desc: 'Restringe APIs do navegador (camera, mic, geo).',
    detect: (h) => h['permissions-policy'],
    analyze: (v) => v ? { level: 'ok', msg: 'Presente.' } : { level: 'warn', msg: 'Ausente.' }
  },
  {
    id: 'coop',
    name: 'Cross-Origin-Opener-Policy',
    desc: 'Isolamento de janelas cross-origin.',
    detect: (h) => h['cross-origin-opener-policy'],
    analyze: (v) => v ? { level: 'ok', msg: v } : { level: 'warn', msg: 'Ausente.' }
  },
  {
    id: 'corp',
    name: 'Cross-Origin-Resource-Policy',
    desc: 'Quem pode carregar este recurso.',
    detect: (h) => h['cross-origin-resource-policy'],
    analyze: (v) => v ? { level: 'ok', msg: v } : { level: 'warn', msg: 'Ausente.' }
  },
  {
    id: 'server',
    name: 'Server / X-Powered-By',
    desc: 'Vazamento de informação de versão.',
    detect: (h) => h['server'] || h['x-powered-by'],
    analyze: (v) => v ? { level: 'warn', msg: `Expondo: ${v}` } : { level: 'ok', msg: 'Não exposto.' }
  }
]

function parseHeaders(raw) {
  const map = {}
  raw.split(/\r?\n/).forEach((line) => {
    const idx = line.indexOf(':')
    if (idx < 0) return
    const k = line.slice(0, idx).trim().toLowerCase()
    const v = line.slice(idx + 1).trim()
    if (k) map[k] = v
  })
  return map
}

const SAMPLE = `HTTP/1.1 200 OK
Server: nginx/1.18.0
Content-Type: text/html; charset=utf-8
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'`

export default function HeaderAnalyzer() {
  const [raw, setRaw] = useState(SAMPLE)
  const parsed = useMemo(() => parseHeaders(raw), [raw])

  const score = CHECKS.reduce((acc, c) => {
    const a = c.analyze(c.detect(parsed))
    if (a.level === 'ok') return acc + 2
    if (a.level === 'warn') return acc + 1
    return acc
  }, 0)
  const maxScore = CHECKS.length * 2
  const pct = Math.round((score / maxScore) * 100)
  const grade = pct >= 90 ? 'A' : pct >= 75 ? 'B' : pct >= 60 ? 'C' : pct >= 40 ? 'D' : 'F'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="card p-4 lg:col-span-2">
        <label className="label">Headers HTTP (cole a resposta completa)</label>
        <textarea
          className="input font-mono text-xs min-h-[200px]"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
      </div>

      <div className="card p-4 text-center">
        <div className="text-xs uppercase tracking-wider text-slate-500 mb-1">Score</div>
        <div className="text-6xl font-bold text-cyber-accent">{grade}</div>
        <div className="text-sm text-slate-400 mt-1">{score} / {maxScore} ({pct}%)</div>
      </div>

      <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        {CHECKS.map((c) => {
          const val = c.detect(parsed)
          const an = c.analyze(val)
          const Icon = an.level === 'ok' ? ShieldCheck : an.level === 'warn' ? ShieldAlert : ShieldX
          const color = an.level === 'ok' ? 'text-green-400' : an.level === 'warn' ? 'text-yellow-400' : 'text-red-400'
          return (
            <div key={c.id} className="card p-3">
              <div className="flex items-start gap-2">
                <Icon className={'mt-0.5 ' + color} size={16} />
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 text-sm">{c.name}</div>
                  <div className="text-[11px] text-slate-500">{c.desc}</div>
                  <div className={'text-xs mt-1 ' + color}>{an.msg}</div>
                  {val && <code className="block mt-1 text-[10px] text-slate-400 font-mono break-all bg-cyber-bg p-1.5 rounded border border-cyber-border">{val}</code>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
