import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'PPi.ai — Análise de Saúde Pública',
  description: 'Dashboard de análise de dados de saúde pública municipal com IA',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="h-screen overflow-hidden">{children}</body>
    </html>
  )
}
