'use client'

import {
  BarChart, Bar,
  LineChart, Line,
  AreaChart, Area,
  ComposedChart,
  PieChart, Pie, Cell,
  ScatterChart, Scatter, ZAxis,
  XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { MONTH_ORDER } from '@/lib/db-schema'
import type { ChartConfig } from '@/types'

const PALETTE = [
  '#6366f1', '#10b981', '#f59e0b', '#ef4444',
  '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6',
]

const AXIS = {
  tick: { fill: '#64748b', fontSize: 11 },
  axisLine: { stroke: '#2a2d3e' },
  tickLine: false as const,
}

function fmtNum(v: number): string {
  if (Number.isInteger(v)) return v.toLocaleString('pt-BR')
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

// Custom tooltip rendered by recharts
function CustomTooltip({ active, payload, label }: {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      backgroundColor: '#11131f',
      border: '1px solid #2a2d3e',
      borderRadius: 8,
      padding: '8px 12px',
      fontSize: 12,
      color: '#f1f5f9',
      maxWidth: 260,
    }}>
      {label && <p style={{ color: '#94a3b8', marginBottom: 4, fontWeight: 500 }}>{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color ?? '#6366f1', margin: '2px 0' }}>
          {fmtNum(p.value)}
        </p>
      ))}
    </div>
  )
}

const TIP_CURSOR = { fill: '#6366f115' }
const TIP_CURSOR_LINE = { strokeDasharray: '3 3', stroke: '#2a2d3e' }

// Max rows per chart type to avoid visual overload
const MAX_ROWS: Record<string, number> = {
  bar: 20,
  bar_horizontal: 15,
  line: 60,
  multiline: 60,
  area: 60,
  pie: 8,
  scatter: 200,
  composed: 60,
}

interface Props {
  config: ChartConfig
  data: Record<string, unknown>[]
  limit?: number
}

function toNum(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'bigint') return Number(v)
  if (typeof v === 'string') return parseFloat(v.replace(',', '.')) || 0
  return 0
}

// Auto-pivot long→wide for multiline/area when x_key has duplicates
// Long:  { mes, ano, total }  →  Wide: { mes, "2024": X, "2025": Y }
function pivotIfNeeded(
  data: Record<string, unknown>[],
  xKey: string,
  yKey: string,
): { rows: Record<string, unknown>[]; seriesKeys: string[] } | null {
  const xVals = data.map((r) => String(r[xKey]))
  const hasDups = new Set(xVals).size < xVals.length

  if (!hasDups) return null

  // Find the column that differentiates duplicates (not xKey, not yKey)
  // Prefer month column when present — months are ordered specially
  const allCols = data.length > 0 ? Object.keys(data[0]) : []
  const seriesCol = allCols.find((col) => {
    if (col === xKey || col === yKey) return false
    const vals = data.map((r) => r[col])
    return new Set(vals).size > 1 && new Set(vals).size <= 15
  })

  if (!seriesCol) return null

  // Sort series values: months chronologically, everything else alphabetically
  const rawSeries = [...new Set(data.map((r) => String(r[seriesCol])))]
  const seriesValues = rawSeries.sort((a, b) => {
    const ma = MONTH_ORDER[a] ?? 0
    const mb = MONTH_ORDER[b] ?? 0
    if (ma && mb) return ma - mb
    return a.localeCompare(b)
  })

  const rowMap = new Map<string, Record<string, unknown>>()

  for (const row of data) {
    const x = String(row[xKey])
    if (!rowMap.has(x)) rowMap.set(x, { [xKey]: row[xKey] })
    const wide = rowMap.get(x)!
    wide[String(row[seriesCol])] = toNum(row[yKey])
  }

  // Sort rows: if xKey is ano, sort numerically; if xKey is mes, sort by MONTH_ORDER
  const unsorted = [...rowMap.values()]
  const sorted = unsorted.sort((a, b) => {
    const ma = MONTH_ORDER[String(a[xKey])] ?? 0
    const mb = MONTH_ORDER[String(b[xKey])] ?? 0
    if (ma && mb) return ma - mb
    return Number(a[xKey]) - Number(b[xKey])
  })

  return { rows: sorted, seriesKeys: seriesValues }
}

function prepare(
  data: Record<string, unknown>[],
  xKey: string,
  yKey: string,
  extra: string[] = [],
  type: string,
  limitOverride?: number,
) {
  const allKeys = [yKey, ...extra]

  const hasMonths = data.some((r) => MONTH_ORDER[r[xKey] as string])
  let sorted = hasMonths
    ? [...data].sort(
        (a, b) =>
          (MONTH_ORDER[a[xKey] as string] ?? 99) - (MONTH_ORDER[b[xKey] as string] ?? 99),
      )
    : data

  if (type === 'bar_horizontal') {
    sorted = [...sorted].sort((a, b) => toNum(b[yKey]) - toNum(a[yKey]))
  }

  const limit = limitOverride ?? MAX_ROWS[type] ?? 30
  sorted = sorted.slice(0, limit)

  return sorted.map((r) => {
    const out: Record<string, unknown> = { ...r }
    allKeys.forEach((k) => { out[k] = toNum(r[k]) })
    return out
  })
}

// Truncate long labels for axis display
function truncate(str: string, max = 22) {
  return str?.length > max ? str.slice(0, max) + '…' : str
}

export default function DataChart({ config, data, limit: limitProp }: Props) {
  if (!data.length || config.type === 'none') return null

  const { x_key, y_key, title, label_key } = config
  let type = config.type
  let y_keys = config.y_keys ?? []

  // Auto-pivot long→wide for line/multiline/area when data has duplicate x values
  // Also auto-upgrade `line` → `multiline` when pivot succeeds
  let rows = prepare(data, x_key, y_key, y_keys, type, limitProp)
  if (type === 'line' || type === 'multiline' || type === 'area') {
    const xVals = data.map((r) => String(r[x_key]))
    const hasDups = new Set(xVals).size < xVals.length
    if (hasDups) {
      const pivot = pivotIfNeeded(data, x_key, y_key)
      if (pivot) {
        const hasMonths = pivot.rows.some((r) => MONTH_ORDER[r[x_key] as string])
        rows = hasMonths
          ? [...pivot.rows].sort(
              (a, b) =>
                (MONTH_ORDER[a[x_key] as string] ?? 99) - (MONTH_ORDER[b[x_key] as string] ?? 99),
            )
          : pivot.rows
        y_keys = pivot.seriesKeys
        if (type === 'line') type = 'multiline'
      } else {
        // Pivot failed (too many series or no series column) — can't render meaningfully
        return (
          <div className="w-full">
            <p className="text-sm font-medium text-slate-300 mb-2">{title}</p>
            <p className="text-xs text-slate-500 bg-surface border border-border rounded-lg p-3">
              Dados com muitas dimensões para visualizar como série temporal. Use a tabela de dados brutos ou refine a consulta para um período ou conjunto menor de municípios.
            </p>
          </div>
        )
      }
    }
  }

  // For composed: remove y_keys that duplicate y_key (AI sometimes sends same column twice)
  if (type === 'composed') {
    y_keys = y_keys.filter((k) => k !== y_key)
    // If no distinct secondary series, downgrade to bar
    if (y_keys.length === 0) type = 'bar'
  }

  // For bar/bar_horizontal: include y_key as first series so grouped bars show all columns.
  // For composed/multiline/area: y_key is the primary (bar/main line), y_keys are extras.
  const isGroupedBar = (type === 'bar' || type === 'bar_horizontal') && y_keys.length > 0
  const series = isGroupedBar ? [y_key, ...y_keys] : y_keys.length > 0 ? y_keys : [y_key]

  // Guard duplicate x values only for bar types
  if (type === 'bar_horizontal' || type === 'bar') {
    const xValues = rows.map((r) => r[x_key])
    const unique = new Set(xValues)
    if (unique.size < xValues.length * 0.8) {
      return (
        <div className="w-full">
          <p className="text-sm font-medium text-slate-300 mb-2">{title}</p>
          <p className="text-xs text-slate-500 bg-surface border border-border rounded-lg p-3">
            Os dados contêm múltiplas entradas por categoria — use a tabela de dados brutos para visualizar.
          </p>
        </div>
      )
    }
  }
  const maxRows = limitProp ?? MAX_ROWS[type] ?? 30
  const clipped = data.length > maxRows

  // Dynamic height for horizontal bars
  const horizontalHeight = Math.max(240, rows.length * 32)

  // Time-series with many points: rotate ticks
  const manyPoints = ['line', 'multiline', 'area'].includes(type) && rows.length > 14
  const xInterval = manyPoints ? Math.max(0, Math.floor(rows.length / 8) - 1) : 0
  const xBottomMargin = manyPoints ? 48 : 4
  const xHeight = manyPoints ? 52 : 30
  const xAngle = manyPoints ? -40 : 0
  const xAnchor = manyPoints ? ('end' as const) : ('middle' as const)
  const lineDot = manyPoints ? false : undefined

  return (
    <div className="w-full">
      <div className="flex items-start justify-between mb-4">
        <p className="text-sm font-medium text-slate-300">{title}</p>
        {clipped && (
          <span className="text-[10px] text-slate-500 bg-surface border border-border rounded px-2 py-0.5 shrink-0 ml-3">
            top {maxRows} de {data.length}
          </span>
        )}
      </div>

      <ResponsiveContainer width="100%" height={type === 'bar_horizontal' ? horizontalHeight : 300}>
        {/* ── Barra vertical ── */}
        {type === 'bar' ? (
          <BarChart data={rows} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" vertical={false} />
            <XAxis
              dataKey={x_key}
              {...AXIS}
              tickFormatter={(v) => truncate(String(v), 14)}
            />
            <YAxis {...AXIS} tickFormatter={(v) => fmtNum(v)} />
            <Tooltip content={<CustomTooltip />} />
            {series.length > 1 && (
              <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
            )}
            {series.map((key, i) => (
              <Bar key={key} dataKey={key} fill={PALETTE[i % PALETTE.length]} radius={[4, 4, 0, 0]} maxBarSize={series.length > 1 ? 20 : 52} />
            ))}
          </BarChart>

        /* ── Barra horizontal (ranking) ── */
        ) : type === 'bar_horizontal' ? (
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" horizontal={false} />
            <XAxis type="number" {...AXIS} tickFormatter={(v) => fmtNum(v)} domain={[0, 'auto']} />
            <YAxis
              dataKey={x_key}
              type="category"
              width={150}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: '#2a2d3e' }}
              tickFormatter={(v) => truncate(String(v), 20)}
            />
            <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR} />
            {series.length > 1 && (
              <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
            )}
            {series.map((key, i) => (
              <Bar key={key} dataKey={key} fill={PALETTE[i % PALETTE.length]} radius={[0, 4, 4, 0]} maxBarSize={series.length > 1 ? 14 : 22} />
            ))}
          </BarChart>

        /* ── Linha simples ── */
        ) : type === 'line' ? (
          <LineChart data={rows} margin={{ top: 4, right: 16, bottom: xBottomMargin, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" vertical={false} />
            <XAxis dataKey={x_key} {...AXIS} interval={xInterval} angle={xAngle} textAnchor={xAnchor} height={xHeight} />
            <YAxis {...AXIS} tickFormatter={(v) => fmtNum(v)} domain={['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR_LINE} />
            <Line type="monotone" dataKey={y_key} stroke={PALETTE[0]} strokeWidth={2} dot={lineDot ?? { fill: PALETTE[0], r: 3 }} activeDot={{ r: 5 }} />
          </LineChart>

        /* ── Múltiplas linhas ── */
        ) : type === 'multiline' ? (
          <LineChart data={rows} margin={{ top: 4, right: 16, bottom: xBottomMargin, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" vertical={false} />
            <XAxis dataKey={x_key} {...AXIS} interval={xInterval} angle={xAngle} textAnchor={xAnchor} height={xHeight} />
            <YAxis {...AXIS} tickFormatter={(v) => fmtNum(v)} domain={['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR_LINE} />
            <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
            {series.map((key, i) => (
              <Line key={key} type="monotone" dataKey={key} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={lineDot ?? { fill: PALETTE[i % PALETTE.length], r: 3 }} activeDot={{ r: 5 }} />
            ))}
          </LineChart>

        /* ── Área ── */
        ) : type === 'area' ? (
          <AreaChart data={rows} margin={{ top: 4, right: 16, bottom: xBottomMargin, left: 0 }}>
            <defs>
              {series.map((key, i) => (
                <linearGradient key={key} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={PALETTE[i]} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={PALETTE[i]} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" vertical={false} />
            <XAxis dataKey={x_key} {...AXIS} interval={xInterval} angle={xAngle} textAnchor={xAnchor} height={xHeight} />
            <YAxis {...AXIS} tickFormatter={(v) => fmtNum(v)} domain={['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR_LINE} />
            {series.length > 1 && <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />}
            {series.map((key, i) => (
              <Area key={key} type="monotone" dataKey={key} stroke={PALETTE[i]} strokeWidth={2} fill={`url(#grad-${i})`} />
            ))}
          </AreaChart>

        /* ── Pizza ── */
        ) : type === 'pie' ? (
          <PieChart>
            <Pie
              data={rows}
              dataKey={y_key}
              nameKey={label_key ?? x_key}
              cx="50%"
              cy="50%"
              outerRadius={110}
              innerRadius={44}
              paddingAngle={2}
              label={({ percent }) => (percent > 0.04 ? `${(percent * 100).toFixed(0)}%` : '')}
              labelLine={false}
            >
              {rows.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="transparent" />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
            <Legend
              layout="vertical"
              align="right"
              verticalAlign="middle"
              formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>}
            />
          </PieChart>

        /* ── Dispersão ── */
        ) : type === 'scatter' ? (
          <ScatterChart margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" />
            <XAxis dataKey={x_key} name={x_key} {...AXIS} />
            <YAxis dataKey={y_key} name={y_key} {...AXIS} />
            <ZAxis range={[40, 40]} />
            <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR_LINE} />
            <Scatter data={rows} fill={PALETTE[0]} opacity={0.75} />
          </ScatterChart>

        /* ── Composto (barra + linha, horizontal ou vertical) ── */
        ) : type === 'composed' ? (() => {
          // Detect if x values are categorical strings (municipalities) → vertical layout
          const isVertical = rows.length > 0 && typeof rows[0][x_key] === 'string'
            && !MONTH_ORDER[rows[0][x_key] as string]
            && isNaN(Number(rows[0][x_key]))

          if (isVertical) {
            // Categorical axis: grouped horizontal bars are clearer than bar+line with dual axes
            const allKeys = [y_key, ...y_keys]
            return (
              <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 32, bottom: 4, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" horizontal={false} />
                <XAxis type="number" {...AXIS} tickFormatter={fmtNum} />
                <YAxis
                  dataKey={x_key}
                  type="category"
                  width={150}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#2a2d3e' }}
                  tickFormatter={(v) => truncate(String(v), 20)}
                />
                <Tooltip content={<CustomTooltip />} cursor={TIP_CURSOR} />
                <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
                {allKeys.map((key, i) => (
                  <Bar key={key} dataKey={key} fill={PALETTE[i % PALETTE.length]} radius={[0, 4, 4, 0]} maxBarSize={allKeys.length > 1 ? 14 : 22} />
                ))}
              </BarChart>
            )
          }

          const lineKeys = y_keys.length > 0 ? y_keys : []
          return (
          <ComposedChart data={rows} margin={{ top: 4, right: 48, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3e" vertical={false} />
            <XAxis dataKey={x_key} {...AXIS} />
            <YAxis yAxisId="left" {...AXIS} tickFormatter={fmtNum} />
            {lineKeys.length > 0 && (
              <YAxis yAxisId="right" orientation="right" {...AXIS} tickFormatter={fmtNum} />
            )}
            <Tooltip content={<CustomTooltip />} />
            <Legend formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>} />
            <Bar yAxisId="left" dataKey={y_key} fill={PALETTE[0]} radius={[4, 4, 0, 0]} maxBarSize={48} opacity={0.85} />
            {lineKeys.map((key, i) => (
              <Line
                key={key}
                yAxisId="right"
                type="monotone"
                dataKey={key}
                stroke={PALETTE[i + 1]}
                strokeWidth={2.5}
                dot={{ fill: PALETTE[i + 1], r: 3 }}
              />
            ))}
          </ComposedChart>
          )
        })()

        : (
          <BarChart data={rows}>
            <Bar dataKey={y_key} fill={PALETTE[0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
