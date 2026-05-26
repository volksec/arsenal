import { useState, useCallback } from 'react'
import { ShieldCheck, ShieldX, Plus, Trash2, CheckCircle, XCircle, AlertTriangle, Info } from 'lucide-react'

const SCOPE_KEY = 'pa::scope::rules'

function loadRules() {
  try {
    return JSON.parse(localStorage.getItem(SCOPE_KEY) || '[]')
  } catch {
    return []
  }
}

function saveRules(rules) {
  localStorage.setItem(SCOPE_KEY, JSON.stringify(rules))
}

// Exported for use in other components
export function checkScope(target) {
  const rules = loadRules()
  if (!rules.length) return { inScope: true, reason: 'No scope defined' }

  const t = target.toLowerCase().trim()
  let matched = null
  let excluded = false

  for (const rule of rules) {
    const r = rule.value.toLowerCase().trim()
    const isExclusion = rule.type === 'exclude'
    const pattern = r.startsWith('!') ? r.slice(1) : r

    const matches = _matchRule(t, pattern)
    if (matches) {
      matched = rule
      if (isExclusion) excluded = true
      else excluded = false
    }
  }

  if (!matched) return { inScope: false, reason: 'Not in any in-scope rule' }
  if (excluded) return { inScope: false, reason: `Excluded by rule: ${matched.value}` }
  return { inScope: true, reason: `Matches: ${matched.value}` }
}

function _matchRule(target, pattern) {
  // Wildcard: *.example.com
  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(1) // .example.com
    return target.endsWith(suffix) || target === pattern.slice(2)
  }
  // CIDR check (basic IPv4 only)
  if (pattern.includes('/')) {
    return _cidrMatch(target, pattern)
  }
  // Exact match
  return target === pattern
}

function _cidrMatch(ip, cidr) {
  try {
    const [range, bits] = cidr.split('/')
    const mask = ~((1 << (32 - parseInt(bits, 10))) - 1) >>> 0
    const rangeInt = _ipToInt(range)
    const ipInt = _ipToInt(ip)
    if (rangeInt === null || ipInt === null) return false
    return (rangeInt & mask) === (ipInt & mask)
  } catch {
    return false
  }
}

function _ipToInt(ip) {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const nums = parts.map(Number)
  if (nums.some(n => isNaN(n) || n < 0 || n > 255)) return null
  return ((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0
}

function RuleRow({ rule, onDelete }) {
  const isExclude = rule.type === 'exclude'
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded text-xs border ${
      isExclude
        ? 'border-red-500/30 bg-red-500/5 text-red-300'
        : 'border-green-500/30 bg-green-500/5 text-green-300'
    }`}>
      {isExclude
        ? <ShieldX className="w-3 h-3 shrink-0" />
        : <ShieldCheck className="w-3 h-3 shrink-0" />
      }
      <span className="font-mono flex-1">{rule.value}</span>
      <span className={`text-[10px] uppercase font-bold ${isExclude ? 'text-red-500' : 'text-green-500'}`}>
        {isExclude ? 'exclude' : 'include'}
      </span>
      <button onClick={() => onDelete(rule.id)} className="ml-1 text-slate-600 hover:text-red-400 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

export default function ScopeValidator() {
  const [rules, setRules] = useState(() => loadRules())
  const [input, setInput] = useState('')
  const [ruleType, setRuleType] = useState('include')
  const [testTarget, setTestTarget] = useState('')
  const [testResult, setTestResult] = useState(null)

  const persist = useCallback((updated) => {
    setRules(updated)
    saveRules(updated)
  }, [])

  function addRule() {
    const v = input.trim()
    if (!v) return
    const newRule = { id: Date.now().toString(), value: v, type: ruleType }
    persist([...rules, newRule])
    setInput('')
  }

  function deleteRule(id) {
    persist(rules.filter(r => r.id !== id))
  }

  function runTest() {
    if (!testTarget.trim()) return
    setTestResult(checkScope(testTarget.trim()))
  }

  const includes = rules.filter(r => r.type === 'include')
  const excludes = rules.filter(r => r.type === 'exclude')

  return (
    <div className="card p-5 space-y-5">
      {/* Add rule */}
      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-2">Definir Escopo</h3>
        <div className="flex gap-2">
          <input
            className="input flex-1 font-mono text-sm"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addRule()}
            placeholder="*.example.com, example.com, 10.0.0.0/8"
          />
          <select
            className="input w-28 text-xs"
            value={ruleType}
            onChange={e => setRuleType(e.target.value)}
          >
            <option value="include">Include</option>
            <option value="exclude">Exclude</option>
          </select>
          <button onClick={addRule} disabled={!input.trim()} className="btn-primary flex items-center gap-1.5 disabled:opacity-50">
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        <p className="text-[10px] text-slate-600 mt-1.5">
          Formatos: <code className="font-mono">*.domain.com</code> · <code className="font-mono">domain.com</code> · <code className="font-mono">10.0.0.0/8</code>
        </p>
      </div>

      {/* Rules list */}
      {rules.length === 0 ? (
        <div className="flex items-center gap-2 text-slate-600 text-xs py-3">
          <Info className="w-4 h-4" />
          Nenhuma regra definida — todos os alvos são considerados in-scope.
        </div>
      ) : (
        <div className="space-y-3">
          {includes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] text-slate-500 uppercase font-semibold tracking-wide">In-Scope ({includes.length})</p>
              {includes.map(r => <RuleRow key={r.id} rule={r} onDelete={deleteRule} />)}
            </div>
          )}
          {excludes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] text-slate-500 uppercase font-semibold tracking-wide">Exclusions ({excludes.length})</p>
              {excludes.map(r => <RuleRow key={r.id} rule={r} onDelete={deleteRule} />)}
            </div>
          )}
          <button
            onClick={() => persist([])}
            className="text-[10px] text-slate-600 hover:text-red-400 transition-colors flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" /> Limpar tudo
          </button>
        </div>
      )}

      {/* Scope tester */}
      <div className="border-t border-cyber-border/40 pt-4 space-y-2">
        <h3 className="text-sm font-semibold text-slate-300">Testar Alvo</h3>
        <div className="flex gap-2">
          <input
            className="input flex-1 font-mono text-sm"
            value={testTarget}
            onChange={e => { setTestTarget(e.target.value); setTestResult(null) }}
            onKeyDown={e => e.key === 'Enter' && runTest()}
            placeholder="sub.example.com"
          />
          <button onClick={runTest} disabled={!testTarget.trim()} className="btn-primary disabled:opacity-50">
            Verificar
          </button>
        </div>
        {testResult && (
          <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded border ${
            testResult.inScope
              ? 'text-green-400 bg-green-500/10 border-green-500/30'
              : 'text-red-400 bg-red-500/10 border-red-500/30'
          }`}>
            {testResult.inScope
              ? <CheckCircle className="w-4 h-4 shrink-0" />
              : <XCircle className="w-4 h-4 shrink-0" />
            }
            <span className="font-semibold">{testResult.inScope ? 'In-scope' : 'Out-of-scope'}</span>
            <span className="text-xs opacity-70 ml-1">— {testResult.reason}</span>
          </div>
        )}
      </div>
    </div>
  )
}
