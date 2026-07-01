'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Printer, Pencil, Check, Download } from 'lucide-react'

interface Props {
  open: boolean
  loading: boolean
  html: string | null
  municipio: string | null
  error: string | null
  onClose: () => void
}

/* ── Ícone PPi inline (6 elementos coloridos) ── */
function PpiIcon({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size * (331.5 / 218.67)} viewBox="0 0 218.67 331.5" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* mão roxa */}
      <path fill="#9d4cb3" d="M61.62,240.26c-3.9-.34-5.01,3.05-5.69,6.21-.73,3.37-.83,6.86-1.31,10.27-.27,1.95-.75,3.86-1.02,5.81-.74,5.38.27,11.07-.24,16.46-.26,2.74-2.46,3.1-3.49.52-1.46-3.63-2.15-8.12-3.14-11.93-.41-1.59-1.02-3.12-1.35-4.73-.78-3.75-.09-8.63-2.08-12.02-1.94-3.32-5.41-1.46-6.55,1.39-1.37,3.41.51,10.26.94,14.02.16,1.45.19,2.91.39,4.36.68,4.82,2.14,9.09,2.29,14.11.14,4.53-.04,9.48-1.39,13.82-.3.96-.5,2-1.76,1.87-1.95-.2-5.42-4.75-6.82-6.23-3.65-3.86-8.17-6.59-13.7-5.47-2.49.51-4.34,2.34-3.17,4.97.88,1.97,3.11,3.06,4.76,4.29,1.42,1.06,2.53,2.28,3.83,3.44,1.93,1.71,3.93,3.24,5.72,5.12,2.5,2.64,5.16,5.54,7.49,8.31,4.38,5.22,7.15,11,13.7,13.97,4.92,2.23,13.99,3.59,19.15,1.96,5.37-1.7,7.56-6.67,9.37-11.56,2.71-7.34,4.94-15.38,5.92-23.16.23-1.79.22-3.63.71-5.37.83-2.93,2.64-5.56,3.83-8.33.91-2.11,1.56-4.36,2.29-6.54,1.12-3.34,4.24-10.92.27-13.33-3.67-2.23-5.55,2.39-6.38,5.15-.76,2.54-.96,5.15-1.83,7.66-.77,2.22-1.91,4.77-3.03,6.84-.99,1.83-2.84,5.51-5.36,3.55-2.32-1.81-.61-5.17-.17-7.52,1.01-5.35,1.51-10.77,2.33-16.14.53-3.49,2.84-10.36,1.29-13.48-1.08-2.19-4.66-3.08-6.34-1.07-2.89,3.45-2.39,12.01-3.38,16.43-.63,2.85-1.33,5.17-1.73,8.13s-.48,6.59-1.23,9.23c-.22.79-.76,1.29-1.63,1.18-1.09-.14-1.11-1.01-1.09-1.89.08-3.25.69-6.75.97-10.01.26-3.08.28-5.83.22-8.9-.04-2.02-.16-3.96.18-5.98.58-3.39,2.91-10.73,1.36-13.75-.58-1.14-1.97-1.56-3.16-1.66h.03Z"/>
      {/* mão amarela */}
      <path fill="#f7b71b" d="M25.72,220.65c1.09,2.33,3.39,1.85,5.41,1.21,2.16-.69,4.18-1.78,6.28-2.63,1.2-.48,2.45-.84,3.65-1.33,3.31-1.34,6.22-3.78,9.46-5.27,1.65-.76,2.57.38,1.44,1.82-1.59,2.02-3.92,3.89-5.77,5.7-.77.75-1.45,1.61-2.25,2.32-1.88,1.68-4.89,2.89-6.17,5.13s.95,3.56,2.94,3.28c2.39-.34,5.68-3.66,7.68-5.14.77-.57,1.6-1.06,2.35-1.65,2.52-1.97,4.48-4.2,7.29-5.94,2.54-1.57,5.42-3.09,8.34-3.74.65-.15,1.3-.37,1.65.39.53,1.18-.93,4.65-1.31,5.94-1,3.34-1.08,6.82,1.38,9.61,1.11,1.25,2.76,1.71,3.88.17.83-1.15.72-2.78.88-4.12.14-1.15.47-2.19.7-3.31.34-1.66.55-3.3,1.04-4.94.68-2.29,1.46-4.76,2.28-7,1.53-4.21,3.93-7.69,3.47-12.4-.34-3.53-2.55-9.15-5.17-11.56s-6.29-2.12-9.66-1.55c-5.07.86-10.39,2.23-15.15,4.23-1.1.46-2.14,1.07-3.3,1.36-1.94.49-4.03.32-6.01.55-1.5.17-3,.55-4.48.85-2.27.46-7.62,1.17-7.69,4.22-.07,2.83,3.18,2.38,5.03,1.94,1.7-.4,3.25-1.14,4.97-1.47,1.52-.29,3.35-.47,4.89-.52,1.37-.04,4.08-.19,3.78,1.89-.27,1.91-2.74,2.04-4.23,2.56-3.38,1.18-6.63,2.67-9.97,3.97-2.17.84-6.84,1.78-8.11,3.69-.89,1.33-.23,3.67,1.47,3.97,2.91.52,7.63-2.58,10.48-3.47,1.83-.57,3.39-.94,5.21-1.68,1.73-.7,3.92-1.89,5.67-2.33.52-.13.98,0,1.21.54.28.67-.21.96-.72,1.24-1.88,1.02-4.07,1.82-6.03,2.74-1.84.86-3.41,1.75-5.15,2.8-1.14.68-2.2,1.39-3.47,1.86-2.12.78-7.07,1.86-8.29,3.74-.46.71-.24,1.63.09,2.35v-.02Z"/>
      {/* mão laranja */}
      <path fill="#f26b00" d="M31.13,226.21c1.58,1.07.96,2.69.25,4.09-.76,1.5-1.79,2.85-2.65,4.28-.49.82-.9,1.69-1.4,2.51-1.37,2.26-3.49,4.1-4.96,6.3-.74,1.12-.02,1.92,1.16,1.27,1.66-.93,3.3-2.41,4.84-3.55.64-.47,1.34-.87,1.96-1.37,1.44-1.18,2.68-3.23,4.47-3.91,1.75-.66,2.49,1.11,2.05,2.53-.53,1.71-3.34,3.72-4.65,5.01-.51.5-.96,1.04-1.48,1.53-1.74,1.61-3.59,2.78-5.19,4.63-1.44,1.67-2.89,3.6-3.71,5.66-.18.46-.43.91.09,1.25.8.52,3.51-.13,4.49-.27,2.56-.34,5.11.01,6.86,2.13.79.96.92,2.22-.33,2.85-.94.48-2.12.2-3.12.16-.86-.04-1.66.09-2.5.12-1.25.05-2.48.02-3.73.18-1.75.23-3.65.51-5.38.85-3.26.63-6.08,1.97-9.47,1.08-2.54-.67-6.39-2.93-7.84-5.13-1.51-2.29-.82-4.84,0-7.24,1.22-3.61,2.85-7.33,4.86-10.58.46-.75,1.03-1.44,1.38-2.25.58-1.36.71-2.91,1.11-4.33.3-1.08.75-2.13,1.14-3.18.6-1.61,1.75-5.43,3.98-5.12,2.07.28,1.37,2.61.83,3.9-.49,1.19-1.21,2.24-1.66,3.46-.39,1.08-.74,2.39-.95,3.52-.19.99-.62,2.96.94,2.99,1.43.03,1.82-1.77,2.37-2.79,1.26-2.33,2.73-4.54,4.07-6.82.87-1.48,2.1-4.79,3.65-5.49,1.08-.5,2.71.26,2.73,1.54.04,2.19-2.78,5.28-3.76,7.25-.63,1.27-1.08,2.36-1.84,3.61s-1.84,2.64-2.36,3.87c-.16.37-.11.72.25.94.45.28.73-.04.99-.38.96-1.25,1.81-2.76,2.7-4.08.84-1.24,1.68-2.29,2.65-3.43.63-.75,1.28-1.45,1.76-2.32.82-1.46,2.19-4.95,3.7-5.62.57-.25,1.22,0,1.71.34h0Z"/>
      {/* folha verde */}
      <path fill="#10956d" d="M132.4,44.13c-2.94,2.05-1.72,5.08-.35,7.7,1.47,2.79,3.44,5.3,5.11,7.97.95,1.53,1.74,3.15,2.7,4.67,2.64,4.21,6.68,7.61,9.49,11.69,1.43,2.08.09,3.62-2.14,2.41-3.15-1.7-6.27-4.43-9.2-6.53-1.22-.87-2.55-1.6-3.73-2.53-2.75-2.17-5.13-6-8.51-7.22-3.31-1.19-4.65,2.15-3.78,4.82,1.04,3.19,6.38,6.9,8.88,9.29.97.92,1.84,1.93,2.83,2.83,3.31,2.98,6.83,5.12,9.89,8.56,2.76,3.1,5.53,6.67,7.13,10.52.36.85.83,1.7-.14,2.35-1.49,1-6.59-.15-8.45-.37-4.82-.57-9.6.17-12.83,4.21-1.45,1.82-1.67,4.19.7,5.35,1.77.87,3.98.32,5.86.22,1.61-.09,3.12.12,4.71.16,2.36.07,4.66-.04,7.01.24,3.3.38,6.87.86,10.14,1.44,6.14,1.09,11.47,3.53,17.82,1.77,4.76-1.32,11.93-5.69,14.59-9.86,2.66-4.17,1.39-9.12-.21-13.61-2.4-6.74-5.56-13.7-9.43-19.73-.89-1.39-1.98-2.68-2.65-4.19-1.14-2.54-1.41-5.45-2.2-8.1-.6-2.01-1.47-3.98-2.24-5.93-1.18-3-3.44-10.15-7.63-9.52-3.89.59-2.5,4.93-1.45,7.36.96,2.23,2.34,4.18,3.21,6.45.76,2.01,1.46,4.47,1.89,6.58.38,1.86,1.24,5.54-1.68,5.64-2.69.09-3.46-3.27-4.53-5.18-2.43-4.35-5.26-8.44-7.83-12.7-1.67-2.76-4.09-8.93-7.01-10.22-2.04-.9-5.08.57-5.08,2.97,0,4.12,5.37,9.83,7.27,13.52,1.23,2.37,2.1,4.41,3.56,6.73,1.38,2.2,3.53,4.91,4.55,7.2.31.69.23,1.35-.45,1.78-.84.54-1.37-.06-1.87-.69-1.85-2.33-3.48-5.14-5.2-7.6-1.62-2.31-3.22-4.25-5.07-6.38-1.21-1.39-2.44-2.68-3.38-4.3-1.58-2.72-4.25-9.24-7.11-10.45-1.08-.45-2.29.06-3.19.69h0Z"/>
      {/* flor rosa */}
      <path fill="#ed4da3" d="M174.68.04c-1.75-.15-2.25,1.37-2.56,2.79-.33,1.51-.37,3.08-.59,4.61-.12.87-.34,1.74-.46,2.61-.33,2.42.12,4.97-.11,7.39-.11,1.23-1.1,1.39-1.57.23-.65-1.63-.97-3.64-1.41-5.36-.18-.71-.46-1.4-.61-2.12-.35-1.68-.04-3.87-.93-5.4s-2.43-.65-2.94.62c-.61,1.53.23,4.61.42,6.29.07.65.08,1.31.18,1.96.31,2.16.96,4.08,1.03,6.33.06,2.04-.02,4.26-.63,6.21-.13.43-.22.9-.79.84-.88-.09-2.43-2.13-3.06-2.8-1.64-1.73-3.67-2.96-6.15-2.45-1.12.23-1.95,1.05-1.42,2.23.39.88,1.4,1.38,2.14,1.93.64.47,1.14,1.03,1.72,1.54.87.77,1.77,1.45,2.57,2.3,1.12,1.18,2.31,2.49,3.36,3.73,1.97,2.34,3.21,4.94,6.15,6.27,2.21,1,6.28,1.61,8.6.88s3.4-3,4.21-5.19c1.22-3.29,2.22-6.91,2.66-10.4.1-.8.1-1.63.32-2.41.37-1.32,1.18-2.5,1.72-3.74.41-.95.7-1.96,1.03-2.94.5-1.5,1.9-4.91.12-5.99-1.65-1-2.49,1.07-2.86,2.31-.34,1.14-.43,2.31-.82,3.44-.35,1-.86,2.14-1.36,3.07-.44.82-1.28,2.48-2.41,1.59-1.04-.81-.27-2.32-.08-3.38.45-2.4.68-4.83,1.05-7.25.24-1.57,1.27-4.65.58-6.05-.49-.98-2.09-1.38-2.85-.48-1.3,1.55-1.07,5.39-1.52,7.38-.28,1.28-.6,2.32-.78,3.65s-.22,2.96-.55,4.14c-.1.35-.34.58-.73.53-.49-.06-.5-.46-.49-.85.04-1.46.31-3.03.43-4.5.12-1.38.13-2.62.1-4-.02-.91-.07-1.78.08-2.68.26-1.52,1.31-4.82.61-6.17-.26-.51-.88-.7-1.42-.75l.02.04Z"/>
      {/* figura navy */}
      <path fill="#18406e" d="M166.78,119.14c-6.09-.96-8.2,4.25-9.62,9.12-1.51,5.21-2.05,10.68-3.17,15.98-.64,3.03-1.6,5.99-2.23,9.01-1.75,8.37-.79,17.41-2.17,25.81-.7,4.28-4.19,4.6-5.53.44-1.89-5.86-2.49-12.98-3.62-19.07-.47-2.53-1.25-5.02-1.61-7.58-.82-5.97.8-13.56-1.95-19.1-2.68-5.42-8.33-2.87-10.44,1.47-2.52,5.2-.32,16.16-.06,22.11.1,2.29-.02,4.59.14,6.88.55,7.64,2.36,14.5,2.06,22.4-.28,7.14-1.09,14.87-3.7,21.55-.58,1.48-1,3.09-2.97,2.75-3.04-.53-7.99-8.05-10.03-10.53-5.3-6.45-12.1-11.24-20.92-10.08-3.97.52-7.07,3.2-5.51,7.46,1.16,3.19,4.55,5.15,7.01,7.26,2.11,1.81,3.72,3.86,5.64,5.82,2.84,2.89,5.82,5.51,8.42,8.66,3.64,4.41,7.49,9.25,10.85,13.87,6.31,8.67,10.02,18.06,19.99,23.44,7.48,4.03,21.57,7.16,29.85,5.17,8.62-2.08,12.6-9.65,15.97-17.12,5.06-11.22,9.44-23.61,11.83-35.71.55-2.79.75-5.68,1.71-8.35,1.62-4.51,4.74-8.44,6.93-12.67,1.66-3.21,2.92-6.68,4.3-10.02,2.12-5.12,7.84-16.69,1.89-20.9-5.52-3.9-8.98,3.14-10.57,7.39-1.47,3.9-2.07,7.97-3.72,11.83-1.45,3.4-3.52,7.28-5.51,10.4-1.75,2.76-5.06,8.35-8.8,4.99-3.44-3.09-.39-8.18.56-11.82,2.17-8.29,3.55-16.74,5.43-25.09,1.22-5.42,5.58-15.95,3.5-21.03-1.46-3.55-6.97-5.35-9.84-2.37-4.92,5.09-5.07,18.6-7.1,25.43-1.3,4.4-2.65,7.98-3.61,12.58s-1.48,10.29-2.95,14.35c-.44,1.22-1.33,1.94-2.68,1.67-1.69-.34-1.63-1.71-1.5-3.08.48-5.09,1.82-10.52,2.61-15.62.75-4.8,1.08-9.12,1.32-13.95.16-3.17.18-6.23.94-9.36,1.29-5.26,5.75-16.52,3.64-21.44-.79-1.85-2.92-2.66-4.78-2.95h0Z"/>
      <path fill="#9d4cb3" d="M134.07,274.78c2.67-1.09,2.72-4.88.06-5.99-3.56-1.48-7.16-3.75-10.54-7.13-14.98-14.98-20.85-26.52-28.35-35.84-7.49-9.31-12.15-6.48-11.34,9.72.68,13.59,9.77,15.64,16.63,25.28,1.14,1.6,2.67,2.89,4.45,3.75l21.97,10.62c1.77.86,3.82.92,5.65.18l1.48-.6h0Z"/>
    </svg>
  )
}

/* Paleta alinhada ao design system da plataforma (cores por domínio das abas) */
const NAVY = '#1B3A6B'
const ACCENT = '#2DBE7A'
const ETAPAS = [
  { label: 'Coletando dados demográficos',    color: '#7C3AED' },
  { label: 'Analisando indicadores de saúde', color: '#D97706' },
  { label: 'Processando dados de nutrição',   color: '#F97316' },
  { label: 'Avaliando métricas de educação',  color: '#059669' },
  { label: 'Verificando parentalidade',       color: '#1E293B' },
  { label: 'Calculando mortalidade infantil', color: '#1B3A6B' },
  { label: 'Sintetizando o relatório com IA', color: '#2DBE7A' },
]

function LoadingScreen({ municipio }: { municipio: string | null }) {
  const [etapa, setEtapa] = useState(0)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const iv = setInterval(() => {
      setVisible(false)
      setTimeout(() => {
        setEtapa(e => (e + 1) % ETAPAS.length)
        setVisible(true)
      }, 350)
    }, 2200)
    return () => clearInterval(iv)
  }, [])

  const atual = ETAPAS[etapa]

  return (
    <div className="h-full w-full flex flex-col items-center justify-center relative overflow-hidden select-none"
      style={{ background: '#f5f8ff' }}>

      {/* grade navy sutil — mesma textura do painel */}
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage: 'linear-gradient(to right, rgba(27,58,107,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(27,58,107,0.04) 1px, transparent 1px)',
        backgroundSize: '44px 44px',
        maskImage: 'radial-gradient(ellipse 110% 90% at 50% 30%, black, transparent 75%)',
        WebkitMaskImage: 'radial-gradient(ellipse 110% 90% at 50% 30%, black, transparent 75%)',
      }} />

      {/* card branco central — rounded-2xl + shadow, como os painéis */}
      <div className="relative bg-white rounded-2xl flex flex-col items-center"
        style={{ zIndex: 2, padding: '40px 48px 36px', border: '1px solid #d0daf0', boxShadow: '0 12px 40px -16px rgba(27,58,107,0.28)', width: 420, maxWidth: '90vw' }}>

        {/* ícone com anel girando */}
        <div style={{ position: 'relative', width: 116, height: 116, display: 'grid', placeItems: 'center' }}>
          <svg width={116} height={116} viewBox="0 0 116 116" style={{ position: 'absolute', inset: 0 }}>
            <circle cx="58" cy="58" r="54" fill="none" stroke="#eef2fa" strokeWidth="4" />
            <circle
              cx="58" cy="58" r="54" fill="none"
              stroke={atual.color} strokeWidth="4" strokeLinecap="round"
              strokeDasharray="78 261"
              style={{ transition: 'stroke 0.8s ease', transformOrigin: '58px 58px', animation: 'ppiSpin 2.2s linear infinite' }}
            />
          </svg>
          <div style={{
            position: 'absolute', width: 82, height: 82, borderRadius: '50%',
            background: `${atual.color}10`, transition: 'background 0.8s ease', animation: 'ppiPulse 3s ease-in-out infinite',
          }} />
          <div style={{ position: 'relative', zIndex: 2, animation: 'ppiFloat 4s ease-in-out infinite' }}>
            <PpiIcon size={44} />
          </div>
        </div>

        {/* eyebrow + título no estilo do painel (Barlow Condensed, uppercase) */}
        <span style={{
          marginTop: 26, fontSize: 12, fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase',
          color: ACCENT, fontFamily: "'Barlow Condensed','Barlow',sans-serif",
        }}>
          Relatório IA
        </span>
        <h2 style={{
          marginTop: 4, fontSize: '1.6rem', fontWeight: 900, letterSpacing: '0.1em', textTransform: 'uppercase',
          color: NAVY, fontFamily: "'Barlow Condensed','Barlow',sans-serif", lineHeight: 1,
        }}>
          Gerando relatório
        </h2>
        {municipio && (
          <span style={{
            marginTop: 8, fontSize: 13, fontWeight: 600, letterSpacing: '0.04em',
            color: '#64748b', fontFamily: "'Barlow','Inter',sans-serif",
          }}>
            {municipio}
          </span>
        )}

        {/* estado atual */}
        <div style={{ marginTop: 26, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 9,
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(6px)',
            transition: 'opacity 0.35s ease, transform 0.35s ease',
          }}>
            <span style={{
              width: 7, height: 7, borderRadius: '50%',
              background: atual.color, flexShrink: 0,
              animation: 'ppiBlink 1.4s ease-in-out infinite',
            }} />
            <span style={{
              fontSize: 14, fontWeight: 600, color: '#1e293b',
              fontFamily: "'Barlow','Inter',sans-serif",
            }}>
              {atual.label}
            </span>
          </div>

          {/* barra de progresso */}
          <div style={{ width: '100%', height: 4, background: '#eef2fa', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{
              height: '100%', background: atual.color, borderRadius: 4,
              animation: 'ppiBar 2.2s ease-in-out infinite', transition: 'background 0.8s ease',
            }} />
          </div>

          {/* dots de etapa */}
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            {ETAPAS.map((e, i) => (
              <span key={i} style={{
                width: i === etapa ? 20 : 6, height: 6, borderRadius: 3,
                background: i === etapa ? e.color : '#d0daf0',
                transition: 'all 0.4s ease',
              }} />
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes ppiSpin { to { transform: rotate(360deg) } }
        @keyframes ppiPulse {
          0%,100% { transform: scale(1); opacity:.7 }
          50%      { transform: scale(1.08); opacity:1 }
        }
        @keyframes ppiFloat {
          0%,100% { transform: translateY(0px) }
          50%      { transform: translateY(-5px) }
        }
        @keyframes ppiBlink {
          0%,100% { opacity:1 }
          50%      { opacity:.35 }
        }
        @keyframes ppiBar {
          0%   { width:0%; margin-left:0 }
          60%  { width:100%; margin-left:0 }
          100% { width:0%; margin-left:100% }
        }
      `}</style>
    </div>
  )
}

export default function RelatorioIAModal({ open, loading, html, municipio, error, onClose }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [editing, setEditing] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // novo relatório / fechamento → reinicia o modo de edição
  useEffect(() => { setEditing(false) }, [html, open])

  if (!open) return null

  const toggleEdit = () => {
    const next = !editing
    setEditing(next)
    iframeRef.current?.contentWindow?.postMessage({ type: 'ppi-edit', on: next }, '*')
  }

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    // garante que os contornos de edição não saiam no PDF
    if (editing) { setEditing(false); win.postMessage({ type: 'ppi-edit', on: false }, '*') }
    win.focus(); win.print()
  }

  const handleExportPdf = async () => {
    if (exporting) return
    // desliga o modo de edição para não capturar contornos
    if (editing) { setEditing(false); iframeRef.current?.contentWindow?.postMessage({ type: 'ppi-edit', on: false }, '*') }
    setExporting(true)
    try {
      // usa o DOM atual do iframe (inclui edições inline); fallback para o html original
      const doc = iframeRef.current?.contentDocument
      const current = doc?.documentElement?.outerHTML
      const payload = current ? `<!DOCTYPE html>${current}` : html
      const res = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: payload, filename: (municipio || 'relatorio').toLowerCase().replace(/\s+/g, '-') }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(d.error || 'Não foi possível gerar o PDF. Use "Imprimir / Salvar PDF".')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(municipio || 'relatorio').toLowerCase().replace(/\s+/g, '-')}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch {
      alert('Falha ao gerar o PDF. Use "Imprimir / Salvar PDF".')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: 'rgba(13,31,60,.55)', backdropFilter: 'blur(2px)' }}>
      {/* barra de ações */}
      <div className="shrink-0 flex items-center justify-between px-5 py-3 bg-card border-b border-border">
        <div className="flex items-center gap-2">
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em' }} className="uppercase text-navy">
            Relatório IA
          </span>
          {municipio && !loading && (
            <span className="text-slate-400" style={{ fontSize: 12 }}>· {municipio}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {editing && (
            <span className="text-slate-400 hidden sm:inline" style={{ fontSize: 11 }}>
              Clique nos apontamentos para editar
            </span>
          )}
          {html && !loading && (
            <button
              onClick={toggleEdit}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors border"
              style={editing
                ? { background: '#2DBE7A', borderColor: '#2DBE7A', color: '#fff', fontSize: 12, fontWeight: 700 }
                : { background: 'rgba(45,190,122,.10)', borderColor: 'rgba(45,190,122,.4)', color: '#10956d', fontSize: 12, fontWeight: 700 }}
            >
              {editing
                ? <><Check className="w-3.5 h-3.5" /> Concluir edição</>
                : <><Pencil className="w-3.5 h-3.5" /> Editar</>}
            </button>
          )}
          {html && !loading && (
            <button
              onClick={handleExportPdf}
              disabled={exporting}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors disabled:opacity-60"
              style={{ background: '#2DBE7A', fontSize: 12, fontWeight: 700 }}
            >
              {exporting
                ? <><span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Gerando PDF…</>
                : <><Download className="w-3.5 h-3.5" /> Baixar PDF (A4)</>}
            </button>
          )}
          {html && !loading && (
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white transition-colors"
              style={{ background: '#1B3A6B', fontSize: 12, fontWeight: 700 }}
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir / Salvar PDF
            </button>
          )}
          <button
            onClick={onClose}
            className="flex items-center justify-center rounded-lg border border-border bg-surface text-slate-500 hover:text-slate-700 transition-colors"
            style={{ width: 32, height: 32 }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* conteúdo */}
      <div className="flex-1 min-h-0 overflow-auto" style={{ background: '#dde1e8' }}>
        {loading ? (
          <LoadingScreen municipio={municipio} />
        ) : error ? (
          <div className="h-full flex items-center justify-center px-6" style={{ background: '#f5f8ff' }}>
            <div className="bg-white rounded-2xl flex flex-col items-center text-center"
              style={{ padding: '36px 44px', border: '1px solid #d0daf0', boxShadow: '0 12px 40px -16px rgba(27,58,107,0.28)', maxWidth: 440 }}>
              <div style={{
                display: 'grid', placeItems: 'center', width: 56, height: 56, borderRadius: '50%',
                background: '#fde2ee', color: '#e8197e', fontSize: 28, fontWeight: 900,
              }}>!</div>
              <span style={{
                marginTop: 16, fontSize: '1.3rem', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase',
                color: NAVY, fontFamily: "'Barlow Condensed','Barlow',sans-serif",
              }}>
                Não foi possível gerar o relatório
              </span>
              <span style={{ marginTop: 8, fontSize: 13, color: '#64748b', fontFamily: "'Barlow','Inter',sans-serif" }}>{error}</span>
            </div>
          </div>
        ) : html ? (
          <iframe
            ref={iframeRef}
            srcDoc={html}
            title="Relatório"
            className="w-full h-full"
            style={{ border: 'none', background: '#dde1e8' }}
          />
        ) : null}
      </div>
    </div>
  )
}
