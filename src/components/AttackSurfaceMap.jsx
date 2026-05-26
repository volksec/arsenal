import { useEffect, useRef, useState, useMemo } from 'react'
import * as d3 from 'd3'
import { Network, ZoomIn, ZoomOut, RotateCcw, Info } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import { api } from '../lib/api.js'

const SEV_COLOR = {
  critical: '#EF4444',
  high:     '#F97316',
  medium:   '#EAB308',
  low:      '#3B82F6',
  info:     '#6B7280',
}

const NODE_COLOR = {
  root:      '#22D3EE',  // cyan - main target
  subdomain: '#818CF8',  // indigo
  host:      '#34D399',  // green
  finding:   '#F87171',  // red/orange varies by severity
}

function buildGraph(target, subdomains, hosts, findings) {
  const nodes = []
  const links = []
  const nodeIds = new Set()

  const addNode = (id, type, label, meta = {}) => {
    if (!nodeIds.has(id)) {
      nodeIds.add(id)
      nodes.push({ id, type, label, ...meta })
    }
  }

  // Root node
  addNode(target, 'root', target)

  // Subdomains
  for (const sub of subdomains.slice(0, 40)) {
    addNode(sub, 'subdomain', sub)
    links.push({ source: target, target: sub, type: 'subdomain' })
  }

  // Live hosts
  for (const host of hosts.slice(0, 30)) {
    const clean = host.replace(/https?:\/\//, '').split('/')[0]
    if (!nodeIds.has(clean)) {
      addNode(clean, 'host', clean)
      // Link to subdomain if name matches, otherwise to root
      const matchingSub = subdomains.find(s => clean.includes(s) || s.includes(clean.split(':')[0]))
      links.push({ source: matchingSub || target, target: clean, type: 'host' })
    }
  }

  // Findings — group by host
  const findingsByHost = {}
  for (const f of findings.slice(0, 30)) {
    const host = f.host || f.matched || ''
    const clean = host.replace(/https?:\/\//, '').split('/')[0].split(':')[0]
    if (!findingsByHost[clean]) findingsByHost[clean] = []
    findingsByHost[clean].push(f)
  }

  for (const [host, flist] of Object.entries(findingsByHost)) {
    const parentId = nodeIds.has(host) ? host : target
    for (const f of flist.slice(0, 5)) {
      const fid = `f::${f.template || f.name}::${host}`
      addNode(fid, 'finding', f.name || f.template || 'Finding', {
        severity: f.severity || 'info',
        template: f.template,
        host,
      })
      links.push({ source: parentId, target: fid, type: 'finding' })
    }
  }

  return { nodes, links }
}

export default function AttackSurfaceMap({ activeProject = 'all' }) {
  const [findings] = useLocalStorage('pa::findings', [])
  const [targets] = useLocalStorage('pa::targets', [])
  const svgRef = useRef(null)
  const simRef = useRef(null)
  const zoomRef = useRef(null)
  const [selectedTarget, setSelectedTarget] = useState('')
  const [subdomains, setSubdomains] = useState([])
  const [hosts, setHosts] = useState([])
  const [nucleiFindings, setNucleiFindings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  const reportTargets = useLocalStorage('pa::recon_targets', [])[0] || []

  const projFindings = useMemo(() =>
    activeProject === 'all' ? findings : findings.filter(f => f.project_id === activeProject),
    [findings, activeProject]
  )

  const allTargetNames = useMemo(() => {
    const set = new Set()
    targets.forEach(t => t.url && set.add(t.url.replace(/https?:\/\//, '').split('/')[0]))
    return Array.from(set)
  }, [targets])

  useEffect(() => {
    if (allTargetNames.length > 0 && !selectedTarget) {
      setSelectedTarget(allTargetNames[0])
    }
  }, [allTargetNames])

  async function loadTarget(tgt) {
    if (!tgt) return
    setLoading(true); setError('')
    try {
      const [subData, hostData, nucData] = await Promise.all([
        api.getSubdomains(tgt).catch(() => ({ subdomains: [] })),
        api.getHttpx(tgt).catch(() => ({ hosts: [] })),
        api.getNuclei(tgt).catch(() => ({ findings: [] })),
      ])
      setSubdomains(subData.subdomains || [])
      setHosts(hostData.hosts || [])
      setNucleiFindings(nucData.findings || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (selectedTarget) loadTarget(selectedTarget) }, [selectedTarget])

  const graph = useMemo(() => {
    if (!selectedTarget) return { nodes: [], links: [] }
    const allFindings = [
      ...nucleiFindings,
      ...projFindings.filter(f => f.url?.includes(selectedTarget) || f.target?.includes(selectedTarget)),
    ]
    return buildGraph(selectedTarget, subdomains, hosts, allFindings)
  }, [selectedTarget, subdomains, hosts, nucleiFindings, projFindings])

  useEffect(() => {
    if (!svgRef.current || graph.nodes.length === 0) return

    const el = svgRef.current
    const W = el.clientWidth || 800
    const H = el.clientHeight || 500

    d3.select(el).selectAll('*').remove()

    const svg = d3.select(el)
      .attr('width', W)
      .attr('height', H)

    const zoom = d3.zoom()
      .scaleExtent([0.2, 4])
      .on('zoom', (event) => g.attr('transform', event.transform))

    svg.call(zoom)
    zoomRef.current = { svg, zoom, W, H }

    const g = svg.append('g')

    const simulation = d3.forceSimulation(graph.nodes)
      .force('link', d3.forceLink(graph.links).id(d => d.id).distance(d => {
        if (d.type === 'finding') return 60
        if (d.type === 'host') return 90
        return 120
      }).strength(0.5))
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide(30))

    simRef.current = simulation

    // Arrow marker
    svg.append('defs').append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 18)
      .attr('refY', 0)
      .attr('markerWidth', 4)
      .attr('markerHeight', 4)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', '#475569')

    // Links
    const link = g.append('g').selectAll('line')
      .data(graph.links).join('line')
      .attr('stroke', d => d.type === 'finding' ? '#7C3AED44' : '#47556944')
      .attr('stroke-width', 1)
      .attr('marker-end', 'url(#arrow)')

    // Nodes
    const node = g.append('g').selectAll('g')
      .data(graph.nodes).join('g')
      .attr('cursor', 'pointer')
      .call(d3.drag()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart()
          d.fx = d.x; d.fy = d.y
        })
        .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0)
          d.fx = null; d.fy = null
        })
      )
      .on('click', (event, d) => {
        event.stopPropagation()
        setSelected(d)
      })

    // Node circles
    node.append('circle')
      .attr('r', d => {
        if (d.type === 'root') return 18
        if (d.type === 'subdomain') return 10
        if (d.type === 'host') return 12
        return 8
      })
      .attr('fill', d => {
        if (d.type === 'finding') return SEV_COLOR[d.severity] || SEV_COLOR.info
        return NODE_COLOR[d.type] || '#888'
      })
      .attr('fill-opacity', 0.85)
      .attr('stroke', d => {
        if (d.type === 'finding') return SEV_COLOR[d.severity] || SEV_COLOR.info
        return NODE_COLOR[d.type] || '#888'
      })
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.5)

    // Labels
    node.append('text')
      .attr('dy', d => (d.type === 'root' ? 30 : 20))
      .attr('text-anchor', 'middle')
      .attr('font-size', d => d.type === 'root' ? 11 : 9)
      .attr('fill', '#94A3B8')
      .text(d => {
        const l = d.label || ''
        return l.length > 22 ? l.slice(0, 20) + '…' : l
      })

    simulation.on('tick', () => {
      link
        .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y)
      node.attr('transform', d => `translate(${d.x},${d.y})`)
    })

    svg.on('click', () => setSelected(null))

    return () => simulation.stop()
  }, [graph])

  function handleZoom(delta) {
    if (!zoomRef.current) return
    const { svg, zoom, W, H } = zoomRef.current
    svg.transition().duration(200).call(zoom.scaleBy, delta)
  }

  function handleReset() {
    if (!zoomRef.current) return
    const { svg, zoom, W, H } = zoomRef.current
    svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(0.8))
    if (simRef.current) simRef.current.alpha(0.3).restart()
  }

  return (
    <>
      <PageHeader
        icon={Network}
        title="Attack Surface Map"
        subtitle="Grafo interativo: alvo → subdomínios → hosts → findings"
      />

      <div className="flex items-center gap-3 mb-3">
        <select
          className="input text-sm w-64"
          value={selectedTarget}
          onChange={e => setSelectedTarget(e.target.value)}
        >
          <option value="">Selecione um alvo...</option>
          {allTargetNames.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        {loading && <span className="text-xs text-slate-500">Carregando dados de recon...</span>}
        {error && <span className="text-xs text-red-400">{error}</span>}

        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => handleZoom(1.3)} className="btn-ghost p-1.5" title="Zoom in"><ZoomIn className="w-4 h-4" /></button>
          <button onClick={() => handleZoom(0.7)} className="btn-ghost p-1.5" title="Zoom out"><ZoomOut className="w-4 h-4" /></button>
          <button onClick={handleReset} className="btn-ghost p-1.5" title="Reset view"><RotateCcw className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mb-3 text-[10px] text-slate-500">
        {Object.entries(NODE_COLOR).map(([type, color]) => (
          <span key={type} className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: color }} />
            {type}
          </span>
        ))}
        {Object.entries(SEV_COLOR).filter(([s]) => s !== 'info').map(([sev, color]) => (
          <span key={sev} className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: color }} />
            {sev}
          </span>
        ))}
      </div>

      <div className="relative card border border-cyber-border overflow-hidden" style={{ height: '520px' }}>
        {graph.nodes.length === 0 && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-600 gap-2">
            <Network className="w-12 h-12 opacity-20" />
            <p className="text-sm">{selectedTarget ? 'Sem dados de recon para este alvo.' : 'Selecione um alvo acima.'}</p>
          </div>
        )}
        <svg ref={svgRef} className="w-full h-full" />

        {/* Info panel for selected node */}
        {selected && (
          <div className="absolute top-3 right-3 w-56 bg-cyber-card border border-cyber-border rounded-lg p-3 text-xs shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-slate-200 uppercase tracking-wide text-[10px]">{selected.type}</span>
              <button onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-300">✕</button>
            </div>
            <p className="text-slate-300 break-all">{selected.label}</p>
            {selected.severity && (
              <p className="mt-1" style={{ color: SEV_COLOR[selected.severity] }}>
                {selected.severity.toUpperCase()}
              </p>
            )}
            {selected.template && <p className="text-slate-500 mt-1">Template: {selected.template}</p>}
            {selected.host && <p className="text-slate-500 mt-1">Host: {selected.host}</p>}
          </div>
        )}
      </div>

      <p className="text-[10px] text-slate-600 mt-2 flex items-center gap-1">
        <Info className="w-3 h-3" />
        Arraste os nós para reorganizar. Clique para ver detalhes. O grafo usa dados de recon do backend e findings do projeto ativo.
      </p>
    </>
  )
}
