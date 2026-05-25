import { useMemo, useState } from 'react'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import CopyButton from '../CopyButton.jsx'

function base64UrlDecode(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  try {
    return decodeURIComponent(escape(atob(s)))
  } catch {
    return atob(s)
  }
}

function tryParse(str) {
  try { return JSON.stringify(JSON.parse(str), null, 2) }
  catch { return str }
}

const SAMPLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

export default function JwtDecoder() {
  const [token, setToken] = useState(SAMPLE)

  const parsed = useMemo(() => {
    const parts = token.trim().split('.')
    if (parts.length < 2) return { error: 'JWT inválido: deve ter formato header.payload.signature' }
    try {
      const header  = tryParse(base64UrlDecode(parts[0]))
      const payload = tryParse(base64UrlDecode(parts[1]))
      const signature = parts[2] || ''
      let headerObj = {}
      let payloadObj = {}
      try { headerObj  = JSON.parse(header) } catch {}
      try { payloadObj = JSON.parse(payload) } catch {}

      const warnings = []
      if ((headerObj.alg || '').toLowerCase() === 'none') warnings.push('Algoritmo "none" — autenticação desabilitada.')
      if ((headerObj.alg || '').startsWith('HS')) warnings.push('HMAC — vulnerável a alg confusion se a chave for previsível.')
      if (payloadObj.exp && payloadObj.exp * 1000 < Date.now()) warnings.push('Token expirado (exp no passado).')
      if (!payloadObj.exp) warnings.push('Sem claim "exp" — token sem expiração.')
      if (!payloadObj.aud) warnings.push('Sem claim "aud" — pode ser reutilizado em outros serviços.')
      if (headerObj.jku) warnings.push('Header "jku" presente — possível JKU injection.')
      if (headerObj.kid) warnings.push('Header "kid" presente — testar path traversal / SQLi.')
      if (headerObj.x5u) warnings.push('Header "x5u" presente — testar URL injection.')

      return { header, payload, signature, headerObj, payloadObj, warnings }
    } catch (err) {
      return { error: 'Falha ao decodificar: ' + err.message }
    }
  }, [token])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="card p-4 lg:col-span-3">
        <label className="label">JWT</label>
        <textarea
          className="input font-mono text-xs min-h-[110px]"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="eyJhbGciOi..."
        />
      </div>

      {parsed.error ? (
        <div className="card p-4 lg:col-span-3 text-red-300 text-sm flex items-center gap-2">
          <AlertTriangle size={16} /> {parsed.error}
        </div>
      ) : (
        <>
          <Section title="Header" value={parsed.header} accent="text-red-400" />
          <Section title="Payload" value={parsed.payload} accent="text-purple-400" />
          <Section title="Signature" value={parsed.signature} accent="text-cyan-400" mono />

          {parsed.warnings.length > 0 && (
            <div className="card p-4 lg:col-span-3 border-yellow-700/40 bg-yellow-900/10">
              <div className="flex items-center gap-2 text-yellow-300 font-semibold mb-2">
                <ShieldAlert size={16} /> Possíveis problemas
              </div>
              <ul className="list-disc list-inside text-sm text-yellow-200 space-y-1">
                {parsed.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Section({ title, value, accent, mono = false }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <div className={'font-semibold ' + accent}>{title}</div>
        <CopyButton value={value} />
      </div>
      <pre className={'code-block whitespace-pre-wrap break-all text-xs ' + (mono ? 'font-mono' : '')}>
        {value || '—'}
      </pre>
    </div>
  )
}
