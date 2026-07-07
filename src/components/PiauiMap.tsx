'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

/* Normaliza nome p/ casar mapa (NM_MUN) × banco (end_cidade.nome) */
function norm(s: string) {
  return (s || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

interface Feature {
  properties: { NM_MUN: string; CD_MUN: string }
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] }
}
interface GeoJSON { type: string; features: Feature[] }

const W = 700
const H = 1000

/* projeção linear lon/lat → viewBox (escala uniforme, eixo Y invertido) */
function makeProjection(features: Feature[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const visit = (c: unknown) => {
    if (typeof (c as number[])[0] === 'number') {
      const [lon, lat] = c as number[]
      if (lon < minX) minX = lon; if (lon > maxX) maxX = lon
      if (lat < minY) minY = lat; if (lat > maxY) maxY = lat
    } else (c as unknown[]).forEach(visit)
  }
  features.forEach(f => visit(f.geometry.coordinates))
  const spanX = maxX - minX, spanY = maxY - minY
  const s = Math.min(W / spanX, H / spanY)
  const ox = (W - spanX * s) / 2
  const oy = (H - spanY * s) / 2
  const project = (lon: number, lat: number): [number, number] => [
    ox + (lon - minX) * s,
    oy + (maxY - lat) * s,
  ]
  return { project }
}

type Projected = { name: string; key: string; d: string; cx: number; cy: number; bbox: [number, number, number, number] }

function buildPaths(features: Feature[], project: (lon: number, lat: number) => [number, number]): Projected[] {
  return features.map(f => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const polys = f.geometry.type === 'Polygon'
      ? [f.geometry.coordinates as number[][][]]
      : (f.geometry.coordinates as number[][][][])
    let d = ''
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach(([lon, lat], i) => {
          const [x, y] = project(lon, lat)
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1)
        })
        d += 'Z'
      }
    }
    return {
      name: f.properties.NM_MUN,
      key: norm(f.properties.NM_MUN),
      d,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      bbox: [minX, minY, maxX - minX, maxY - minY],
    }
  })
}

const NAVY2 = '#1B3A6B'
const GREEN = '#10B981'

type VB = [number, number, number, number]
const FULL_VB: VB = [0, 0, W, H]

/* ajusta o bbox do município ao aspecto do viewBox, com padding */
function fitVB([bx, by, bw, bh]: [number, number, number, number]): VB {
  const aspect = W / H
  let w = bw, h = bh
  if (w / h > aspect) h = w / aspect
  else w = h * aspect
  w *= 1.7; h *= 1.7
  // não deixar zoom exagerado em municípios minúsculos
  const minW = W * 0.14, minH = H * 0.14
  if (w < minW) { w = minW; h = w / aspect }
  if (h < minH) { h = minH; w = h * aspect }
  const cx = bx + bw / 2, cy = by + bh / 2
  return [cx - w / 2, cy - h / 2, w, h]
}

/* interpola do cinza-claro até verde escuro conforme intensidade 0..1 */
function heatColor(t: number): string {
  const from = [222, 232, 226]   // #DEE8E2
  const to   = [13, 95, 60]      // #0D5F3C
  const c = from.map((f, i) => Math.round(f + (to[i] - f) * Math.max(0, Math.min(1, t))))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

export default function PiauiMap({ selectedCity, onSelectCity, heatValues }: { selectedCity?: string; onSelectCity?: (nome: string) => void; heatValues?: Record<string, number> }) {
  const [geo, setGeo] = useState<GeoJSON | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [vb, setVb] = useState<VB>(FULL_VB)
  const vbRef = useRef<VB>(FULL_VB)
  const rafRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    fetch('/pi-municipios.geojson')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setGeo(d))
      .catch(() => {})
  }, [])

  const paths = useMemo(() => {
    if (!geo) return []
    const { project } = makeProjection(geo.features)
    return buildPaths(geo.features, project)
  }, [geo])

  const selKey = selectedCity ? norm(selectedCity) : ''
  const selected = selKey ? paths.find(p => p.key === selKey) : undefined

  /* escala do mapa de calor (log-suavizada p/ realçar municípios menores) */
  const heatMax = useMemo(() => {
    if (!heatValues) return 0
    return Object.values(heatValues).reduce((m, v) => (v > m ? v : m), 0)
  }, [heatValues])

  /* anima o viewBox (zoom) do estado atual até o alvo */
  useEffect(() => {
    const target: VB = selected ? fitVB(selected.bbox) : FULL_VB
    const from = vbRef.current
    const dur = 600
    let start: number | null = null
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    const ease = (t: number) => 1 - Math.pow(1 - t, 3)
    const step = (ts: number) => {
      if (start === null) start = ts
      const t = Math.min(1, (ts - start) / dur)
      const e = ease(t)
      const cur: VB = [
        from[0] + (target[0] - from[0]) * e,
        from[1] + (target[1] - from[1]) * e,
        from[2] + (target[2] - from[2]) * e,
        from[3] + (target[3] - from[3]) * e,
      ]
      vbRef.current = cur
      setVb(cur)
      if (t < 1) rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [selected])

  return (
    <div className="relative w-full h-full overflow-hidden rounded-xl" style={{ background: '#F1F5F9' }}>
      {!geo ? (
        <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-xs">Carregando mapa…</div>
      ) : (
        <svg viewBox={vb.map(n => n.toFixed(1)).join(' ')} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <g>
            {paths.map(p => {
              const isSel = selected && p.key === selected.key
              const isHover = hovered === p.key && !isSel
              const dim = selected && !isSel
              const heatV = heatValues?.[p.key]
              const heatFill = heatMax > 0
                ? heatColor(Math.log1p(heatV ?? 0) / Math.log1p(heatMax))
                : '#B7C4D6'
              return (
                <path
                  key={p.key + p.cx}
                  d={p.d}
                  fill={isSel ? GREEN : isHover ? '#8FA3C0' : dim ? '#D7DEE8' : heatFill}
                  stroke={isSel ? '#065F46' : '#FFFFFF'}
                  strokeWidth={isSel ? 1.4 : 0.5}
                  vectorEffect="non-scaling-stroke"
                  onClick={() => onSelectCity?.(p.name)}
                  onMouseEnter={() => setHovered(p.key)}
                  onMouseLeave={() => setHovered(h => (h === p.key ? null : h))}
                  style={{ transition: 'fill .25s', cursor: onSelectCity ? 'pointer' : 'default' }}
                >
                  <title>{p.name}</title>
                </path>
              )
            })}
          </g>
        </svg>
      )}

      {/* rótulo da cidade selecionada */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center pb-2 pointer-events-none">
        {selected ? (
          <span style={{ fontSize: 12, color: NAVY2, fontWeight: 800, letterSpacing: '0.06em' }} className="uppercase">
            {selected.name}
          </span>
        ) : (
          <>
            <span style={{ fontSize: 11, color: NAVY2, fontWeight: 700, opacity: .5, letterSpacing: '0.1em' }} className="uppercase">Mapa do Piauí</span>
            <span style={{ fontSize: 9, color: '#94A3B8', marginTop: 2 }}>224 municípios</span>
          </>
        )}
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-xl"
        style={{ background: `linear-gradient(90deg, ${GREEN}, ${NAVY2})` }} />
    </div>
  )
}
