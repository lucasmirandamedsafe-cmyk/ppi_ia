export type ChartType =
  | 'bar'
  | 'bar_horizontal'
  | 'line'
  | 'multiline'
  | 'area'
  | 'pie'
  | 'scatter'
  | 'composed'
  | 'none'

export interface ChartConfig {
  type: ChartType
  title: string
  x_key: string
  y_key: string
  y_keys?: string[]
  label_key?: string
  // which dataset index this chart uses (for multi-query responses)
  dataset?: number
}

export interface AnalysisResponse {
  sql: string | string[]       // single query or array when multiple datasets
  explanation: string
  answer: string
  insights: string[]
  charts: ChartConfig[]        // always an array (0–N charts)
  followup: string[]
  data: Record<string, unknown>[][]  // array of datasets
  rowCount: number[]
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  analysis?: AnalysisResponse
  loading?: boolean
  error?: string
}

export interface ReportItem {
  id: string
  question: string
  status: 'loading' | 'ready' | 'error'
  analysis?: AnalysisResponse
  error?: string
}
