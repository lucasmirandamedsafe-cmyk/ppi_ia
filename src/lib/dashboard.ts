import { supabase } from './supabase'
import type { ChartConfig } from '@/types'

export interface DashboardChart {
  id: string
  user_id: string
  title: string
  question: string | null
  chart_config: ChartConfig
  chart_data: Record<string, unknown>[]
  insights: string[]
  position: number
  page: number
  size: 'half' | 'full'
  created_at: string
}

export async function loadCharts(userId: string): Promise<DashboardChart[]> {
  const { data, error } = await supabase
    .from('dashboard_charts')
    .select('*')
    .eq('user_id', userId)
    .order('page', { ascending: true })
    .order('position', { ascending: true })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as DashboardChart[]
}

export async function saveChart(payload: {
  user_id: string
  title: string
  question: string | null
  chart_config: ChartConfig
  chart_data: Record<string, unknown>[]
  insights: string[]
  page: number
  position?: number
}): Promise<DashboardChart> {
  const { data, error } = await supabase
    .from('dashboard_charts')
    .insert({ ...payload, size: 'half', position: payload.position ?? 0 })
    .select()
    .single()
  if (error) throw error
  return data as DashboardChart
}

export async function updateChart(id: string, updates: Partial<Pick<DashboardChart, 'page' | 'size' | 'position'>>): Promise<void> {
  const { error } = await supabase.from('dashboard_charts').update(updates).eq('id', id)
  if (error) throw error
}

export async function deleteChart(id: string): Promise<void> {
  const { error } = await supabase.from('dashboard_charts').delete().eq('id', id)
  if (error) throw error
}
