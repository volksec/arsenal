import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import CopyButton from '../CopyButton.jsx'

function uuidv4() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const a = new Uint8Array(16)
  crypto.getRandomValues(a)
  a[6] = (a[6] & 0x0f) | 0x40
  a[8] = (a[8] & 0x3f) | 0x80
  const h = [...a].map((b) => b.toString(16).padStart(2, '0'))
  return `${h.slice(0,4).join('')}-${h.slice(4,6).join('')}-${h.slice(6,8).join('')}-${h.slice(8,10).join('')}-${h.slice(10,16).join('')}`
}

function randomBytes(n, format = 'hex') {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  if (format === 'hex')    return [...a].map((b) => b.toString(16).padStart(2, '0')).join('')
  if (format === 'b64')    return btoa(String.fromCharCode(...a))
  if (format === 'b64url') return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return [...a].join(',')
}

function randomPassword(length, opts) {
  let pool = ''
  if (opts.lower) pool += 'abcdefghijklmnopqrstuvwxyz'
  if (opts.upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  if (opts.digits) pool += '0123456789'
  if (opts.symbols) pool += '!@#$%^&*()-_=+[]{};:,.<>?/'
  if (!pool) return ''
  const out = new Array(length)
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)
  for (let i = 0; i < length; i++) out[i] = pool[bytes[i] % pool.length]
  return out.join('')
}

export default function UuidGenerator() {
  const [count, setCount] = useState(5)
  const [tick, setTick] = useState(0)
  const [pwLen, setPwLen] = useState(20)
  const [pwOpts, setPwOpts] = useState({ lower: true, upper: true, digits: true, symbols: true })

  const uuids = Array.from({ length: count }, () => uuidv4())
  const password = randomPassword(pwLen, pwOpts)
  const tokenHex = randomBytes(32, 'hex')
  const tokenB64 = randomBytes(32, 'b64url')

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" key={tick}>
      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-slate-100">UUID v4</h3>
          <div className="flex items-center gap-2">
            <input type="number" min="1" max="50" className="input w-20" value={count} onChange={(e) => setCount(parseInt(e.target.value || '1', 10))} />
            <button onClick={() => setTick(tick + 1)} className="btn-secondary text-xs"><RefreshCw size={13}/> Gerar</button>
          </div>
        </div>
        <ul className="space-y-1.5">
          {uuids.map((u, i) => (
            <li key={i} className="flex items-center gap-2 bg-cyber-panel border border-cyber-border rounded p-2">
              <code className="font-mono text-xs text-slate-200 flex-1 break-all">{u}</code>
              <CopyButton value={u} label="" />
            </li>
          ))}
        </ul>
      </div>

      <div className="card p-4">
        <h3 className="font-semibold text-slate-100 mb-3">Tokens aleatórios (32 bytes)</h3>
        <div className="space-y-2">
          <div>
            <div className="text-[10px] uppercase text-slate-500 mb-1">Hex</div>
            <div className="flex items-center gap-2 bg-cyber-panel border border-cyber-border rounded p-2">
              <code className="font-mono text-xs text-slate-200 flex-1 break-all">{tokenHex}</code>
              <CopyButton value={tokenHex} label="" />
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-500 mb-1">Base64 URL-safe</div>
            <div className="flex items-center gap-2 bg-cyber-panel border border-cyber-border rounded p-2">
              <code className="font-mono text-xs text-slate-200 flex-1 break-all">{tokenB64}</code>
              <CopyButton value={tokenB64} label="" />
            </div>
          </div>
        </div>

        <h3 className="font-semibold text-slate-100 mt-5 mb-3">Senha aleatória</h3>
        <div className="flex flex-wrap items-center gap-3 mb-3 text-xs text-slate-300">
          <label className="flex items-center gap-1">Tam:<input type="number" className="input w-16" value={pwLen} min="6" max="64" onChange={(e) => setPwLen(parseInt(e.target.value || '12', 10))} /></label>
          {Object.keys(pwOpts).map((k) => (
            <label key={k} className="flex items-center gap-1">
              <input type="checkbox" checked={pwOpts[k]} onChange={(e) => setPwOpts({ ...pwOpts, [k]: e.target.checked })} className="accent-cyber-accent" />
              {k}
            </label>
          ))}
        </div>
        <div className="flex items-center gap-2 bg-cyber-panel border border-cyber-border rounded p-2">
          <code className="font-mono text-sm text-slate-100 flex-1 break-all">{password}</code>
          <CopyButton value={password} label="" />
        </div>
      </div>
    </div>
  )
}
