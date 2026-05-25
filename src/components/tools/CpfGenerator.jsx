import { useState, useCallback } from 'react'
import { CreditCard, RefreshCw, Download, CheckCircle, XCircle } from 'lucide-react'
import CopyButton from '../CopyButton.jsx'
import { downloadFile, copyToClipboard } from '../../lib/utils.js'

// ── CPF ──────────────────────────────────────────────────────────────────────

function genCPF(fmt) {
  let d
  do { d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)) }
  while (new Set(d).size === 1)

  const sum1 = d.reduce((a, v, i) => a + v * (10 - i), 0)
  const c1 = sum1 % 11 < 2 ? 0 : 11 - (sum1 % 11)
  const sum2 = [...d, c1].reduce((a, v, i) => a + v * (11 - i), 0)
  const c2 = sum2 % 11 < 2 ? 0 : 11 - (sum2 % 11)

  const raw = [...d, c1, c2].join('')
  return fmt
    ? `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6, 9)}-${raw.slice(9)}`
    : raw
}

function validateCPF(input) {
  const raw = input.replace(/\D/g, '')
  if (raw.length !== 11 || /^(\d)\1{10}$/.test(raw)) return false
  const sum1 = raw.slice(0, 9).split('').reduce((a, v, i) => a + +v * (10 - i), 0)
  const c1 = sum1 % 11 < 2 ? 0 : 11 - (sum1 % 11)
  if (+raw[9] !== c1) return false
  const sum2 = raw.slice(0, 10).split('').reduce((a, v, i) => a + +v * (11 - i), 0)
  const c2 = sum2 % 11 < 2 ? 0 : 11 - (sum2 % 11)
  return +raw[10] === c2
}

// ── CNPJ ─────────────────────────────────────────────────────────────────────

function genCNPJ(fmt) {
  const base = [...Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)), 0, 0, 0, 1]

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const sum1 = base.reduce((a, v, i) => a + v * w1[i], 0)
  const c1 = sum1 % 11 < 2 ? 0 : 11 - (sum1 % 11)

  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const sum2 = [...base, c1].reduce((a, v, i) => a + v * w2[i], 0)
  const c2 = sum2 % 11 < 2 ? 0 : 11 - (sum2 % 11)

  const raw = [...base, c1, c2].join('')
  return fmt
    ? `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}/${raw.slice(8, 12)}-${raw.slice(12)}`
    : raw
}

function validateCNPJ(input) {
  const raw = input.replace(/\D/g, '')
  if (raw.length !== 14 || /^(\d)\1{13}$/.test(raw)) return false
  const digits = raw.split('').map(Number)

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const sum1 = digits.slice(0, 12).reduce((a, v, i) => a + v * w1[i], 0)
  const c1 = sum1 % 11 < 2 ? 0 : 11 - (sum1 % 11)
  if (digits[12] !== c1) return false

  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const sum2 = digits.slice(0, 13).reduce((a, v, i) => a + v * w2[i], 0)
  const c2 = sum2 % 11 < 2 ? 0 : 11 - (sum2 % 11)
  return digits[13] === c2
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function CpfGenerator() {
  const [type, setType] = useState('cpf')
  const [qty, setQty] = useState(10)
  const [formatted, setFormatted] = useState(true)
  const [list, setList] = useState([])
  const [copied, setCopied] = useState(false)

  const [validateInput, setValidateInput] = useState('')
  const [validateResult, setValidateResult] = useState(null)

  const generate = useCallback(() => {
    const n = Math.min(Math.max(1, Number(qty)), 500)
    const gen = type === 'cpf' ? genCPF : genCNPJ
    const seen = new Set()
    const out = []
    while (out.length < n) {
      const v = gen(formatted)
      if (!seen.has(v)) { seen.add(v); out.push(v) }
    }
    setList(out)
  }, [type, qty, formatted])

  async function copyAll() {
    await copyToClipboard(list.join('\n'))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function download() {
    downloadFile(
      `${type}s-gerados-${Date.now()}.txt`,
      list.join('\n'),
      'text/plain'
    )
  }

  function runValidate() {
    const v = validateInput.trim()
    if (!v) return
    const label = type === 'cpf' ? 'CPF' : 'CNPJ'
    const ok = type === 'cpf' ? validateCPF(v) : validateCNPJ(v)
    setValidateResult({ ok, label })
  }

  return (
    <div className="space-y-4">
      {/* Type selector */}
      <div className="card p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex rounded-md overflow-hidden border border-cyber-border">
            {['cpf', 'cnpj'].map(t => (
              <button
                key={t}
                onClick={() => { setType(t); setList([]) }}
                className={`px-4 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors ${
                  type === t
                    ? 'bg-cyber-accent text-cyber-bg'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Quantidade</label>
            <input
              type="number"
              min={1} max={500}
              className="input w-20 text-xs text-center"
              value={qty}
              onChange={e => setQty(e.target.value)}
            />
            <span className="text-[10px] text-slate-500">máx 500</span>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="accent-cyber-accent"
              checked={formatted}
              onChange={e => setFormatted(e.target.checked)}
            />
            <span className="text-xs text-slate-300">Formatado</span>
          </label>

          <button onClick={generate} className="btn-primary text-xs ml-auto">
            <RefreshCw size={13} /> Gerar
          </button>
        </div>
      </div>

      {/* Results */}
      {list.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold text-slate-100">
              {list.length} {type.toUpperCase()}s gerados
            </div>
            <div className="flex items-center gap-2">
              <button onClick={copyAll} className="btn-ghost text-xs px-2 py-1">
                {copied ? '✓ Copiado' : 'Copiar todos'}
              </button>
              <button onClick={download} className="btn-ghost text-xs px-2 py-1">
                <Download size={13} /> .txt
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-[400px] overflow-y-auto pr-1">
            {list.map((v, i) => (
              <div
                key={i}
                className="flex items-center justify-between group bg-cyber-bg/60 border border-cyber-border/40 rounded px-3 py-1.5 hover:border-cyber-accent/30 transition-colors"
              >
                <span className="font-mono text-xs text-slate-200">{v}</span>
                <CopyButton value={v} className="opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Validator */}
      <div className="card p-4">
        <div className="text-sm font-semibold text-slate-100 mb-3">
          Validar {type.toUpperCase()}
        </div>
        <div className="flex gap-2">
          <input
            className="input font-mono text-sm flex-1"
            placeholder={type === 'cpf' ? '000.000.000-00 ou 00000000000' : '00.000.000/0000-00'}
            value={validateInput}
            onChange={e => { setValidateInput(e.target.value); setValidateResult(null) }}
            onKeyDown={e => e.key === 'Enter' && runValidate()}
          />
          <button onClick={runValidate} className="btn-secondary text-xs shrink-0">Validar</button>
        </div>

        {validateResult && (
          <div className={`flex items-center gap-2 mt-3 text-sm font-medium ${
            validateResult.ok ? 'text-green-400' : 'text-red-400'
          }`}>
            {validateResult.ok
              ? <><CheckCircle size={16} /> {validateResult.label} <strong>válido</strong></>
              : <><XCircle size={16} /> {validateResult.label} <strong>inválido</strong></>
            }
          </div>
        )}
      </div>
    </div>
  )
}
