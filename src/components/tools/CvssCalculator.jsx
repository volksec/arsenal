import { useMemo, useState } from 'react'
import CopyButton from '../CopyButton.jsx'

// CVSS v3.1 Base Score implementation.
// Reference: https://www.first.org/cvss/v3.1/specification-document
const METRICS = [
  { id: 'AV', name: 'Attack Vector',         options: [['N','Network'],['A','Adjacent'],['L','Local'],['P','Physical']] },
  { id: 'AC', name: 'Attack Complexity',     options: [['L','Low'],['H','High']] },
  { id: 'PR', name: 'Privileges Required',   options: [['N','None'],['L','Low'],['H','High']] },
  { id: 'UI', name: 'User Interaction',      options: [['N','None'],['R','Required']] },
  { id: 'S',  name: 'Scope',                 options: [['U','Unchanged'],['C','Changed']] },
  { id: 'C',  name: 'Confidentiality',       options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'I',  name: 'Integrity',             options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'A',  name: 'Availability',          options: [['H','High'],['L','Low'],['N','None']] }
]

const AV_W = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }
const AC_W = { L: 0.77, H: 0.44 }
const UI_W = { N: 0.85, R: 0.62 }
const CIA_W= { H: 0.56, L: 0.22, N: 0 }
const PR_W = {
  U: { N: 0.85, L: 0.62, H: 0.27 },
  C: { N: 0.85, L: 0.68, H: 0.5 }
}

function roundUp1(n) {
  const x = Math.round(n * 100000)
  if (x % 10000 === 0) return x / 100000
  return (Math.floor(x / 10000) + 1) / 10
}

function score(vec) {
  const iss = 1 - ((1 - CIA_W[vec.C]) * (1 - CIA_W[vec.I]) * (1 - CIA_W[vec.A]))
  const impact = vec.S === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15)
  const exploit = 8.22 * AV_W[vec.AV] * AC_W[vec.AC] * PR_W[vec.S][vec.PR] * UI_W[vec.UI]
  if (impact <= 0) return { base: 0, impact: 0, exploit: roundUp1(exploit) }
  const raw = vec.S === 'U'
    ? Math.min(impact + exploit, 10)
    : Math.min(1.08 * (impact + exploit), 10)
  return { base: roundUp1(raw), impact: roundUp1(impact), exploit: roundUp1(exploit) }
}

function severity(b) {
  if (b === 0) return { label: 'None', cls: 'severity-info' }
  if (b < 4)   return { label: 'Low', cls: 'severity-low' }
  if (b < 7)   return { label: 'Medium', cls: 'severity-medium' }
  if (b < 9)   return { label: 'High', cls: 'severity-high' }
  return { label: 'Critical', cls: 'severity-critical' }
}

export default function CvssCalculator() {
  const [vec, setVec] = useState({ AV:'N', AC:'L', PR:'N', UI:'N', S:'U', C:'H', I:'H', A:'H' })

  const result = useMemo(() => score(vec), [vec])
  const sev = severity(result.base)
  const vector = `CVSS:3.1/${METRICS.map((m) => `${m.id}:${vec[m.id]}`).join('/')}`

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="card p-5 lg:col-span-2">
        <h3 className="font-semibold text-slate-100 mb-4">Base Score Metrics</h3>
        <div className="space-y-3">
          {METRICS.map((m) => (
            <div key={m.id}>
              <div className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">{m.name} <span className="text-slate-600">({m.id})</span></div>
              <div className="flex flex-wrap gap-1">
                {m.options.map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setVec({ ...vec, [m.id]: v })}
                    className={
                      'px-3 py-1.5 text-xs rounded border transition-colors ' +
                      (vec[m.id] === v
                        ? 'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/40'
                        : 'bg-cyber-panel text-slate-300 border-cyber-border hover:border-slate-500')
                    }
                  >
                    {l} <span className="text-slate-500">({v})</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold text-slate-100 mb-3">Resultado</h3>
        <div className="text-center py-4 bg-cyber-panel rounded-lg border border-cyber-border">
          <div className="text-5xl font-bold text-cyber-accent tabular-nums">{result.base.toFixed(1)}</div>
          <span className={'badge mt-3 inline-flex ' + sev.cls}>{sev.label}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-4 text-sm">
          <div className="bg-cyber-panel rounded p-3 border border-cyber-border">
            <div className="text-[10px] uppercase text-slate-500">Impact</div>
            <div className="font-mono text-lg text-slate-100">{result.impact.toFixed(1)}</div>
          </div>
          <div className="bg-cyber-panel rounded p-3 border border-cyber-border">
            <div className="text-[10px] uppercase text-slate-500">Exploitability</div>
            <div className="font-mono text-lg text-slate-100">{result.exploit.toFixed(1)}</div>
          </div>
        </div>
        <div className="mt-4">
          <label className="label">Vector String</label>
          <div className="flex gap-2">
            <code className="code-block flex-1 text-xs break-all">{vector}</code>
            <CopyButton value={vector} />
          </div>
        </div>
      </div>
    </div>
  )
}
