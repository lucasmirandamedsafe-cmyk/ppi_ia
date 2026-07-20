/**
 * Geração de apresentação .pptx — RELATÓRIO DE EDUCAÇÃO · Piauí Primeira Infância.
 *
 * Fiel à identidade visual do presentationTemplate.ts (navy + faixa 6-cores,
 * Trebuchet MS, cards/seções com acento por seção), mas com foco em GRÁFICOS
 * (o contrato do relatório de educação pede "apenas gráficos", sem KPI cards).
 *
 * Cada seção tem um bloco de APONTAMENTOS: texto analítico editável pelo usuário.
 * NUNCA rotular esse texto como "gerado por IA" em qualquer lugar visível.
 *
 * ⚠️ Arquivo AUTÔNOMO por design: replica os tokens/helpers de
 * presentationTemplate.ts (que NÃO deve ser editado). Precedente: o próprio
 * presentationTemplate.ts já mantém variantes Ce/PI com helpers espelhados.
 */

import pptxgen from 'pptxgenjs'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { EducacaoReportData, MatriculaBreakdownRow } from '@/lib/reportEducacaoData'

export type { EducacaoReportData }

/* ═══════════════════════════════════════════════════════════════════════════
   HELPERS DE FORMATAÇÃO
   ═══════════════════════════════════════════════════════════════════════════ */

const fmt = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const pct = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',') + '%'

/* ═══════════════════════════════════════════════════════════════════════════
   DESIGN TOKENS — espelham o :root do relatório (paleta Piauí Primeira Infância)
   ═══════════════════════════════════════════════════════════════════════════ */

const NAVY       = '18406E'
const NAVY2      = '142D4D'
const NAVY_SOFT  = '1D4A7E'
const NAVY_DEEP  = '0C2342'
const GREEN      = '10956D'
const GREEN2     = '0B7757'
const GREEN_BG   = 'E6F4EE'
const YELLOW     = 'F0A92E'
const YELLOW_BG  = 'FDF4DF'
const GOLD       = 'CAA24A'
const PURPLE     = '9D4CB3'
const PINK       = 'ED4DA3'
const ORANGE     = 'E8650A'
const TEAL       = '1F7A8C'
const BLUE       = '18406E'
const BLUE_BG    = 'EEF3FB'
const INK        = '14233C'
const MUTED      = '5D6B7E'
const PAPER      = 'FAF8F3'
const SURFACE    = 'FFFFFF'
const LINE       = 'E8E3D8'
const LINE2      = 'EFEBE2'

const WHITE       = 'FFFFFF'
const WHITE_90    = 'ECEFF3'
const WHITE_78    = 'C7D0DB'
const WHITE_70    = 'B3BECC'
const WHITE_55    = '93A2B3'

/* acento por seção (5 seções do relatório de educação) */
const SEC_ACCENT = {
  criancas:   PURPLE,   // 1 · Crianças 0-6
  matricula:  GREEN,    // 2 · Matrícula
  frequencia: TEAL,     // 3 · Frequência
  avaliacoes: ORANGE,   // 4 · Avaliações (BNCC)
  ppaic:      PINK,      // 5 · PPAIC (leitura)
} as const

/* faixa de marca 6-cores (.brand-strip do PDF) */
const STRIP6: [number, number, string][] = [
  [0, 0.18, NAVY], [0.18, 0.38, GREEN], [0.38, 0.54, YELLOW],
  [0.54, 0.70, PURPLE], [0.70, 0.85, PINK], [0.85, 1, ORANGE],
]

const FONT_TITLE = 'Trebuchet MS'
const FONT_BODY  = 'Trebuchet MS'
const PW = 13.33
const PH = 7.5
const MX = 0.75
const CW = PW - MX * 2

const BRAND = 'Piauí Primeira Infância'
const PI_LOGO_HOR_BRANCA = 'Logo Piauí Primeira Infância 2/PNG/PPI_Logo_Hor_Branca.png' // 1080×312
const PI_ICONE_BRANCO    = 'Logo Piauí Primeira Infância 2/PNG/PPI_Icone_Branco.png'    // 1080×1638
const PACTO_LOGO_BRANCO  = 'Logo-Pacto-pelas-Criancas_branco.png'                        // selo do Pacto (branco)

const fmtLoc = (d: EducacaoReportData) => (d.escopo === 'estadual' ? 'Piauí' : d.municipio)

/* ── gradient helpers (pptxgenjs não tem fill gradient nativo) ── */
const hexToRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
]
const rgbToHex = (r: number[]) => r.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
function gradColor(stops: { pos: number; color: string }[], t: number): string {
  let i = 0
  while (i < stops.length - 1 && t > stops[i + 1].pos) i++
  const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)]
  const span = (b.pos - a.pos) || 1
  const lt = Math.max(0, Math.min(1, (t - a.pos) / span))
  const ca = hexToRgb(a.color), cb = hexToRgb(b.color)
  return rgbToHex([0, 1, 2].map(k => ca[k] + (cb[k] - ca[k]) * lt))
}
function addGradientBand(s: pptxgen.Slide, x: number, y: number, w: number, h: number, stops: { pos: number; color: string }[], slices = 48) {
  const sw = w / slices
  for (let i = 0; i < slices; i++) {
    s.addShape('rect', { x: x + i * sw, y, w: sw + 0.02, h, fill: { color: gradColor(stops, i / (slices - 1)) } })
  }
}
function addStrip6(s: pptxgen.Slide, y: number, h: number) {
  STRIP6.forEach(([a, b, c]) => s.addShape('rect', { x: PW * a, y, w: PW * (b - a) + 0.02, h, fill: { color: c } }))
}
function loadImg(name: string): string | null {
  try {
    return 'data:image/png;base64,' + readFileSync(join(process.cwd(), 'public', name)).toString('base64')
  } catch {
    return null
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   COMPONENTES DE CHROME (topbar, brand-strip, seção, rodapé)
   ═══════════════════════════════════════════════════════════════════════════ */

function addTopbar(s: pptxgen.Slide, local: string, mesAno: string) {
  s.addShape('rect', { x: 0, y: 0, w: PW, h: 0.34, fill: { color: NAVY_DEEP } })
  s.addShape('roundRect', { x: MX, y: 0.11, w: 0.06, h: 0.12, fill: { color: GREEN }, rectRadius: 0.02 })
  s.addShape('roundRect', { x: MX + 0.06, y: 0.11, w: 0.06, h: 0.12, fill: { color: YELLOW }, rectRadius: 0.02 })
  s.addText(BRAND.toUpperCase(), { x: MX + 0.22, y: 0, w: 7, h: 0.34, fontSize: 9, bold: true, color: WHITE_70, fontFace: FONT_BODY, valign: 'middle', charSpacing: 1.2 })
  s.addText(`${local} · ${mesAno}`.toUpperCase(), { x: 7, y: 0, w: 5.83, h: 0.34, fontSize: 9, bold: true, color: WHITE_55, fontFace: FONT_BODY, valign: 'middle', align: 'right', charSpacing: 0.6 })
}

function addBrandStrip(s: pptxgen.Slide) { addStrip6(s, 0.34, 0.06) }

function addSec(s: pptxgen.Slide, num: string, accent: string, kicker: string, title: string, sub: string) {
  const y = 0.40, h = 0.92
  addGradientBand(s, 0, y, PW, h, [{ pos: 0, color: NAVY }, { pos: 1, color: NAVY2 }], 44)
  s.addShape('ellipse', { x: PW - 2.0, y: y - 1.0, w: 2.4, h: 2.4, fill: { color: accent, transparency: 94 } })
  s.addShape('ellipse', { x: PW - 1.1, y: y - 0.6, w: 1.5, h: 1.5, fill: { color: accent, transparency: 88 } })
  s.addShape('rect', { x: 0, y, w: PW, h: 0.03, fill: { color: accent } })
  const cirD = 0.58, cirX = MX, cirY = y + (h - cirD) / 2
  s.addShape('ellipse', { x: cirX, y: cirY, w: cirD, h: cirD, fill: { color: SURFACE, transparency: 92 }, line: { color: accent, width: 1.5 } })
  s.addText(num, { x: cirX, y: cirY - 0.01, w: cirD, h: cirD, fontSize: 20, bold: true, color: accent, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  const tX = MX + cirD + 0.36
  s.addText(kicker.toUpperCase(), { x: tX, y: y + 0.13, w: 11, h: 0.2, fontSize: 9.5, bold: true, color: accent, fontFace: FONT_BODY, charSpacing: 2.2 })
  s.addText(title, { x: tX, y: y + 0.31, w: 11.2, h: 0.36, fontSize: 20, bold: true, color: SURFACE, fontFace: FONT_TITLE, charSpacing: -0.2 })
  s.addText(sub, { x: tX, y: y + 0.67, w: 11.2, h: 0.2, fontSize: 10, color: WHITE_78, fontFace: FONT_BODY })
}

function addFooter(s: pptxgen.Slide) {
  s.addShape('rect', { x: 0, y: 7.1, w: PW, h: 0.4, fill: { color: NAVY_DEEP } })
  addStrip6(s, 7.1, 0.03)
  s.addText(BRAND, { x: MX, y: 7.1, w: 6, h: 0.4, fontSize: 9, bold: true, color: WHITE_70, fontFace: FONT_BODY, valign: 'middle' })
  s.addText('Relatório de Educação', { x: PW - MX - 5, y: 7.1, w: 5, h: 0.4, fontSize: 9, color: WHITE_55, fontFace: FONT_BODY, valign: 'middle', align: 'right' })
}

/* ═══════════════════════════════════════════════════════════════════════════
   BLOCO DE APONTAMENTOS — texto analítico editável (SEM rótulo de IA)
   Renderiza um cartão com título neutro ("Apontamentos") e o texto do usuário.
   Em PowerPoint todo addText é uma caixa de texto editável nativamente.
   ═══════════════════════════════════════════════════════════════════════════ */
function addApontamentos(s: pptxgen.Slide, x: number, y: number, w: number, h: number, texto: string, accent: string) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.08 })
  s.addShape('roundRect', { x, y: y + 0.1, w: 0.07, h: h - 0.2, fill: { color: accent }, rectRadius: 0.03 })
  s.addShape('roundRect', { x: x + 0.24, y: y + 0.16, w: 0.16, h: 0.16, fill: { color: accent }, rectRadius: 0.04 })
  s.addText('Apontamentos', { x: x + 0.5, y: y + 0.13, w: w - 0.7, h: 0.24, fontSize: 11, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'middle' })
  s.addText(texto || '', {
    x: x + 0.28, y: y + 0.46, w: w - 0.56, h: h - 0.6,
    fontSize: 10.5, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.22,
  })
}

/* box de fonte padrão */
function addFonte(s: pptxgen.Slide, texto: string, accent: string) {
  s.addShape('rect', { x: MX, y: 6.68, w: CW, h: 0.34, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.08 })
  s.addShape('rect', { x: MX, y: 6.68, w: 0.05, h: 0.34, fill: { color: accent } })
  s.addText(texto, { x: MX + 0.18, y: 6.68, w: CW - 0.36, h: 0.34, fontSize: 8, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
}

/* ═══════════════════════════════════════════════════════════════════════════
   GRÁFICOS (desenhados à mão com shapes → renderizam igual em qualquer viewer)
   ═══════════════════════════════════════════════════════════════════════════ */

/* card com barras VERTICAIS (uma série). fmtVal formata o valor no topo. */
function addBarChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, labels: string[], values: number[], color: string,
  fmtVal: (n: number) => string = fmt,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w - 0.44, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  s.addShape('roundRect', { x: x + 0.22, y: y + 0.46, w: 0.44, h: 0.028, fill: { color }, rectRadius: 0.014 })

  const n = values.length
  if (!n) return
  const padL = 0.3, padR = 0.3, padTop = 0.74, padBot = 0.44
  const plotX = x + padL, plotW = w - padL - padR
  const plotTop = y + padTop, plotBot = y + h - padBot, plotH = plotBot - plotTop
  s.addShape('rect', { x: plotX, y: plotBot, w: plotW, h: 0.012, fill: { color: LINE } })

  const vmax = Math.max(...values, 1)
  const slot = plotW / n
  const barW = Math.min(slot * 0.5, 1.0)
  values.forEach((v, i) => {
    const cx = plotX + slot * (i + 0.5)
    const bh = Math.max((v / vmax) * plotH, 0.04)
    const bx = cx - barW / 2, by = plotBot - bh
    s.addShape('roundRect', { x: bx, y: plotTop, w: barW, h: plotH, fill: { color: LINE2 }, line: { type: 'none' }, rectRadius: 0.03 })
    const transp = Math.round(40 - (i / Math.max(n - 1, 1)) * 30)
    s.addShape('roundRect', { x: bx, y: by, w: barW, h: bh, fill: { color, transparency: transp }, rectRadius: 0.03 })
    s.addText(fmtVal(v), { x: cx - slot / 2, y: by - 0.26, w: slot, h: 0.22, fontSize: 9.5, bold: true, color: INK, fontFace: FONT_BODY, align: 'center' })
    s.addText(labels[i], { x: cx - slot / 2, y: plotBot + 0.06, w: slot, h: 0.3, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, align: 'center' })
  })
}

/* card com barras HORIZONTAIS (uma série) — bom para categorias com rótulos longos */
function addHBarChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, rows: { label: string; value: number }[], color: string,
  fmtVal: (n: number) => string = fmt,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w - 0.44, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  s.addShape('roundRect', { x: x + 0.22, y: y + 0.46, w: 0.44, h: 0.028, fill: { color }, rectRadius: 0.014 })

  const n = rows.length
  if (!n) return
  const top = y + 0.72, bot = y + h - 0.2
  const rowH = Math.min((bot - top) / n, 0.5)
  const labelW = Math.min(w * 0.34, 2.6)
  const valW = 1.15
  const barMax = Math.max(w - 0.44 - labelW - valW, 0.5)
  const max = Math.max(...rows.map(r => r.value), 1)
  rows.forEach((r, i) => {
    const by = top + i * rowH
    const bw = Math.max((r.value / max) * barMax, 0.06)
    s.addText(r.label, { x: x + 0.22, y: by, w: labelW, h: rowH - 0.06, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, valign: 'middle', fit: 'shrink' })
    s.addShape('roundRect', { x: x + 0.22 + labelW, y: by + rowH * 0.22, w: barMax, h: rowH * 0.42, fill: { color: LINE2 }, rectRadius: 0.03 })
    s.addShape('roundRect', { x: x + 0.22 + labelW, y: by + rowH * 0.22, w: bw, h: rowH * 0.42, fill: { color }, rectRadius: 0.03 })
    s.addText(fmtVal(r.value), { x: x + 0.22 + labelW + barMax + 0.06, y: by, w: valW, h: rowH - 0.06, fontSize: 9.5, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
  })
}

/* card com barras AGRUPADAS (duas séries por categoria) — ex.: por idade, social × saúde */
function addGroupedBarChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, categories: string[],
  series: [{ name: string; color: string; values: number[] }, { name: string; color: string; values: number[] }],
  fmtVal: (n: number) => string = fmt,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w * 0.55, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  /* legenda no canto superior direito */
  let lgX = x + w - 0.24
  ;[...series].reverse().forEach(se => {
    const tw = 0.072 * se.name.length + 0.14
    lgX -= tw
    s.addText(se.name, { x: lgX, y: y + 0.16, w: tw, h: 0.24, fontSize: 9.5, bold: true, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
    lgX -= 0.2
    s.addShape('roundRect', { x: lgX, y: y + 0.235, w: 0.14, h: 0.14, fill: { color: se.color }, rectRadius: 0.03 })
    lgX -= 0.22
  })

  const n = categories.length
  if (!n) return
  const padL = 0.3, padR = 0.3, padTop = 0.7, padBot = 0.44
  const plotX = x + padL, plotW = w - padL - padR
  const plotTop = y + padTop, plotBot = y + h - padBot, plotH = plotBot - plotTop
  s.addShape('rect', { x: plotX, y: plotBot, w: plotW, h: 0.012, fill: { color: LINE } })

  const vmax = Math.max(...series.flatMap(se => se.values), 1)
  const slot = plotW / n
  const barW = Math.min(slot * 0.28, 0.5)
  const gap = 0.05
  categories.forEach((cat, i) => {
    const cx = plotX + slot * (i + 0.5)
    const baseX = cx - barW - gap / 2
    series.forEach((se, si) => {
      const v = se.values[i] ?? 0
      const bh = Math.max((v / vmax) * plotH, 0.03)
      const bx = baseX + si * (barW + gap)
      s.addShape('roundRect', { x: bx, y: plotBot - bh, w: barW, h: bh, fill: { color: se.color }, rectRadius: 0.025 })
      s.addText(fmtVal(v), { x: bx - 0.1, y: plotBot - bh - 0.2, w: barW + 0.2, h: 0.18, fontSize: 7.5, bold: true, color: INK, fontFace: FONT_BODY, align: 'center' })
    })
    s.addText(cat, { x: cx - slot / 2, y: plotBot + 0.06, w: slot, h: 0.24, fontSize: 9, color: MUTED, fontFace: FONT_BODY, align: 'center' })
  })
}

/* card com barras EMPILHADAS 100% (sim × não por categoria) — ex.: matrícula, respostas PPAIC */
function addStackedBarChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string,
  rows: { label: string; pctSim: number; pctNao: number }[],
  colorSim: string, colorNao: string,
  labelSim = 'Sim', labelNao = 'Não',
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w * 0.5, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  /* legenda */
  let lgX = x + w - 0.24
  ;[[labelNao, colorNao], [labelSim, colorSim]].forEach(([nm, col]) => {
    const tw = 0.072 * nm.length + 0.14
    lgX -= tw
    s.addText(nm, { x: lgX, y: y + 0.16, w: tw, h: 0.24, fontSize: 9.5, bold: true, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
    lgX -= 0.2
    s.addShape('roundRect', { x: lgX, y: y + 0.235, w: 0.14, h: 0.14, fill: { color: col }, rectRadius: 0.03 })
    lgX -= 0.22
  })

  const n = rows.length
  if (!n) return
  const top = y + 0.72, bot = y + h - 0.2
  const rowH = Math.min((bot - top) / n, 0.56)
  const labelW = Math.min(w * 0.3, 2.4)
  const barMax = Math.max(w - 0.44 - labelW, 1.0)
  rows.forEach((r, i) => {
    const by = top + i * rowH
    const sim = Math.max(0, Math.min(100, r.pctSim))
    const wSim = (sim / 100) * barMax
    const barY = by + rowH * 0.2, barH = rowH * 0.44
    s.addText(r.label, { x: x + 0.22, y: by, w: labelW, h: rowH - 0.04, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, valign: 'middle', fit: 'shrink' })
    s.addShape('roundRect', { x: x + 0.22 + labelW, y: barY, w: barMax, h: barH, fill: { color: colorNao }, rectRadius: 0.03 })
    if (wSim > 0.02) s.addShape('roundRect', { x: x + 0.22 + labelW, y: barY, w: wSim, h: barH, fill: { color: colorSim }, rectRadius: 0.03 })
    s.addText(pct(sim), { x: x + 0.22 + labelW, y: barY, w: Math.max(wSim, 0.5), h: barH, fontSize: 8, bold: true, color: WHITE, fontFace: FONT_BODY, align: 'left', valign: 'middle', margin: 2 })
  })
}

/* card com progresso donut/anel simples (avaliados de elegíveis / matriculados de total) */
function addProgressCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, pctVal: number, valorLabel: string, sub: string, color: string,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w - 0.44, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  const p = Math.max(0, Math.min(100, pctVal))
  /* barra de progresso larga */
  const barY = y + 0.62, barX = x + 0.24, barW = w - 0.48, barH = 0.34
  s.addShape('roundRect', { x: barX, y: barY, w: barW, h: barH, fill: { color: LINE2 }, rectRadius: 0.05 })
  s.addShape('roundRect', { x: barX, y: barY, w: Math.max((p / 100) * barW, 0.06), h: barH, fill: { color }, rectRadius: 0.05 })
  s.addText(pct(p), { x: barX, y: barY + barH + 0.12, w: barW, h: 0.5, fontSize: 30, bold: true, color, fontFace: FONT_TITLE, align: 'left', charSpacing: -0.4 })
  s.addText(valorLabel, { x: barX, y: barY + barH + 0.66, w: barW, h: 0.24, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  s.addText(sub, { x: barX, y: barY + barH + 0.92, w: barW, h: 0.24, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY })
}

/* tabela — thead navy, linhas alternadas */
function addTabela(s: pptxgen.Slide, x: number, y: number, w: number, headers: string[], rows: string[][], colW: number[], accent: string, rowH = 0.3) {
  s.addShape('rect', { x, y: y - 0.045, w, h: 0.045, fill: { color: accent } })
  const hRow: pptxgen.TableCell[] = headers.map((hh, ci) => ({
    text: hh.toUpperCase(),
    options: { bold: true, color: SURFACE, fill: { color: NAVY }, fontSize: 9, fontFace: FONT_BODY, align: ci === 0 ? 'left' : 'center', valign: 'middle', charSpacing: 0.6 },
  }))
  const dRows: pptxgen.TableRow[] = rows.map((r, ri) =>
    r.map((c, ci) => ({
      text: c,
      options: { fontSize: 10, bold: ci > 0, color: ci > 0 ? NAVY : INK, fontFace: FONT_BODY, fill: { color: ri % 2 === 0 ? SURFACE : 'F6F3EC' }, align: ci === 0 ? 'left' : 'center', valign: 'middle' },
    }))
  )
  s.addTable([hRow, ...dRows], { x, y, w, colW, border: { type: 'solid', color: LINE2, pt: 0.5 }, rowH })
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 0 · CAPA
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCapa(pres: pptxgen, d: EducacaoReportData) {
  const s = pres.addSlide()
  s.background = { color: NAVY }
  const isEst = d.escopo === 'estadual'

  addGradientBand(s, 0, 0, PW, PH, [
    { pos: 0, color: NAVY_SOFT }, { pos: 0.42, color: NAVY }, { pos: 1, color: NAVY_DEEP },
  ], 60)

  /* ── PROFUNDIDADE ─────────────────────────────────────────────────────────
     glow verde (existente) + glow amarelo muito diluído atrás do h1 +
     anel de 3 raios com transparências crescentes (canto superior-direito) */
  s.addShape('ellipse', { x: -1.8, y: 5.0, w: 4.0, h: 4.0, fill: { color: GREEN, transparency: 92 } })
  // 2º glow: halo amarelo quase imperceptível sob o título "Primeira Infância"
  s.addShape('ellipse', { x: MX - 1.1, y: 2.95, w: 8.2, h: 2.4, fill: { color: YELLOW, transparency: 96 } })
  // anéis concêntricos (mesmo centro ~11.9,0.2), traço cada vez mais tênue
  const ringCx = 11.9, ringCy = 0.2
  ;[[4.6, 84], [5.9, 90], [7.2, 95]].forEach(([rw, tr]) =>
    s.addShape('ellipse', { x: ringCx - rw / 2, y: ringCy - rw / 2, w: rw, h: rw, fill: { color: NAVY_DEEP, transparency: 100 }, line: { color: SURFACE, width: 1, transparency: tr } }),
  )

  /* ── ASSINATURA · CONSTELAÇÃO DA INFÂNCIA ────────────────────────────────
     6 micro-elipses nas 6 cores da marca em arco no canto superior-direito
     (atrás do selo do Governo). NAVY vira NAVY_SOFT para não sumir no fundo. */
  const STAR6 = [NAVY_SOFT, GREEN, YELLOW, PURPLE, PINK, ORANGE]
  const dot = 0.05, arcCx = 12.85, arcCy = 1.55, arcR = 1.18
  STAR6.forEach((c, i) => {
    const ang = (208 + i * 12.4) * Math.PI / 180 // 208°→270°: arco subindo para a direita
    const cx = arcCx + arcR * Math.cos(ang), cy = arcCy + arcR * Math.sin(ang)
    s.addShape('ellipse', { x: cx - dot / 2, y: cy - dot / 2, w: dot, h: dot, fill: { color: c, transparency: i === 0 ? 30 : 12 } })
  })
  // arco de proteção: 1 elipse só de traço amarelo fino junto ao bloco do título
  s.addShape('ellipse', { x: MX - 2.2, y: 2.15, w: 6.4, h: 4.2, fill: { color: NAVY, transparency: 100 }, line: { color: YELLOW, width: 0.75, transparency: 82 } })

  /* topo-esquerda: selo branco do Pacto + identificação (espelha a capa do pediatria) */
  const pactoSeal = loadImg(PACTO_LOGO_BRANCO)
  const idX = MX
  if (pactoSeal) {
    const sh = 0.82, sw = sh
    s.addImage({ data: pactoSeal, x: idX, y: 0.5, w: sw, h: sh })
    s.addShape('line', { x: idX + sw + 0.22, y: 0.56, w: 0, h: 0.7, line: { color: SURFACE, width: 0.75, transparency: 78 } })
    const tx = idX + sw + 0.42
    s.addText('PACTO PELAS CRIANÇAS', { x: tx, y: 0.6, w: 5.2, h: 0.28, fontSize: 13, bold: true, color: SURFACE, fontFace: FONT_TITLE, charSpacing: 0.4, valign: 'middle' })
    s.addText('Primeira Infância · Governo do Estado do Piauí', { x: tx, y: 0.9, w: 5.4, h: 0.24, fontSize: 9.5, color: WHITE_55, fontFace: FONT_BODY, valign: 'middle' })
  } else {
    s.addText('PACTO PELAS CRIANÇAS', { x: idX, y: 0.55, w: 6, h: 0.6, fontSize: 16, bold: true, color: SURFACE, fontFace: FONT_TITLE, valign: 'middle' })
  }
  /* topo-direita: box "GOVERNO DO ESTADO DO PIAUÍ" */
  const sealW = 2.7, sealX = PW - MX - sealW
  s.addShape('roundRect', { x: sealX, y: 0.5, w: sealW, h: 0.72, fill: { color: SURFACE, transparency: 94 }, line: { color: SURFACE, width: 0.5, transparency: 80 }, rectRadius: 0.06 })
  s.addText('GOVERNO DO ESTADO DO PIAUÍ', { x: sealX, y: 0.58, w: sealW, h: 0.24, fontSize: 9, bold: true, color: WHITE_90, fontFace: FONT_BODY, align: 'center', charSpacing: 0.6, valign: 'middle' })
  s.addText(`Primeira Infância · ${isEst ? 'Estadual' : 'Municipal'}`, { x: sealX, y: 0.87, w: sealW, h: 0.24, fontSize: 8.5, color: WHITE_55, fontFace: FONT_BODY, align: 'center', valign: 'middle' })

  s.addShape('roundRect', { x: MX, y: 2.915, w: 0.44, h: 0.035, fill: { color: GREEN }, rectRadius: 0.017 })
  s.addText('Relatório de Educação'.toUpperCase(), { x: MX + 0.58, y: 2.8, w: 8, h: 0.26, fontSize: 11, bold: true, color: YELLOW, fontFace: FONT_BODY, charSpacing: 3.0 })

  // TIPOGRAFIA 4 DEGRAUS: eyebrow (11) · pré (22) · nome (48) · lead (12)
  s.addText('Indicadores de Educação da', { x: MX, y: 3.1, w: 11, h: 0.44, fontSize: 22, color: WHITE_78, fontFace: FONT_TITLE, charSpacing: 0.2 })
  s.addText('Primeira Infância', { x: MX - 0.03, y: 3.5, w: 11.9, h: 1.0, fontSize: 48, bold: true, color: YELLOW, fontFace: FONT_TITLE, charSpacing: -1.1 })

  s.addText(`Cadastro, matrícula, frequência, avaliações (BNCC) e avaliação de leitura (PPAIC) das crianças de 0 a 6 anos — ${isEst ? 'Estado do Piauí' : d.municipio}.`, { x: MX, y: 4.72, w: 7.0, h: 0.7, fontSize: 12, italic: true, color: WHITE_78, fontFace: FONT_BODY, lineSpacingMultiple: 1.4 })

  // META BOX · cartão de autoridade
  const metaY = 5.5, metaW = 8.2, itemW = metaW / 3
  s.addShape('roundRect', { x: MX, y: metaY, w: metaW, h: 1.0, fill: { color: SURFACE, transparency: 94 }, line: { color: SURFACE, width: 0.5, transparency: 84 }, rectRadius: 0.08 })
  // hairline amarela curta no topo do card
  s.addShape('roundRect', { x: MX + 0.2, y: metaY - 0.008, w: 0.52, h: 0.028, fill: { color: YELLOW }, rectRadius: 0.014 })
  const meta = [
    { label: 'Período de Referência', value: d.mesAno,                                        accent: GREEN },
    { label: isEst ? 'Abrangência' : 'Município', value: isEst ? 'Estado do Piauí' : d.municipio, accent: TEAL },
    { label: 'Fonte', value: 'Plataforma PPI',                                                 accent: YELLOW },
  ]
  meta.forEach((m, i) => {
    const mx = MX + i * itemW
    // accent com função: tick vertical por coluna (verde · teal · amarelo)
    s.addShape('roundRect', { x: mx + 0.2, y: metaY + 0.17, w: 0.035, h: 0.18, fill: { color: m.accent }, rectRadius: 0.017 })
    s.addText(m.label.toUpperCase(), { x: mx + 0.34, y: metaY + 0.16, w: itemW - 0.48, h: 0.2, fontSize: 7.5, bold: true, color: WHITE_55, fontFace: FONT_BODY, charSpacing: 1.9 })
    s.addText(m.value, { x: mx + 0.34, y: metaY + 0.44, w: itemW - 0.46, h: 0.4, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE, valign: 'top' })
    // divisores mais curtos (60% da altura do card, centralizados verticalmente)
    if (i < 2) s.addShape('line', { x: mx + itemW, y: metaY + 0.2, w: 0, h: 0.6, line: { color: SURFACE, width: 0.5, transparency: 80 } })
  })

  s.addText(BRAND, { x: MX, y: 6.78, w: 6, h: 0.3, fontSize: 13, bold: true, color: WHITE_70, fontFace: FONT_TITLE })
  const chipW = 2.4, chipX = PW - MX - chipW
  s.addShape('roundRect', { x: chipX, y: 6.74, w: chipW, h: 0.38, fill: { color: GREEN }, rectRadius: 0.07 })
  s.addText(`Gerado em ${d.dataGeracao}`, { x: chipX, y: 6.74, w: chipW, h: 0.38, fontSize: 9.5, bold: true, color: SURFACE, fontFace: FONT_BODY, align: 'center', valign: 'middle' })

  addStrip6(s, PH - 0.09, 0.09)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 1 · CRIANÇAS DE 0-6 ANOS (cadastradas)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCriancas(pres: pptxgen, d: EducacaoReportData) {
  const accent = SEC_ACCENT.criancas
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '1', accent, 'Cadastros', 'Crianças de 0 a 6 anos', 'Cadastradas na plataforma PPI, por faixa etária')

  const c = d.criancas06
  const faixaVals = [c.faixa.f03, c.faixa.f45, c.faixa.f6]
  const faixaLbls = ['0 a 3 anos', '4 a 5 anos', '6 anos']
  const total = c.total || faixaVals.reduce((a, b) => a + b, 0) || 1

  const chartY = 1.5, chartH = 3.1
  /* gráfico principal — barras por faixa etária */
  addBarChartCard(s, MX, chartY, 6.1, chartH, 'Crianças por faixa etária', faixaLbls, faixaVals, accent)
  /* distribuição percentual — barras horizontais (sem KPI card, apenas gráfico) */
  addHBarChartCard(s, MX + 6.35, chartY, CW - 6.35, chartH, `Distribuição — ${fmt(total)} crianças cadastradas`,
    faixaLbls.map((l, i) => ({ label: l, value: faixaVals[i] })), accent,
    (v) => `${fmt(v)} · ${pct((v / total) * 100)}`)

  addApontamentos(s, MX, 4.8, CW, 1.7, d.apontamentos.criancas, accent)
  addFonte(s, 'Crianças cadastradas — Plataforma PPI (Piauí Primeira Infância).', accent)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 2 · CRIANÇAS MATRICULADAS
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideMatricula(pres: pptxgen, d: EducacaoReportData) {
  const accent = SEC_ACCENT.matricula
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '2', accent, 'Escolarização', 'Crianças Matriculadas', 'Matrícula, etapa (creche × pré-escola) e recortes por zona, cor/raça e etapa')

  const m = d.matricula
  const chartY = 1.5, chartH = 2.5

  /* matriculados × sem matrícula — barras */
  addBarChartCard(s, MX, chartY, 3.9, chartH, 'Matrícula (0-6 anos)',
    ['Matriculados', 'Sem matrícula'], [m.total, m.semMatricula], accent,
    (v) => fmt(v))
  /* creche × pré-escola — barras */
  addBarChartCard(s, MX + 4.15, chartY, 3.9, chartH, 'Por etapa de ensino',
    ['Creche', 'Pré-escola'], [m.creche, m.preEscola], GREEN2,
    (v) => fmt(v))
  /* taxa de matrícula — progresso */
  addProgressCard(s, MX + 8.3, chartY, CW - 8.3, chartH, 'Taxa de matrícula',
    m.pctMatriculados, `${fmt(m.total)} matriculados`, `${fmt(m.semMatricula)} sem matrícula (${pct(m.pctSemMatricula)})`, accent)

  /* recortes — % matriculados por zona, cor/raça e etapa (barras empilhadas 100%) */
  const rowY = 4.15, rowH = 1.45, gap = 0.3, colW = (CW - gap * 2) / 3
  const toStack = (rows: MatriculaBreakdownRow[]) => rows.map(r => ({ label: r.key, pctSim: r.pctSim, pctNao: r.pctNao }))
  addStackedBarChartCard(s, MX, rowY, colW, rowH, 'Matrícula por zona', toStack(m.porZona), accent, LINE2, 'Matriculados', '')
  addStackedBarChartCard(s, MX + colW + gap, rowY, colW, rowH, 'Matrícula por cor/raça', toStack(m.porCor), accent, LINE2, 'Matriculados', '')
  addStackedBarChartCard(s, MX + (colW + gap) * 2, rowY, colW, rowH, 'Matrícula por etapa', toStack(m.porEtapa), accent, LINE2, 'Matriculados', '')

  addApontamentos(s, MX, 5.72, CW, 0.86, d.apontamentos.matricula, accent)
  addFonte(s, 'Matrícula escolar — Plataforma PPI. Percentuais referem-se à parcela matriculada de cada recorte.', accent)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 3 · FREQUÊNCIA
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideFrequencia(pres: pptxgen, d: EducacaoReportData) {
  const accent = SEC_ACCENT.frequencia
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '3', accent, 'Presença', 'Frequência Escolar', 'Frequência geral, evolução por trimestre e detalhamento por unidade de ensino')

  const f = d.frequencia
  const chartY = 1.5, chartH = 2.5

  /* frequência geral — progresso */
  addProgressCard(s, MX, chartY, 3.6, chartH, 'Frequência geral',
    f.geralPct, 'média do período', 'sobre registros de presença lançados', accent)
  /* evolução por trimestre — barras */
  const tri = f.porTrimestre ?? []
  addBarChartCard(s, MX + 3.85, chartY, CW - 3.85, chartH, 'Frequência por trimestre',
    tri.map(t => `${t.trimestre}/${t.ano}`), tri.map(t => t.freqPct), accent,
    (v) => pct(v))

  /* detalhamento por UNIDADE DE ENSINO — tabela (top 8 por menor frequência = atenção) */
  const unidades = [...(f.porUnidade ?? [])].sort((a, b) => a.freqPct - b.freqPct).slice(0, 8)
  s.addText('Frequência por unidade de ensino (atenção às menores)', { x: MX, y: 4.2, w: CW, h: 0.24, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  if (unidades.length) {
    addTabela(s, MX, 4.55, CW, ['Unidade de ensino', 'Matriculadas', 'Com registro', 'Frequência'],
      unidades.map(r => [r.unidade, fmt(r.matriculadas), fmt(r.alunosComFreq), pct(r.freqPct)]),
      [CW * 0.52, CW * 0.16, CW * 0.16, CW * 0.16], accent, 0.28)
  } else {
    s.addText('Sem dados de frequência por unidade de ensino neste recorte.', { x: MX, y: 4.6, w: CW, h: 0.3, fontSize: 10, italic: true, color: MUTED, fontFace: FONT_BODY })
  }

  addApontamentos(s, MX, 6.72 - 0.9, CW, 0.86, d.apontamentos.frequencia, accent)
  addFonte(s, 'Frequência escolar — Plataforma PPI. Registros de presença lançados pelas unidades no período.', accent)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 4 · AVALIAÇÕES (BNCC)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideAvaliacoes(pres: pptxgen, d: EducacaoReportData) {
  const accent = SEC_ACCENT.avaliacoes
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '4', accent, 'Desenvolvimento', 'Avaliações (BNCC)', `Avaliações por idade e por especialidade · ${fmt(d.avaliacoes.totalBncc)} avaliações`)

  const a = d.avaliacoes
  const chartY = 1.5, chartH = 3.05

  /* por idade — barras agrupadas social × saúde */
  const idades = [...(a.porIdade ?? [])].sort((x, y) => x.idade - y.idade)
  addGroupedBarChartCard(s, MX, chartY, 6.4, chartH, 'Avaliações por idade',
    idades.map(i => `${i.idade}a`),
    [
      { name: 'Social', color: accent, values: idades.map(i => i.social) },
      { name: 'Saúde', color: TEAL, values: idades.map(i => i.saude) },
    ], (v) => fmt(v))

  /* por especialidade — barras horizontais (top 8) */
  const esp = [...(a.porEspecialidade ?? [])].sort((x, y) => y.total - x.total).slice(0, 8)
  addHBarChartCard(s, MX + 6.65, chartY, CW - 6.65, chartH, 'Avaliações por especialidade',
    esp.map(e => ({ label: e.especialidade, value: e.total })), accent,
    (v) => fmt(v))

  addApontamentos(s, MX, 4.75, CW, 1.75, d.apontamentos.avaliacoes, accent)
  addFonte(s, 'Avaliações — Plataforma PPI (BNCC). Recortes por idade da criança e por especialidade avaliadora.', accent)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 5 · PPAIC (Avaliação de Leitura)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlidePpaic(pres: pptxgen, d: EducacaoReportData) {
  const accent = SEC_ACCENT.ppaic
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '5', accent, 'Leitura', 'PPAIC · Avaliação de Leitura', 'Cobertura da avaliação e distribuição das respostas por questão')

  const p = d.ppaic
  const chartY = 1.5, chartH = 3.05

  /* cobertura — progresso avaliados / elegíveis */
  addProgressCard(s, MX, chartY, 3.9, chartH, 'Cobertura da avaliação',
    p.pctAvaliados, `${fmt(p.avaliados)} de ${fmt(p.elegiveis)} elegíveis`, 'crianças avaliadas no PPAIC', accent)

  /* respostas por questão — barras empilhadas sim × não */
  const resp = (p.respostas ?? []).map(r => ({ label: r.sigla || r.questao, pctSim: r.pctSim, pctNao: r.pctNao }))
  addStackedBarChartCard(s, MX + 4.15, chartY, CW - 4.15, chartH, 'Respostas por questão',
    resp, accent, LINE2, 'Sim', 'Não')

  addApontamentos(s, MX, 4.75, CW, 1.75, d.apontamentos.ppaic, accent)
  addFonte(s, 'PPAIC — Plataforma PPI. Elegíveis, avaliados e respostas por questão (siglas descritas no relatório completo).', accent)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 6 · CARTA DE RECOMENDAÇÃO (síntese + orientações — sem rótulo de IA)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCarta(pres: pptxgen, d: EducacaoReportData) {
  const accent = GOLD // header da seção sobre a topbar navy: NAVY sumia; GOLD garante contraste
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLoc(d), d.mesAno)
  addBrandStrip(s)
  addSec(s, '6', accent, 'Recomendações', 'Carta de Recomendação', 'Síntese e orientações para o fortalecimento das políticas públicas de educação')

  const carta = d.carta ?? { bullets: [], insights: [] }

  /* insight cards (até 3 colunas) */
  const ins = (carta.insights ?? []).slice(0, 3)
  const gap = 0.2
  const cardW = (CW - gap * 2) / 3
  const cardY = 1.5, cardH = 1.55
  ins.forEach((it, i) => {
    const x = MX + i * (cardW + gap)
    s.addShape('roundRect', { x, y: cardY, w: cardW, h: cardH, fill: { color: GREEN_BG }, line: { color: GREEN, width: 0.5 }, rectRadius: 0.06 })
    s.addShape('rect', { x, y: cardY, w: 0.05, h: cardH, fill: { color: GREEN } })
    s.addText(`0${i + 1}`, { x: x + 0.2, y: cardY + 0.12, w: cardW - 0.35, h: 0.2, fontSize: 9, bold: true, color: GREEN, fontFace: FONT_TITLE })
    s.addText(it.titulo, { x: x + 0.2, y: cardY + 0.32, w: cardW - 0.38, h: 0.38, fontSize: 11, bold: true, color: NAVY, fontFace: FONT_TITLE, valign: 'top' })
    s.addText(it.texto, { x: x + 0.2, y: cardY + 0.72, w: cardW - 0.4, h: cardH - 0.82, fontSize: 8.5, color: INK, fontFace: FONT_BODY, valign: 'top' })
  })

  /* caixa navy da carta */
  const boxY = cardY + cardH + 0.25
  const boxH = 7.1 - boxY - 0.12
  s.addShape('roundRect', { x: MX, y: boxY, w: CW, h: boxH, fill: { color: NAVY_DEEP }, line: { type: 'none' }, rectRadius: 0.08 })
  s.addShape('rect', { x: MX, y: boxY, w: 0.06, h: boxH, fill: { color: GREEN } })
  s.addText('Carta de Recomendação', { x: MX + 0.42, y: boxY + 0.2, w: CW - 0.9, h: 0.4, fontSize: 18, bold: true, color: WHITE, fontFace: FONT_TITLE })
  s.addText(`${fmtLoc(d)} · ${d.mesAno}`, { x: MX + 0.42, y: boxY + 0.62, w: CW - 0.9, h: 0.25, fontSize: 10, color: WHITE_55, fontFace: FONT_BODY })

  const bullets = (carta.bullets ?? []).slice(0, 4)
  if (bullets.length) {
    const runs = bullets.map(b => ({ text: `→   ${b}`, options: { fontSize: 11.5, color: WHITE_90, fontFace: FONT_BODY, paraSpaceAfter: 9, breakLine: true } }))
    s.addText(runs, { x: MX + 0.42, y: boxY + 1.02, w: CW - 0.9, h: boxH - 1.75, valign: 'top' })
  }

  s.addText('Pacto pelas Crianças do Piauí', { x: MX + 0.42, y: boxY + boxH - 0.58, w: CW - 0.9, h: 0.25, fontSize: 11, bold: true, color: WHITE, fontFace: FONT_TITLE })
  s.addText('Coordenação de Primeira Infância · Governo do Estado do Piauí', { x: MX + 0.42, y: boxY + boxH - 0.34, w: CW - 0.9, h: 0.22, fontSize: 9, color: WHITE_55, fontFace: FONT_BODY })

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   BUILD — monta a apresentação completa (6 seções + capa)
   ═══════════════════════════════════════════════════════════════════════════ */
export function buildEducacaoPresentation(d: EducacaoReportData): pptxgen {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE'
  pres.author = 'Pacto pelas Crianças · Piauí'
  pres.title = `Relatório de Educação - ${fmtLoc(d)}`
  pres.subject = 'Relatório de Educação da Primeira Infância'
  pres.company = 'Governo do Estado do Piauí'

  addSlideCapa(pres, d)
  addSlideCriancas(pres, d)     // 1 · Crianças 0-6
  addSlideMatricula(pres, d)    // 2 · Matrícula
  addSlideFrequencia(pres, d)   // 3 · Frequência
  addSlideAvaliacoes(pres, d)   // 4 · Avaliações (BNCC)
  addSlidePpaic(pres, d)        // 5 · PPAIC (leitura)
  addSlideCarta(pres, d)        // 6 · Carta de Recomendação

  return pres
}
