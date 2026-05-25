import { useState } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import CopyButton from '../CopyButton.jsx'

const TRANSFORMS = [
  {
    id: 'b64',
    label: 'Base64',
    encode: (s) => btoa(unescape(encodeURIComponent(s))),
    decode: (s) => decodeURIComponent(escape(atob(s.trim())))
  },
  {
    id: 'url',
    label: 'URL',
    encode: (s) => encodeURIComponent(s),
    decode: (s) => decodeURIComponent(s)
  },
  {
    id: 'urlfull',
    label: 'URL (todos chars)',
    encode: (s) => s.split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(''),
    decode: (s) => decodeURIComponent(s)
  },
  {
    id: 'hex',
    label: 'Hex',
    encode: (s) => Array.from(new TextEncoder().encode(s)).map((b) => b.toString(16).padStart(2, '0')).join(''),
    decode: (s) => {
      const clean = s.replace(/[^0-9a-f]/gi, '')
      const bytes = new Uint8Array(clean.length / 2)
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.substr(i * 2, 2), 16)
      return new TextDecoder().decode(bytes)
    }
  },
  {
    id: 'html',
    label: 'HTML Entities',
    encode: (s) => s.replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])),
    decode: (s) => {
      const ta = document.createElement('textarea')
      ta.innerHTML = s
      return ta.value
    }
  },
  {
    id: 'unicode',
    label: 'Unicode \\uXXXX',
    encode: (s) => s.split('').map((c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')).join(''),
    decode: (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  },
  {
    id: 'rot13',
    label: 'ROT13',
    encode: (s) => s.replace(/[a-zA-Z]/g, (c) => {
      const base = c <= 'Z' ? 65 : 97
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base)
    }),
    decode: (s) => s.replace(/[a-zA-Z]/g, (c) => {
      const base = c <= 'Z' ? 65 : 97
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base)
    })
  },
  {
    id: 'binary',
    label: 'Binary',
    encode: (s) => Array.from(new TextEncoder().encode(s)).map((b) => b.toString(2).padStart(8, '0')).join(' '),
    decode: (s) => {
      const bits = s.replace(/[^01]/g, '')
      const bytes = new Uint8Array(bits.length / 8)
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.substr(i * 8, 8), 2)
      return new TextDecoder().decode(bytes)
    }
  },
  {
    id: 'reverse',
    label: 'Reverse',
    encode: (s) => s.split('').reverse().join(''),
    decode: (s) => s.split('').reverse().join('')
  }
]

export default function EncoderTool() {
  const [input, setInput] = useState('admin\' OR 1=1 -- -')
  const [mode, setMode] = useState('encode')

  const results = TRANSFORMS.map((t) => {
    try {
      return { id: t.id, label: t.label, output: mode === 'encode' ? t.encode(input) : t.decode(input) }
    } catch (err) {
      return { id: t.id, label: t.label, output: `[erro: ${err.message}]` }
    }
  })

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3">
          <button
            onClick={() => setMode('encode')}
            className={'btn ' + (mode === 'encode' ? 'btn-primary' : 'btn-secondary')}
          >Encode</button>
          <ArrowRightLeft size={14} className="text-slate-500" />
          <button
            onClick={() => setMode('decode')}
            className={'btn ' + (mode === 'decode' ? 'btn-primary' : 'btn-secondary')}
          >Decode</button>
        </div>
        <label className="label">Input</label>
        <textarea
          className="input font-mono text-sm min-h-[100px]"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Cole o texto aqui..."
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {results.map((r) => (
          <div key={r.id} className="card p-3">
            <div className="flex items-center justify-between mb-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{r.label}</div>
              <CopyButton value={r.output} />
            </div>
            <pre className="code-block whitespace-pre-wrap break-all text-xs">{r.output}</pre>
          </div>
        ))}
      </div>
    </div>
  )
}
