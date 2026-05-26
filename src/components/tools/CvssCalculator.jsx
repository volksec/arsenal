import { useMemo, useState } from 'react'
import CopyButton from '../CopyButton.jsx'

// ─── CVSS 3.x (3.0 and 3.1 share the same formula) ────────────────────────
// Reference: https://www.first.org/cvss/v3.1/specification-document
// CVSS 3.0 and 3.1 use identical base score weights; only the vector prefix differs.

const METRICS_3 = [
  { id: 'AV', name: 'Attack Vector',       options: [['N','Network'],['A','Adjacent'],['L','Local'],['P','Physical']] },
  { id: 'AC', name: 'Attack Complexity',   options: [['L','Low'],['H','High']] },
  { id: 'PR', name: 'Privileges Required', options: [['N','None'],['L','Low'],['H','High']] },
  { id: 'UI', name: 'User Interaction',    options: [['N','None'],['R','Required']] },
  { id: 'S',  name: 'Scope',               options: [['U','Unchanged'],['C','Changed']] },
  { id: 'C',  name: 'Confidentiality',     options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'I',  name: 'Integrity',           options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'A',  name: 'Availability',        options: [['H','High'],['L','Low'],['N','None']] },
]
const AV3  = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }
const AC3  = { L: 0.77, H: 0.44 }
const UI3  = { N: 0.85, R: 0.62 }
const CIA3 = { H: 0.56, L: 0.22, N: 0 }
const PR3  = { U: { N: 0.85, L: 0.62, H: 0.27 }, C: { N: 0.85, L: 0.68, H: 0.5 } }

function roundUp1(n) {
  const x = Math.round(n * 100000)
  return x % 10000 === 0 ? x / 100000 : (Math.floor(x / 10000) + 1) / 10
}

function score3(v) {
  const iss = 1 - (1 - CIA3[v.C]) * (1 - CIA3[v.I]) * (1 - CIA3[v.A])
  const impact = v.S === 'U'
    ? 6.42 * iss
    : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15)
  const exploit = 8.22 * AV3[v.AV] * AC3[v.AC] * PR3[v.S][v.PR] * UI3[v.UI]
  if (impact <= 0) return { base: 0, impact: 0, exploit: roundUp1(exploit) }
  const raw = v.S === 'U' ? Math.min(impact + exploit, 10) : Math.min(1.08 * (impact + exploit), 10)
  return { base: roundUp1(raw), impact: roundUp1(impact), exploit: roundUp1(exploit) }
}

// ─── CVSS 4.0 ───────────────────────────────────────────────────────────────
// Reference: https://www.first.org/cvss/v4.0/specification-document
// Base score uses MacroVector lookup (EQ1–EQ4; EQ5=0 for base, EQ6 derived from EQ3).
// This implementation uses the simplified lookup without mean-distance interpolation.

const METRICS_4 = [
  { id: 'AV', name: 'Attack Vector',           group: 'Exploitability', options: [['N','Network'],['A','Adjacent'],['L','Local'],['P','Physical']] },
  { id: 'AC', name: 'Attack Complexity',       group: 'Exploitability', options: [['L','Low'],['H','High']] },
  { id: 'AT', name: 'Attack Requirements',     group: 'Exploitability', options: [['N','None'],['P','Present']] },
  { id: 'PR', name: 'Privileges Required',     group: 'Exploitability', options: [['N','None'],['L','Low'],['H','High']] },
  { id: 'UI', name: 'User Interaction',        group: 'Exploitability', options: [['N','None'],['P','Passive'],['A','Active']] },
  { id: 'VC', name: 'Confidentiality (Vuln.)',  group: 'Vulnerable System', options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'VI', name: 'Integrity (Vuln.)',        group: 'Vulnerable System', options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'VA', name: 'Availability (Vuln.)',     group: 'Vulnerable System', options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'SC', name: 'Confidentiality (Subs.)', group: 'Subsequent System', options: [['H','High'],['L','Low'],['N','None']] },
  { id: 'SI', name: 'Integrity (Subs.)',        group: 'Subsequent System', options: [['S','Safety'],['H','High'],['L','Low'],['N','None']] },
  { id: 'SA', name: 'Availability (Subs.)',     group: 'Subsequent System', options: [['S','Safety'],['H','High'],['L','Low'],['N','None']] },
]

// MacroVector lookup — key = "EQ1 EQ2 EQ3 EQ4" (EQ5=0 for base score)
// EQ6 is determined by EQ3 and is not part of the key here.
// Values from FIRST CVSS 4.0 specification Table 9.
const MV40 = {
  '0000': 10.0, '0001':  9.9, '0002':  9.8,
  '0010': 10.0, '0011':  9.3, '0012':  9.1,
  '0020':  8.6, '0021':  7.5, '0022':  5.2,
  '0100':  9.3, '0101':  9.0, '0102':  8.5,
  '0110':  9.2, '0111':  7.2, '0112':  6.8,
  '0120':  6.9, '0121':  5.5, '0122':  2.7,
  '1000':  7.5, '1001':  7.2, '1002':  6.8,
  '1010':  7.5, '1011':  6.0, '1012':  5.8,
  '1020':  5.9, '1021':  5.0, '1022':  4.0,
  '1100':  7.2, '1101':  6.5, '1102':  6.1,
  '1110':  6.9, '1111':  5.7, '1112':  5.0,
  '1120':  5.4, '1121':  4.2, '1122':  2.5,
  '2000':  5.0, '2001':  4.9, '2002':  4.7,
  '2010':  5.0, '2011':  4.3, '2012':  4.2,
  '2020':  4.2, '2021':  3.5, '2022':  2.2,
  '2100':  4.9, '2101':  4.7, '2102':  4.5,
  '2110':  4.4, '2111':  4.0, '2112':  3.8,
  '2120':  3.7, '2121':  3.1, '2122':  2.1,
}

function eq1v4(av, pr, ui) {
  if (av === 'N' && pr === 'N' && ui === 'N') return 0
  if (av === 'P') return 2
  if (av === 'N' || pr === 'N' || ui === 'N') return 1
  return 2
}
function eq2v4(ac, at) { return ac === 'L' && at === 'N' ? 0 : 1 }
function eq3v4(vc, vi, va) {
  if (vc === 'H' && vi === 'H') return 0
  if (vc === 'H' || vi === 'H' || va === 'H') return 1
  return 2
}
function eq4v4(sc, si, sa) {
  if (si === 'S' || sa === 'S') return 0
  if (sc === 'H' || si === 'H' || sa === 'H') return 1
  return 2
}
function score4(v) {
  const e1 = eq1v4(v.AV, v.PR, v.UI)
  const e2 = eq2v4(v.AC, v.AT)
  const e3 = eq3v4(v.VC, v.VI, v.VA)
  const e4 = eq4v4(v.SC, v.SI, v.SA)
  return MV40[`${e1}${e2}${e3}${e4}`] ?? 0
}

// ─── Shared severity labels ─────────────────────────────────────────────────
function severity(b) {
  if (b === 0) return { label: 'None',     cls: 'severity-info' }
  if (b < 4)   return { label: 'Low',      cls: 'severity-low' }
  if (b < 7)   return { label: 'Medium',   cls: 'severity-medium' }
  if (b < 9)   return { label: 'High',     cls: 'severity-high' }
  return           { label: 'Critical',  cls: 'severity-critical' }
}

// ─── CVSS 3.x sub-component ─────────────────────────────────────────────────
function Calc3({ version }) {
  const [vec, setVec] = useState({ AV:'N', AC:'L', PR:'N', UI:'N', S:'U', C:'H', I:'H', A:'H' })
  const result = useMemo(() => score3(vec), [vec])
  const sev = severity(result.base)
  const vector = `CVSS:${version}/${METRICS_3.map(m => `${m.id}:${vec[m.id]}`).join('/')}`

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="card p-5 lg:col-span-2">
        <h3 className="font-semibold text-slate-100 mb-4">Base Score Metrics</h3>
        <div className="space-y-3">
          {METRICS_3.map(m => (
            <div key={m.id}>
              <div className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                {m.name} <span className="text-slate-600">({m.id})</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {m.options.map(([v, l]) => (
                  <button key={v} onClick={() => setVec({ ...vec, [m.id]: v })}
                    className={'px-3 py-1.5 text-xs rounded border transition-colors ' + (
                      vec[m.id] === v
                        ? 'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/40'
                        : 'bg-cyber-panel text-slate-300 border-cyber-border hover:border-slate-500'
                    )}>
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
        <div className="grid grid-cols-2 gap-2 mt-4">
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

// ─── CVSS 4.0 sub-component ─────────────────────────────────────────────────
const GROUPS_4 = ['Exploitability', 'Vulnerable System', 'Subsequent System']

function Calc4() {
  const [vec, setVec] = useState({
    AV:'N', AC:'L', AT:'N', PR:'N', UI:'N',
    VC:'H', VI:'H', VA:'H',
    SC:'H', SI:'S', SA:'S',
  })
  const base = useMemo(() => score4(vec), [vec])
  const sev = severity(base)
  const vector = `CVSS:4.0/AV:${vec.AV}/AC:${vec.AC}/AT:${vec.AT}/PR:${vec.PR}/UI:${vec.UI}/VC:${vec.VC}/VI:${vec.VI}/VA:${vec.VA}/SC:${vec.SC}/SI:${vec.SI}/SA:${vec.SA}`

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="card p-5 lg:col-span-2">
        <h3 className="font-semibold text-slate-100 mb-1">Base Score Metrics</h3>
        <p className="text-[11px] text-slate-500 mb-4">CVSS 4.0 — FIRST specification (MacroVector lookup, simplified)</p>
        <div className="space-y-5">
          {GROUPS_4.map(group => (
            <div key={group}>
              <div className="text-[10px] uppercase tracking-widest text-cyber-accent/70 font-semibold mb-2 border-b border-cyber-border/40 pb-1">{group}</div>
              <div className="space-y-3">
                {METRICS_4.filter(m => m.group === group).map(m => (
                  <div key={m.id}>
                    <div className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                      {m.name} <span className="text-slate-600">({m.id})</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {m.options.map(([v, l]) => (
                        <button key={v} onClick={() => setVec({ ...vec, [m.id]: v })}
                          className={'px-3 py-1.5 text-xs rounded border transition-colors ' + (
                            vec[m.id] === v
                              ? 'bg-cyber-accent/20 text-cyber-accent border-cyber-accent/40'
                              : 'bg-cyber-panel text-slate-300 border-cyber-border hover:border-slate-500'
                          )}>
                          {l} <span className="text-slate-500">({v})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold text-slate-100 mb-3">Resultado</h3>
        <div className="text-center py-4 bg-cyber-panel rounded-lg border border-cyber-border">
          <div className="text-5xl font-bold text-cyber-accent tabular-nums">{base.toFixed(1)}</div>
          <span className={'badge mt-3 inline-flex ' + sev.cls}>{sev.label}</span>
        </div>
        <div className="mt-4 space-y-2 text-xs text-slate-500">
          <div className="flex justify-between">
            <span>EQ1 (AV·PR·UI)</span>
            <span className="font-mono text-slate-300">{eq1v4(vec.AV, vec.PR, vec.UI)}</span>
          </div>
          <div className="flex justify-between">
            <span>EQ2 (AC·AT)</span>
            <span className="font-mono text-slate-300">{eq2v4(vec.AC, vec.AT)}</span>
          </div>
          <div className="flex justify-between">
            <span>EQ3 (VC·VI·VA)</span>
            <span className="font-mono text-slate-300">{eq3v4(vec.VC, vec.VI, vec.VA)}</span>
          </div>
          <div className="flex justify-between">
            <span>EQ4 (SC·SI·SA)</span>
            <span className="font-mono text-slate-300">{eq4v4(vec.SC, vec.SI, vec.SA)}</span>
          </div>
        </div>
        <div className="mt-4">
          <label className="label">Vector String</label>
          <div className="flex gap-2">
            <code className="code-block flex-1 text-[10px] break-all">{vector}</code>
            <CopyButton value={vector} />
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main export — unified version switcher ──────────────────────────────────
const VERSIONS = [
  { id: '3.0', label: 'CVSS 3.0' },
  { id: '3.1', label: 'CVSS 3.1' },
  { id: '4.0', label: 'CVSS 4.0' },
]

export default function CvssCalculator() {
  const [version, setVersion] = useState('3.1')

  return (
    <div>
      <div className="flex items-center gap-2 mb-5">
        <span className="text-xs text-slate-400 font-medium">Versão:</span>
        <div className="flex rounded-md overflow-hidden border border-cyber-border">
          {VERSIONS.map(v => (
            <button
              key={v.id}
              onClick={() => setVersion(v.id)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                version === v.id
                  ? 'bg-cyber-accent text-cyber-bg'
                  : 'text-slate-300 hover:bg-cyber-panel'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        {version === '4.0' && (
          <span className="text-[10px] text-amber-400/70 ml-1">
            MacroVector lookup · base score simplificado (sem interpolação)
          </span>
        )}
      </div>
      {version === '4.0' ? <Calc4 /> : <Calc3 version={version} />}
    </div>
  )
}
