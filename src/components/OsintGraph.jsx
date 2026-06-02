import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Share2, Plus, Trash2, X, ZoomIn, ZoomOut, Maximize2,
  Download, Search, Globe, Mail, User, Building2, Server,
  Hash, Phone, MapPin, Link2, FileText, Shield, Eye,
  ChevronDown, Loader2, AlertTriangle, Info, Copy, Check,
  RotateCcw, Layers,
} from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'

// ─── Entity type definitions ──────────────────────────────────────────────────
const ENTITY_TYPES = {
  domain:       { label: 'Domain',       icon: Globe,     color: '#00ff88', bg: '#00ff8822' },
  subdomain:    { label: 'Subdomain',    icon: Globe,     color: '#22d3ee', bg: '#22d3ee22' },
  ip:           { label: 'IP Address',   icon: Server,    color: '#a78bfa', bg: '#a78bfa22' },
  email:        { label: 'Email',        icon: Mail,      color: '#f97316', bg: '#f9731622' },
  person:       { label: 'Person',       icon: User,      color: '#ec4899', bg: '#ec489922' },
  organization: { label: 'Organization', icon: Building2, color: '#eab308', bg: '#eab30822' },
  url:          { label: 'URL',          icon: Link2,     color: '#38bdf8', bg: '#38bdf822' },
  hash:         { label: 'Hash',         icon: Hash,      color: '#6366f1', bg: '#6366f122' },
  phone:        { label: 'Phone',        icon: Phone,     color: '#84cc16', bg: '#84cc1622' },
  location:     { label: 'Location',     icon: MapPin,    color: '#fb923c', bg: '#fb923c22' },
  document:     { label: 'Document',     icon: FileText,  color: '#94a3b8', bg: '#94a3b822' },
  vulnerability:{ label: 'Vulnerability',icon: Shield,    color: '#ef4444', bg: '#ef444422' },
  note:         { label: 'Note',         icon: FileText,  color: '#64748b', bg: '#64748b22' },
  asn:          { label: 'ASN',          icon: Layers,    color: '#c084fc', bg: '#c084fc22' },
}

const RELATION_TYPES = [
  'resolves-to', 'related-to', 'owns', 'hosted-on', 'links-to',
  'registered-by', 'sends-email', 'mentions', 'found-in', 'cname-of',
]

function uid() { return `n_${Date.now()}_${Math.random().toString(36).slice(2,7)}` }

// ─── Node rendering constants ─────────────────────────────────────────────────
const NODE_W = 160
const NODE_H = 44
const NODE_R = 8

// ─── Force-directed layout (simple, no d3 dep) ───────────────────────────────
function applyForces(nodes, edges, iterations = 50) {
  const pos = {}
  nodes.forEach(n => { pos[n.id] = { x: n.x, y: n.y } })

  const k = 200 // spring rest length
  const repulsion = 8000
  const attraction = 0.05
  const damping = 0.85

  const vel = {}
  nodes.forEach(n => { vel[n.id] = { x: 0, y: 0 } })

  for (let iter = 0; iter < iterations; iter++) {
    // Repulsion between all node pairs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]
        const dx = pos[a.id].x - pos[b.id].x
        const dy = pos[a.id].y - pos[b.id].y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const force = repulsion / (dist * dist)
        const fx = (dx / dist) * force
        const fy = (dy / dist) * force
        vel[a.id].x += fx; vel[a.id].y += fy
        vel[b.id].x -= fx; vel[b.id].y -= fy
      }
    }
    // Attraction along edges
    edges.forEach(e => {
      const a = pos[e.source], b = pos[e.target]
      if (!a || !b) return
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.sqrt(dx * dx + dy * dy) || 1
      const force = attraction * (dist - k)
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      vel[e.source].x += fx; vel[e.source].y += fy
      vel[e.target].x -= fx; vel[e.target].y -= fy
    })
    // Apply velocities
    nodes.forEach(n => {
      if (n.pinned) return
      pos[n.id].x += vel[n.id].x * damping
      pos[n.id].y += vel[n.id].y * damping
      vel[n.id].x *= damping
      vel[n.id].y *= damping
    })
  }
  return nodes.map(n => ({ ...n, x: pos[n.id].x, y: pos[n.id].y }))
}

// ─── Node component (SVG) ────────────────────────────────────────────────────
function NodeShape({ node, selected, onMouseDown, onDblClick }) {
  const type = ENTITY_TYPES[node.type] || ENTITY_TYPES.note
  const label = node.label.length > 22 ? node.label.slice(0, 20) + '…' : node.label
  return (
    <g
      transform={`translate(${node.x - NODE_W / 2},${node.y - NODE_H / 2})`}
      onMouseDown={onMouseDown}
      onDoubleClick={onDblClick}
      style={{ cursor: 'pointer' }}
    >
      <rect
        width={NODE_W} height={NODE_H} rx={NODE_R}
        fill={type.bg}
        stroke={selected ? '#fff' : type.color}
        strokeWidth={selected ? 2 : 1.5}
        filter={selected ? 'url(#glow)' : undefined}
      />
      {/* Icon area */}
      <rect x={0} y={0} width={34} height={NODE_H} rx={NODE_R} fill={type.color + '33'} />
      <text x={17} y={NODE_H / 2 + 1} textAnchor="middle" dominantBaseline="middle"
        fontSize={14} fill={type.color} style={{ userSelect: 'none', fontFamily: 'monospace' }}>
        {node.type === 'domain' ? '🌐' :
         node.type === 'subdomain' ? '🔗' :
         node.type === 'ip' ? '🖥' :
         node.type === 'email' ? '✉' :
         node.type === 'person' ? '👤' :
         node.type === 'organization' ? '🏢' :
         node.type === 'url' ? '🔗' :
         node.type === 'vulnerability' ? '⚠' :
         node.type === 'hash' ? '#' :
         node.type === 'phone' ? '📞' :
         node.type === 'location' ? '📍' :
         node.type === 'asn' ? '🔁' : '📄'}
      </text>
      {/* Label */}
      <text x={40} y={NODE_H / 2 - 6} fontSize={11} fill="#e2e8f0"
        style={{ userSelect: 'none', fontFamily: 'system-ui' }}>
        {label}
      </text>
      <text x={40} y={NODE_H / 2 + 7} fontSize={9} fill={type.color + 'aa'}
        style={{ userSelect: 'none', textTransform: 'uppercase', letterSpacing: '0.05em', fontFamily: 'monospace' }}>
        {type.label}
      </text>
    </g>
  )
}

// ─── Edge component ───────────────────────────────────────────────────────────
function EdgeLine({ edge, nodes }) {
  const src = nodes.find(n => n.id === edge.source)
  const tgt = nodes.find(n => n.id === edge.target)
  if (!src || !tgt) return null
  const dx = tgt.x - src.x, dy = tgt.y - src.y
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  const ux = dx / len, uy = dy / len
  const x1 = src.x + ux * (NODE_W / 2)
  const y1 = src.y + uy * (NODE_H / 2)
  const x2 = tgt.x - ux * (NODE_W / 2 + 8)
  const y2 = tgt.y - uy * (NODE_H / 2 + 8)
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#334155" strokeWidth={1.5} markerEnd="url(#arrow)" />
      {edge.label && (
        <text x={mx} y={my - 4} textAnchor="middle" fontSize={9} fill="#64748b"
          style={{ userSelect: 'none', fontFamily: 'system-ui' }}>
          {edge.label}
        </text>
      )}
    </g>
  )
}

// ─── Add Node Modal ───────────────────────────────────────────────────────────
function AddNodeModal({ onAdd, onClose }) {
  const [type, setType] = useState('domain')
  const [label, setLabel] = useState('')
  const [notes, setNotes] = useState('')

  function submit(e) {
    e.preventDefault()
    if (!label.trim()) return
    onAdd({ type, label: label.trim(), notes: notes.trim() })
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="card p-6 w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">Adicionar Entidade</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Tipo</label>
            <div className="grid grid-cols-3 gap-1.5">
              {Object.entries(ENTITY_TYPES).map(([key, t]) => (
                <button key={key} type="button"
                  onClick={() => setType(key)}
                  className={`px-2 py-1.5 text-[10px] rounded-md border transition-colors ${
                    type === key ? 'text-white font-medium' : 'border-cyber-border text-slate-500 hover:border-slate-500'
                  }`}
                  style={type === key ? { borderColor: t.color, backgroundColor: t.bg, color: t.color } : {}}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Valor / Label</label>
            <input
              autoFocus
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder={
                type === 'domain' ? 'example.com' :
                type === 'ip' ? '192.168.1.1' :
                type === 'email' ? 'user@example.com' :
                type === 'person' ? 'John Doe' :
                type === 'organization' ? 'Acme Corp' :
                'Valor da entidade'
              }
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Notas (opcional)</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200 resize-none placeholder-slate-600"
              placeholder="Contexto, fonte, observações..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-1.5 text-xs text-slate-400 hover:text-slate-200">Cancelar</button>
            <button type="submit" disabled={!label.trim()} className="btn-primary px-4 py-1.5 text-xs disabled:opacity-40">Adicionar</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Edge Modal ───────────────────────────────────────────────────────────────
function AddEdgeModal({ nodes, onAdd, onClose }) {
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [label, setLabel] = useState('related-to')

  function submit(e) {
    e.preventDefault()
    if (!source || !target || source === target) return
    onAdd({ source, target, label })
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">Adicionar Relação</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">De</label>
            <select value={source} onChange={e => setSource(e.target.value)}
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
              <option value="">Selecione...</option>
              {nodes.map(n => <option key={n.id} value={n.id}>{n.label} ({n.type})</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Tipo de relação</label>
            <select value={label} onChange={e => setLabel(e.target.value)}
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
              {RELATION_TYPES.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Para</label>
            <select value={target} onChange={e => setTarget(e.target.value)}
              className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1.5 text-xs text-slate-200">
              <option value="">Selecione...</option>
              {nodes.filter(n => n.id !== source).map(n => <option key={n.id} value={n.id}>{n.label} ({n.type})</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-1.5 text-xs text-slate-400 hover:text-slate-200">Cancelar</button>
            <button type="submit" disabled={!source || !target || source === target} className="btn-primary px-4 py-1.5 text-xs disabled:opacity-40">Adicionar</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Node Detail Panel ────────────────────────────────────────────────────────
function NodePanel({ node, edges, nodes, onUpdate, onDelete, onClose, onEnrich }) {
  const [editLabel, setEditLabel] = useState(node.label)
  const [editNotes, setEditNotes] = useState(node.notes || '')
  const [copied, setCopied] = useState(false)

  const type = ENTITY_TYPES[node.type] || ENTITY_TYPES.note
  const connections = edges.filter(e => e.source === node.id || e.target === node.id)

  function save() {
    onUpdate(node.id, { label: editLabel, notes: editNotes })
  }

  function copy() {
    navigator.clipboard.writeText(node.label).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className="w-72 bg-cyber-bg border-l border-cyber-border flex flex-col h-full overflow-y-auto">
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyber-border">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold" style={{ color: type.color }}>{type.label}</span>
        </div>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X size={13} /></button>
      </div>

      <div className="p-4 space-y-4 flex-1">
        <div>
          <label className="text-xs text-slate-500 block mb-1">Label</label>
          <div className="flex gap-1">
            <input
              value={editLabel}
              onChange={e => setEditLabel(e.target.value)}
              onBlur={save}
              className="flex-1 bg-cyber-panel border border-cyber-border rounded px-2 py-1 text-xs text-slate-200"
            />
            <button onClick={copy} className="px-2 text-slate-500 hover:text-cyber-accent">
              {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-500 block mb-1">Notas</label>
          <textarea
            value={editNotes}
            onChange={e => setEditNotes(e.target.value)}
            onBlur={save}
            rows={3}
            className="w-full bg-cyber-panel border border-cyber-border rounded px-2 py-1 text-xs text-slate-200 resize-none"
          />
        </div>

        <div>
          <div className="text-xs text-slate-500 mb-1.5">Conexões ({connections.length})</div>
          {connections.length === 0 ? (
            <div className="text-xs text-slate-600 italic">Sem conexões</div>
          ) : (
            <div className="space-y-1">
              {connections.map(e => {
                const otherId = e.source === node.id ? e.target : e.source
                const other = nodes.find(n => n.id === otherId)
                const dir = e.source === node.id ? '→' : '←'
                return (
                  <div key={e.id} className="text-xs text-slate-400 flex items-center gap-1.5 py-0.5">
                    <span className="text-slate-600">{dir}</span>
                    <span className="text-cyber-accent/70 font-mono">{e.label}</span>
                    <span className="text-slate-300 truncate">{other?.label || otherId}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* OSINT enrichment actions */}
        <div>
          <div className="text-xs text-slate-500 mb-1.5">Enriquecer</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(node.type === 'domain' || node.type === 'subdomain') && (
              <>
                <button onClick={() => onEnrich('whois', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">WHOIS</button>
                <button onClick={() => onEnrich('dns', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">DNS lookup</button>
                <button onClick={() => onEnrich('subdomains', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Subdomínios</button>
                <button onClick={() => onEnrich('shodan', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Shodan</button>
              </>
            )}
            {node.type === 'ip' && (
              <>
                <button onClick={() => onEnrich('rdns', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">rDNS</button>
                <button onClick={() => onEnrich('asn', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">ASN Info</button>
                <button onClick={() => onEnrich('geo', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Geoloc</button>
                <button onClick={() => onEnrich('ports', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Portas</button>
              </>
            )}
            {node.type === 'email' && (
              <>
                <button onClick={() => onEnrich('email_domain', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Domínio</button>
                <button onClick={() => onEnrich('haveibeenpwned', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">HIBP</button>
              </>
            )}
            <button onClick={() => onEnrich('google', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">Google</button>
            <button onClick={() => onEnrich('virustotal', node)} className="px-2 py-1.5 text-[10px] border border-cyber-border rounded hover:border-cyber-accent/50 text-slate-400 hover:text-slate-200 transition-colors">VirusTotal</button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-cyber-border">
        <button
          onClick={() => onDelete(node.id)}
          className="w-full flex items-center justify-center gap-1.5 text-xs text-red-400 hover:text-red-300 py-1.5 border border-red-500/20 rounded hover:bg-red-500/10 transition-colors"
        >
          <Trash2 size={12} /> Remover nó
        </button>
      </div>
    </div>
  )
}

// ─── Investigation Graph ─────────────────────────────────────────────────────
function InvestigationGraph({ graph, onUpdate, onSelect }) {
  const svgRef = useRef(null)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [dragging, setDragging] = useState(null) // null | { nodeId, startX, startY }
  const [panning, setPanning] = useState(false)
  const [panStart, setPanStart] = useState(null)
  const [selected, setSelected] = useState(null)

  const { nodes, edges } = graph

  function toSvgCoords(clientX, clientY) {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top  - pan.y) / zoom,
    }
  }

  function handleSvgMouseDown(e) {
    if (e.target === svgRef.current || e.target.tagName === 'svg' || e.target.tagName === 'line' || e.target.tagName === 'text') {
      setPanning(true)
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
      setSelected(null)
      onSelect(null)
    }
  }

  function handleNodeMouseDown(e, nodeId) {
    e.stopPropagation()
    const { x, y } = toSvgCoords(e.clientX, e.clientY)
    const node = nodes.find(n => n.id === nodeId)
    setDragging({ nodeId, startX: x - node.x, startY: y - node.y })
    setSelected(nodeId)
    onSelect(nodeId)
  }

  function handleMouseMove(e) {
    if (dragging) {
      const { x, y } = toSvgCoords(e.clientX, e.clientY)
      const newX = x - dragging.startX
      const newY = y - dragging.startY
      onUpdate({ type: 'move_node', id: dragging.nodeId, x: newX, y: newY })
    } else if (panning && panStart) {
      setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y })
    }
  }

  function handleMouseUp() {
    setDragging(null)
    setPanning(false)
  }

  function handleWheel(e) {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    setZoom(z => Math.max(0.2, Math.min(3, z * delta)))
  }

  function handleNodeDbl(nodeId) {
    setSelected(nodeId)
    onSelect(nodeId)
  }

  function zoomIn()  { setZoom(z => Math.min(3, z * 1.2)) }
  function zoomOut() { setZoom(z => Math.max(0.2, z / 1.2)) }
  function resetView() {
    if (!nodes.length) return
    const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length
    const cy = nodes.reduce((s, n) => s + n.y, 0) / nodes.length
    setPan({ x: 400 - cx * zoom, y: 300 - cy * zoom })
  }

  return (
    <div className="relative w-full h-full" onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
      <svg
        ref={svgRef}
        className="w-full h-full select-none"
        style={{ background: 'transparent', cursor: panning ? 'grabbing' : 'default' }}
        onMouseDown={handleSvgMouseDown}
        onWheel={handleWheel}
      >
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#334155" />
          </marker>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          {/* Edges */}
          {edges.map(e => (
            <EdgeLine key={e.id} edge={e} nodes={nodes} />
          ))}
          {/* Nodes */}
          {nodes.map(n => (
            <NodeShape
              key={n.id}
              node={n}
              selected={selected === n.id}
              onMouseDown={(e) => handleNodeMouseDown(e, n.id)}
              onDblClick={() => handleNodeDbl(n.id)}
            />
          ))}
        </g>
      </svg>
      {/* Zoom controls */}
      <div className="absolute bottom-4 right-4 flex flex-col gap-1">
        <button onClick={zoomIn} className="w-8 h-8 bg-cyber-panel border border-cyber-border rounded text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"><ZoomIn size={14} /></button>
        <button onClick={zoomOut} className="w-8 h-8 bg-cyber-panel border border-cyber-border rounded text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"><ZoomOut size={14} /></button>
        <button onClick={resetView} className="w-8 h-8 bg-cyber-panel border border-cyber-border rounded text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"><Maximize2 size={14} /></button>
      </div>
      {/* Zoom indicator */}
      <div className="absolute bottom-4 left-4 text-[10px] text-slate-600 font-mono">{Math.round(zoom * 100)}%</div>
      {/* Empty state */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-600 pointer-events-none">
          <Share2 size={48} className="opacity-10 mb-3" />
          <p className="text-sm">Grafo vazio</p>
          <p className="text-xs mt-1">Adicione uma entidade para começar a investigação</p>
        </div>
      )}
    </div>
  )
}

// ─── Main OSINT Graph component ───────────────────────────────────────────────
const EMPTY_GRAPH = { nodes: [], edges: [] }

export default function OsintGraph() {
  const [investigations, setInvestigations] = useLocalStorage('pa::osint-investigations', [])
  const [activeId, setActiveId] = useLocalStorage('pa::osint-active', null)
  const [showAddNode, setShowAddNode] = useState(false)
  const [showAddEdge, setShowAddEdge] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [enrichLog, setEnrichLog] = useState([])
  const [showLog, setShowLog] = useState(false)
  const [newInvName, setNewInvName] = useState('')
  const [showNewInv, setShowNewInv] = useState(false)
  const [searchQ, setSearchQ] = useState('')

  const active = investigations.find(i => i.id === activeId)
  const graph = active?.graph || EMPTY_GRAPH

  function updateInvestigation(id, updater) {
    setInvestigations(inv => inv.map(i => i.id === id ? { ...i, ...updater(i) } : i))
  }

  function updateGraph(id, graphUpdater) {
    updateInvestigation(id, i => ({ graph: graphUpdater(i.graph || EMPTY_GRAPH), updatedAt: new Date().toISOString() }))
  }

  function createInvestigation() {
    if (!newInvName.trim()) return
    const inv = {
      id: uid(),
      name: newInvName.trim(),
      graph: EMPTY_GRAPH,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setInvestigations(prev => [...prev, inv])
    setActiveId(inv.id)
    setNewInvName('')
    setShowNewInv(false)
  }

  function deleteInvestigation(id) {
    if (!confirm('Excluir esta investigação? Esta ação não pode ser desfeita.')) return
    setInvestigations(prev => prev.filter(i => i.id !== id))
    if (activeId === id) setActiveId(investigations.find(i => i.id !== id)?.id || null)
  }

  function addNode({ type, label, notes, x, y }) {
    if (!activeId) return
    const id = uid()
    const angle = Math.random() * 2 * Math.PI
    const r = 150 + Math.random() * 100
    const cx = graph.nodes.length > 0
      ? graph.nodes.reduce((s, n) => s + n.x, 0) / graph.nodes.length
      : 400
    const cy = graph.nodes.length > 0
      ? graph.nodes.reduce((s, n) => s + n.y, 0) / graph.nodes.length
      : 300
    updateGraph(activeId, g => ({
      ...g,
      nodes: [...g.nodes, {
        id, type, label, notes: notes || '',
        x: x ?? (cx + Math.cos(angle) * r),
        y: y ?? (cy + Math.sin(angle) * r),
        pinned: false,
        createdAt: new Date().toISOString(),
      }]
    }))
    return id
  }

  function addEdge({ source, target, label }) {
    if (!activeId) return
    updateGraph(activeId, g => ({
      ...g,
      edges: [...g.edges, { id: uid(), source, target, label }]
    }))
  }

  function handleGraphUpdate(action) {
    if (!activeId) return
    if (action.type === 'move_node') {
      updateGraph(activeId, g => ({
        ...g,
        nodes: g.nodes.map(n => n.id === action.id ? { ...n, x: action.x, y: action.y } : n)
      }))
    }
  }

  function updateNode(nodeId, updates) {
    if (!activeId) return
    updateGraph(activeId, g => ({
      ...g,
      nodes: g.nodes.map(n => n.id === nodeId ? { ...n, ...updates } : n)
    }))
  }

  function deleteNode(nodeId) {
    if (!activeId) return
    updateGraph(activeId, g => ({
      nodes: g.nodes.filter(n => n.id !== nodeId),
      edges: g.edges.filter(e => e.source !== nodeId && e.target !== nodeId)
    }))
    setSelectedNodeId(null)
  }

  function autoLayout() {
    if (!activeId || !graph.nodes.length) return
    updateGraph(activeId, g => ({
      ...g,
      nodes: applyForces(g.nodes, g.edges, 100)
    }))
  }

  function exportGraph() {
    if (!active) return
    const blob = new Blob([JSON.stringify(active, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${active.name.replace(/\s+/g, '-')}-osint.json`
    a.click(); URL.revokeObjectURL(url)
  }

  async function handleEnrich(action, node) {
    const log = (msg, type = 'info') => setEnrichLog(prev => [
      { ts: new Date().toISOString(), msg, type }, ...prev.slice(0, 99)
    ])

    log(`[${action}] ${node.label}`, 'info')
    setShowLog(true)

    if (action === 'dns') {
      try {
        const res = await fetch(`/api/tools/whois-dns?target=${encodeURIComponent(node.label)}&type=dns`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        const records = data.dns || {}
        let added = 0
        if (records.A) {
          records.A.forEach(ip => {
            const nid = addNode({ type: 'ip', label: ip, notes: `DNS A record for ${node.label}` })
            if (nid) { addEdge({ source: node.id, target: nid, label: 'resolves-to' }); added++ }
          })
        }
        if (records.MX) {
          records.MX.forEach(mx => {
            const host = mx.replace(/^\d+\s+/, '').trim()
            const nid = addNode({ type: 'domain', label: host, notes: `MX record for ${node.label}` })
            if (nid) { addEdge({ source: node.id, target: nid, label: 'mx-record' }); added++ }
          })
        }
        if (records.NS) {
          records.NS.forEach(ns => {
            const nid = addNode({ type: 'domain', label: ns, notes: `NS record for ${node.label}` })
            if (nid) { addEdge({ source: node.id, target: nid, label: 'nameserver' }); added++ }
          })
        }
        log(`DNS: adicionados ${added} nós`, 'success')
      } catch (err) {
        log(`DNS error: ${err.message}`, 'error')
      }
    }

    else if (action === 'email_domain') {
      const domain = node.label.split('@')[1]
      if (domain) {
        const nid = addNode({ type: 'domain', label: domain, notes: `Domain from email ${node.label}` })
        if (nid) addEdge({ source: node.id, target: nid, label: 'belongs-to' })
        log(`Adicionado domínio: ${domain}`, 'success')
      }
    }

    else if (action === 'asn') {
      try {
        const res = await fetch(`/api/tools/asn-lookup?query=${encodeURIComponent(node.label)}`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (data.asn) {
          const nid = addNode({ type: 'asn', label: `AS${data.asn}`, notes: data.org || '' })
          if (nid) addEdge({ source: node.id, target: nid, label: 'belongs-to-asn' })
          log(`ASN: AS${data.asn} — ${data.org || '?'}`, 'success')
        }
      } catch (err) {
        log(`ASN error: ${err.message}`, 'error')
      }
    }

    else if (action === 'google') {
      window.open(`https://www.google.com/search?q="${encodeURIComponent(node.label)}"`, '_blank')
      log(`Google search aberto para: ${node.label}`, 'info')
    }

    else if (action === 'virustotal') {
      window.open(`https://www.virustotal.com/gui/search/${encodeURIComponent(node.label)}`, '_blank')
      log(`VirusTotal aberto para: ${node.label}`, 'info')
    }

    else if (action === 'shodan') {
      window.open(`https://www.shodan.io/search?query=${encodeURIComponent(node.label)}`, '_blank')
      log(`Shodan aberto para: ${node.label}`, 'info')
    }

    else if (action === 'haveibeenpwned') {
      window.open(`https://haveibeenpwned.com/account/${encodeURIComponent(node.label)}`, '_blank')
      log(`HIBP aberto para: ${node.label}`, 'info')
    }

    else {
      log(`Ação "${action}" não implementada ainda`, 'warn')
    }
  }

  // Filtered nodes for search
  const filteredNodes = useMemo(() => {
    if (!searchQ.trim()) return graph.nodes
    const q = searchQ.toLowerCase()
    return graph.nodes.filter(n =>
      n.label.toLowerCase().includes(q) || n.type.toLowerCase().includes(q) || (n.notes || '').toLowerCase().includes(q)
    )
  }, [graph.nodes, searchQ])

  const selectedNode = graph.nodes.find(n => n.id === selectedNodeId)

  const stats = useMemo(() => {
    const byType = {}
    graph.nodes.forEach(n => { byType[n.type] = (byType[n.type] || 0) + 1 })
    return { nodes: graph.nodes.length, edges: graph.edges.length, byType }
  }, [graph])

  return (
    <div className="flex h-screen max-h-[calc(100vh-60px)] overflow-hidden bg-cyber-bg">
      {/* Left sidebar: investigations + search */}
      <div className="w-56 border-r border-cyber-border flex flex-col bg-cyber-bg/50 shrink-0">
        <div className="p-3 border-b border-cyber-border">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-300">Investigações</span>
            <button onClick={() => setShowNewInv(true)} className="text-cyber-accent hover:text-cyber-accent/70">
              <Plus size={14} />
            </button>
          </div>
          {showNewInv && (
            <div className="space-y-1.5 mb-2">
              <input
                autoFocus
                value={newInvName}
                onChange={e => setNewInvName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') createInvestigation(); if (e.key === 'Escape') setShowNewInv(false) }}
                placeholder="Nome da investigação"
                className="w-full bg-cyber-bg border border-cyber-border rounded px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600"
              />
              <div className="flex gap-1">
                <button onClick={createInvestigation} className="flex-1 text-[10px] bg-cyber-accent/20 text-cyber-accent py-1 rounded">Criar</button>
                <button onClick={() => setShowNewInv(false)} className="flex-1 text-[10px] text-slate-500 py-1 rounded">Cancelar</button>
              </div>
            </div>
          )}
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {investigations.length === 0 && (
              <div className="text-[10px] text-slate-600 italic py-2">Nenhuma investigação</div>
            )}
            {investigations.map(inv => (
              <div
                key={inv.id}
                className={`flex items-center gap-1 px-2 py-1.5 rounded text-[11px] cursor-pointer transition-colors group ${
                  activeId === inv.id
                    ? 'bg-cyber-accent/15 text-cyber-accent'
                    : 'text-slate-400 hover:bg-cyber-panel hover:text-slate-200'
                }`}
                onClick={() => setActiveId(inv.id)}
              >
                <span className="flex-1 truncate">{inv.name}</span>
                <button
                  onClick={e => { e.stopPropagation(); deleteInvestigation(inv.id) }}
                  className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Node list */}
        {active && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-2 border-b border-cyber-border/50">
              <div className="relative">
                <Search size={10} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-600" />
                <input
                  value={searchQ}
                  onChange={e => setSearchQ(e.target.value)}
                  placeholder="Buscar nós..."
                  className="w-full bg-cyber-bg border border-cyber-border rounded pl-6 pr-2 py-1 text-[10px] text-slate-200 placeholder-slate-600"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {filteredNodes.map(n => {
                const t = ENTITY_TYPES[n.type] || ENTITY_TYPES.note
                return (
                  <button
                    key={n.id}
                    onClick={() => setSelectedNodeId(n.id === selectedNodeId ? null : n.id)}
                    className={`w-full text-left px-2 py-1.5 rounded text-[10px] transition-colors flex items-center gap-1.5 ${
                      selectedNodeId === n.id ? 'bg-cyber-accent/15 text-cyber-accent' : 'text-slate-400 hover:bg-cyber-panel hover:text-slate-300'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                    <span className="truncate">{n.label}</span>
                  </button>
                )
              })}
            </div>
            {/* Stats */}
            <div className="p-2 border-t border-cyber-border/50 text-[9px] text-slate-600 space-y-0.5">
              <div>{stats.nodes} nós · {stats.edges} relações</div>
              {Object.entries(stats.byType).slice(0, 4).map(([type, count]) => {
                const t = ENTITY_TYPES[type]
                return <div key={type} style={{ color: t?.color + '99' }}>{count} {t?.label || type}</div>
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main graph area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-cyber-border bg-cyber-bg/80 shrink-0">
          <Share2 size={15} className="text-cyber-accent" />
          <span className="text-sm font-semibold text-slate-200">OSINT Graph</span>
          {active && (
            <span className="text-xs text-slate-500 ml-1">— {active.name}</span>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {active && (
              <>
                <button onClick={() => setShowAddNode(true)} className="btn-primary flex items-center gap-1 text-xs px-3 py-1.5">
                  <Plus size={12} /> Entidade
                </button>
                <button onClick={() => setShowAddEdge(true)} disabled={graph.nodes.length < 2}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 disabled:opacity-40 transition-colors">
                  <Link2 size={12} /> Relação
                </button>
                <button onClick={autoLayout}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 transition-colors">
                  <RotateCcw size={12} /> Layout
                </button>
                <button onClick={exportGraph}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 border border-cyber-border rounded text-slate-400 hover:border-cyber-accent/50 transition-colors">
                  <Download size={12} /> Exportar
                </button>
              </>
            )}
            <button onClick={() => setShowLog(!showLog)}
              className={`flex items-center gap-1 text-xs px-3 py-1.5 border rounded transition-colors ${
                showLog ? 'border-cyber-accent/50 text-cyber-accent' : 'border-cyber-border text-slate-400 hover:border-cyber-accent/50'
              }`}>
              <Eye size={12} /> Log
              {enrichLog.length > 0 && <span className="ml-0.5 bg-cyber-accent/30 text-cyber-accent text-[9px] px-1 rounded">{enrichLog.length}</span>}
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Graph canvas */}
          <div className="flex-1 overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 50%, #0f172a 0%, #020617 100%)' }}>
            {!active ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3">
                <Share2 size={48} className="opacity-10" />
                <p className="text-sm">Nenhuma investigação selecionada</p>
                <button onClick={() => setShowNewInv(true)} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
                  <Plus size={13} /> Nova Investigação
                </button>
              </div>
            ) : (
              <InvestigationGraph
                graph={graph}
                onUpdate={handleGraphUpdate}
                onSelect={setSelectedNodeId}
              />
            )}
          </div>

          {/* Node detail panel */}
          {selectedNode && (
            <NodePanel
              node={selectedNode}
              edges={graph.edges}
              nodes={graph.nodes}
              onUpdate={updateNode}
              onDelete={deleteNode}
              onClose={() => setSelectedNodeId(null)}
              onEnrich={handleEnrich}
            />
          )}

          {/* Enrichment log */}
          {showLog && (
            <div className="w-64 border-l border-cyber-border bg-cyber-bg/80 flex flex-col">
              <div className="flex items-center justify-between px-3 py-2 border-b border-cyber-border">
                <span className="text-xs font-semibold text-slate-300">Activity Log</span>
                <div className="flex gap-1">
                  <button onClick={() => setEnrichLog([])} className="text-[10px] text-slate-600 hover:text-slate-400">Limpar</button>
                  <button onClick={() => setShowLog(false)} className="text-slate-500 hover:text-slate-300 ml-1"><X size={12} /></button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {enrichLog.length === 0 ? (
                  <div className="text-[10px] text-slate-600 italic py-3 text-center">Nenhuma atividade</div>
                ) : (
                  enrichLog.map((entry, i) => (
                    <div key={i} className={`text-[10px] flex gap-1.5 ${
                      entry.type === 'error' ? 'text-red-400' :
                      entry.type === 'success' ? 'text-green-400' :
                      entry.type === 'warn' ? 'text-yellow-400' :
                      'text-slate-400'
                    }`}>
                      <span className="text-slate-700 shrink-0 font-mono">
                        {new Date(entry.ts).toLocaleTimeString()}
                      </span>
                      <span className="break-all">{entry.msg}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showAddNode && <AddNodeModal onAdd={addNode} onClose={() => setShowAddNode(false)} />}
      {showAddEdge && <AddEdgeModal nodes={graph.nodes} onAdd={addEdge} onClose={() => setShowAddEdge(false)} />}
    </div>
  )
}
