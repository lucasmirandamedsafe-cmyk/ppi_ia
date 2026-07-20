/**
 * Geração de apresentação .pptx — Fortaleza Inclusiva · Ceará.
 * Fiel ao layout do relatório HTML definido em buildCeReportHtml().
 */

import pptxgen from 'pptxgenjs'
import { readFileSync } from 'fs'
import { join } from 'path'

/* ═══════════════════════════════════════════════════════════════════════════
   DATA INTERFACES (copiadas do reportTemplate.ts)
   ═══════════════════════════════════════════════════════════════════════════ */

export interface ReportCorRow { label: string; total: number; pct: number; cls: string }
export interface ReportMesParto { mes: string; n: number; pct: number; badge: 'green' | 'yellow' | 'gray'; relevancia: string }
export interface ReportInfRow { grupo: string; obitos: number; evitaveis: number; pctEvit: number }
export interface ReportPesoRow { label: string; n: number; pct: number; badge: string; n12m: number; nMais12m: number }
export interface ReportBnccRow {
  avaliadas: number
  encamSaude: number; pctSaude: number
  encamAssist: number; pctAssist: number
}
export interface ReportEncamEsp { label: string; n: number; pct: number }
export interface ReportVacina { label: string; pct: number | null }
export interface ReportVacinaGrupo { titulo: string; items: ReportVacina[] }
export interface ReportRendaRow { label: string; n: number; pct: number; cls: string }
export interface ReportListItem { label: string; total: number; pct: number }
export interface ReportCarretinha {
  total: number
  comOculos: number
  totalOftalmologia: number
  pctOculos: number
  totalMunicipios: number
  porCarretinha: ReportListItem[]
  porEspecialidade: ReportListItem[]
  porCor: ReportListItem[]
  porIdade: ReportListItem[]
  porZona: ReportListItem[]
}
export interface ReportMatPorAno { ano: number; taxa: number; obitos: number }
export interface ReportMatPorCausaPorAno { ano: number; diretas: number; indiretas: number; total: number }
export interface ReportMatPorCausa {
  total: number; diretas: number; aborto: number; hemorragia: number; hipertensao: number
  infeccao: number; indiretas: number; aids: number; circulatorio: number; naoEspecificadas: number
}

/* ── IMPLANTAÇÃO (espelha ReportImplantacao de reportTemplate.ts) ───────────
   área = área de ATUAÇÃO (Saúde / Educação / Assistência Social); território =
   agregação geográfica. São dois recortes distintos — não confundir. As queries
   já vêm filtradas por município; porTerritorio só é preenchido no escopo estadual. */
export interface ReportImplAreaRow { area: string; total: number }
export interface ReportImplCidadeRow { cidade: string; total: number }
export interface ReportImplTerritorioRow { territorio: string; total: number }
export interface ReportImplantacao {
  profissionais: {
    porArea: { saude: number; educacao: number; assistencia: number; total: number }
    porCidade: { cidade: string; saude: number; educacao: number; assistencia: number; total: number }[]
  }
  unidades: {
    total: number
    porArea: { saude: number; educacao: number; assistencia: number }
    porCidade: ReportImplCidadeRow[]
  }
  solicitacoes: {
    total: number
    porArea: ReportImplAreaRow[]           // por área de atuação
    porTerritorio: ReportImplTerritorioRow[] // só preenchido no escopo estadual
  }
}

export interface ReportData {
  municipio: string; escopo: 'municipal' | 'estadual'; mesAno: string; dataGeracao: string; mesorregiao: string
  populacaoEst: string; pop06Est: string; criancasTotal: number
  faixa: { f03: number; f45: number; f6: number }
  zona: { urbana: number; rural: number; pctUrbana: number; pctRural: number }
  cor: ReportCorRow[]; gestTotal: number; gestAdolescentes: number; gestPctAdolescentes: number; gestAltoRisco: number
  mesesParto: ReportMesParto[]
  matBrasil: number | null; matPiaui: number | null; matMun: number | null; matObitos: number
  matTendencia: 'up' | 'down' | 'neutral'; matTendLabel: string; matPorAno: ReportMatPorAno[]; matAnoRecente: number | null
  matPorCausa: ReportMatPorCausa | null
  matPorCausaPorAno: ReportMatPorCausaPorAno[]
  obitosMaternos2026: { ordem: number; idade: string; municipio: string; causa: string; status: string }[]
  infBrasil: number | null; infPiaui: number | null; infMun: number | null; infTable: ReportInfRow[]; infPorAno: ReportMatPorAno[]; infAnoRecente: number | null
  pesoDist: ReportPesoRow[]; estaturaDist: { label: string; n: number; pct: number; n12m: number; nMais12m: number }[]
  cefalicoDist: { label: string; n: number; pct: number; n12m: number; nMais12m: number }[]
  braquialDist: { label: string; n: number; pct: number; n12m: number; nMais12m: number }[]
  estaturaComDados: number; estaturaPct: number; imcN: number; imcPct: number; cefalicoComDados: number; cefalicoPct: number; braquialN: number
  matriculados: number; pctMatriculados: number; matUrbana: number; matRural: number
  naoMatriculados: number; pctNaoMatriculados: number; naoUrbana: number; naoRural: number
  bncc: ReportBnccRow | null; encamEspecialidade: ReportEncamEsp[]
  vacinaGrupos: ReportVacinaGrupo[]; vacAno: number | string
  monoTotal: number; assistTotal: number; bolsaFamilia: number
  acessoServicos: { label: string; n: number; pct: number; cls: string }[]
  renda: ReportRendaRow[]; beneficios: { label: string; n: number; pct: number }[]
  insegQuestoes: { pergunta: string; sim: number; nao: number; pctSim: number; pctNao: number }[]
  insegGrave: number; insegRural: number | null; insegPct: number
  carretinha?: ReportCarretinha
  implantacao?: ReportImplantacao
  criancaCaracterizacao?: { totalCriancas: number; rcn: { sim: number; nao: number; pctSim: number }; paisRcn: { sim: number; nao: number; pctSim: number }; laudo: { sim: number; nao: number; pctSim: number }; problemaSaude: { sim: number; nao: number; pctSim: number }; semCreche: { sim: number; nao: number; pctSim: number }; semPreEscola: { sim: number; nao: number; pctSim: number }; trabalhoInfantil: { sim: number; nao: number; pctSim: number } }
  gestanteCaracterizacao?: { totalGestantes: number; faixaEtaria: { label: string; total: number; pct: number }[]; preNatal: { sim: number; nao: number; pctSim: number }; violencia: { sim: number; nao: number; pctSim: number } }
  comunidades: { comunidade: string; total: number; pct: number }[]
  abastecimentoAgua: { escolha_id: number; opcao: string; familias: number }[]
  pctSemSaneamento: number; familiasSemSaneamento: number
  indicadores: { id: number; label: string; dir: string; sim: number; total: number; pctSim: number; pctVuln: number; n: number }[]
  escolaridadeResponsaveis: { nivel: string; total: number; pct: number }[]
}

export interface CeReportData {
  escopo: 'estadual' | 'municipal'
  local: string
  mesAno: string
  dataGeracao: string
  nascTotalRecente: number | null
  nascAnoRecente: number | null
  nascVariacao: number | null
  nascPorAno: { ano: number; total: number }[]
  nascPorCidade: { cidade: string; total: number }[]
  vacMediaPct: number | null
  vacAno: number | string | null
  vacinaGrupos: ReportVacinaGrupo[]
  matBrasil: number | null
  matCeara: number | null
  matMun: number | null
  matObitos: number
  matTendencia: 'up' | 'down' | 'neutral'
  matTendLabel: string
  matPorAno: ReportMatPorAno[]
  matAnoRecente: number | null
  infBrasil: number | null
  infCeara: number | null
  infMun: number | null
  infAnoRecente: number | null
  infTable: ReportInfRow[]
  infPorAno: ReportMatPorAno[]
  cadunico?: CeCadUnico
}

export interface CeCadUnico {
  referencia: string | null
  totalCadastrados: number
  criancas06: number
  porFaixa: { faixa: string; total: number; pct: number }[]
  faixasPorAno: { ano: number; total: number }[]
  pcd: number
  situacaoRua: number
  situacaoRuaBolsaFamilia: number
  gruposTradicionaisTotal: number
  porGrupo: { grupo: string; total: number }[]
  familiasPobreza: number
  pessoasPobreza: number
  pessoasRendaAcima: number
  pctUnipessoais: number
  pobrezaPorAno: { ano: number; familiasPobreza: number; pessoasPobreza: number; pctUnipessoais: number }[]
}

export interface ReportNarrative {
  resumoExecutivo?: string
  notas?: Record<string, string>
  insights: { titulo: string; texto: string }[]
  cartaBullets: string[]
}

/* Recomendações de IA por tópico (geradas opcionalmente sob demanda).
   Chave = id do tópico (ex.: 'mortalidade-materna'). */
export interface RecomendacaoTopico {
  titulo: string
  problemas: string[]
  recomendacoes: string[]
}
export type Recomendacoes = Record<string, RecomendacaoTopico>

/* ═══════════════════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════════════════ */

const fmt = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const pct = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',') + '%'
const dec = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',')
const w = (n: number | null | undefined) => Math.max(0, Math.min(100, n ?? 0))
const esc = (s: string) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const norm = (s: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim()

const ESCOL_LABELS: Record<string, string> = {
  ANALFABETO: 'Analfabeto',
  FUNDAMENTAL_I_INCOMPLETO: 'Fundamental I incompleto',
  FUNDAMENTAL_I_COMPLETO: 'Fundamental I completo',
  FUNDAMENTAL_II_INCOMPLETO: 'Fundamental II incompleto',
  FUNDAMENTAL_II_COMPLETO: 'Fundamental II completo',
  ENSINO_MEDIO_INCOMPLETO: 'Ensino médio incompleto',
  ENSINO_MEDIO_COMPLETO: 'Ensino médio completo',
  SUPERIOR_INCOMPLETO: 'Superior incompleto',
  SUPERIOR_COMPLETO: 'Superior completo',
  POS_GRADUACAO_INCOMPLETO: 'Pós-graduação incompleta',
  POS_GRADUACAO_COMPLETO: 'Pós-graduação completa',
  MESTRADO_INCOMPLETO: 'Mestrado incompleto',
  MESTRADO_COMPLETO: 'Mestrado completo',
  DOUTORADO_INCOMPLETO: 'Doutorado incompleto',
  DOUTORADO_COMPLETO: 'Doutorado completo',
}
const fmtEsc = (nivel: string) => {
  if (ESCOL_LABELS[nivel]) return ESCOL_LABELS[nivel]
  const s = nivel.replace(/_/g, ' ').toLowerCase().trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'
}
const fmtLabel = (v: string) => {
  const s = (v ?? '').replace(/_/g, ' ').toLowerCase().trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'
}

/* ═══════════════════════════════════════════════════════════════════════════
   DESIGN TOKENS — correspondem exatamente ao :root de STYLE_CE
   ═══════════════════════════════════════════════════════════════════════════ */

/* paleta fiel ao :root do relatório PDF (reportTemplate.ts) — identidade navy
   + acentos verde/amarelo/roxo/rosa/laranja, marca Piauí Primeira Infância */
const NAVY       = '18406E'
const NAVY2      = '142D4D'
const NAVY_SOFT  = '1D4A7E'
const NAVY_DEEP  = '0C2342'
const GREEN      = '10956D'
const GREEN2     = '0B7757'
const GREEN_L    = '13A87B'
const GREEN_BG   = 'E6F4EE'
const YELLOW     = 'F0A92E'
const YELLOW_BG  = 'FDF4DF'
const GOLD       = 'CAA24A'
const PURPLE     = '9D4CB3'
const PINK       = 'ED4DA3'
const ORANGE     = 'E8650A'
const ORANGE_D   = 'D85C08'
const TEAL       = '1F7A8C'
const TEAL_D     = '186374'
const BLUE       = '18406E'   /* azul institucional = navy (comparativo Brasil) */
const BLUE_BG    = 'EEF3FB'
const INK        = '14233C'
const MUTED      = '5D6B7E'
const PAPER      = 'FAF8F3'
const SURFACE    = 'FFFFFF'
const LINE       = 'E8E3D8'
const LINE2      = 'EFEBE2'
const RED        = 'C12D2D'

/* C do relatório (accent colors por seção) — alinhadas à paleta do PDF */
const C_GOLD   = GOLD
const C_PURPLE = PURPLE
const C_YELLOW = YELLOW
const C_GREEN  = GREEN
const C_ORANGE = ORANGE
const C_TEAL   = TEAL
const C_PINK   = PINK
const C_NAVY   = NAVY

/* tons claros sólidos — pptxgenjs NÃO aceita cores rgba() em texto (renderizam como preto).
   usamos hex aproximando o branco translúcido sobre fundos escuros (teal/navy). */
const WHITE       = 'FFFFFF'
const WHITE_90    = 'ECEFF3'
const WHITE_78    = 'C7D0DB'
const WHITE_70    = 'B3BECC'
const WHITE_55    = '93A2B3'

/* fundo claro de páginas internas (corresponde ao --paper do PDF) */
const PAPER_COVER = PAPER

/* faixa de marca 6-cores — corresponde ao .brand-strip do PDF
   (navy → green → yellow → purple → pink → orange) */
const STRIP6: [number, number, string][] = [
  [0, 0.18, NAVY], [0.18, 0.38, GREEN], [0.38, 0.54, YELLOW],
  [0.54, 0.70, PURPLE], [0.70, 0.85, PINK], [0.85, 1, ORANGE],
]
function addStrip6(s: pptxgen.Slide, y: number, h: number) {
  STRIP6.forEach(([a, b, c]) => s.addShape('rect', { x: PW * a, y, w: PW * (b - a) + 0.02, h, fill: { color: c } }))
}

const FONT_TITLE = 'Trebuchet MS'
const FONT_BODY  = 'Trebuchet MS'
const PW = 13.33
const PH = 7.5
const MX = 0.75
const CW = PW - MX * 2

/* ── helpers de gradient (pptxgenjs não suporta fill gradient nativo) ── */
const hexToRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
]
const rgbToHex = (r: number[]) => r.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
/** interpola entre stops {pos 0..1, color} e devolve hex em t */
function gradColor(stops: { pos: number; color: string }[], t: number): string {
  let i = 0
  while (i < stops.length - 1 && t > stops[i + 1].pos) i++
  const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)]
  const span = (b.pos - a.pos) || 1
  const lt = Math.max(0, Math.min(1, (t - a.pos) / span))
  const ca = hexToRgb(a.color), cb = hexToRgb(b.color)
  return rgbToHex([0, 1, 2].map(k => ca[k] + (cb[k] - ca[k]) * lt))
}
/** desenha uma faixa com gradient horizontal aproximado por fatias verticais */
function addGradientBand(s: pptxgen.Slide, x: number, y: number, w: number, h: number, stops: { pos: number; color: string }[], slices = 48) {
  const sw = w / slices
  for (let i = 0; i < slices; i++) {
    s.addShape('rect', { x: x + i * sw, y, w: sw + 0.02, h, fill: { color: gradColor(stops, i / (slices - 1)) } })
  }
}
/** lê uma imagem de /public e devolve data URI (null se ausente) */
function loadImg(name: string): string | null {
  try {
    return 'data:image/png;base64,' + readFileSync(join(process.cwd(), 'public', name)).toString('base64')
  } catch {
    return null
  }
}

/* ── ícones lucide (lucide.dev, MIT) embutidos como SVG data-URI ──
   pptx não renderiza componentes React; reproduzimos o markup do <LucideIcon>
   (viewBox 24, stroke currentColor, width 2, caps/joins arredondados). */
const LUCIDE_NODES: Record<string, string> = {
  // heart-pulse — usado para Hipertensão
  'heart-pulse':
    '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>' +
    '<path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  // droplet — usado para Hemorragia
  'droplet':
    '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  // biohazard — usado para Infecção
  'biohazard':
    '<circle cx="12" cy="11.9" r="2"/>' +
    '<path d="M6.7 3.4c-.9 2.5 0 5.2 2.2 6.7C6.5 9 3.7 9.6 2 11.6"/>' +
    '<path d="m8.9 10.1 1.4.8"/>' +
    '<path d="M17.3 3.4c.9 2.5 0 5.2-2.2 6.7 2.4-1.2 5.2-.6 6.9 1.5"/>' +
    '<path d="m15.1 10.1-1.4.8"/>' +
    '<path d="M16.7 20.8c-2.6-.4-4.6-2.6-4.7-5.3-.2 2.6-2.1 4.8-4.7 5.2"/>' +
    '<path d="M12 13.9v1.6"/>' +
    '<path d="M13.5 5.4c-1-.2-2-.2-3 0"/>' +
    '<path d="M17 16.4c.7-.7 1.2-1.6 1.5-2.5"/>' +
    '<path d="M5.5 13.9c.3.9.8 1.8 1.5 2.5"/>',
}

/** devolve um ícone lucide como SVG data-URI, com a cor (hex sem #) e espessura desejadas */
function lucideIcon(name: keyof typeof LUCIDE_NODES | string, color: string, strokeWidth = 2): string {
  const nodes = LUCIDE_NODES[name] ?? ''
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ` +
    `stroke="#${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${nodes}</svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

/* ═══════════════════════════════════════════════════════════════════════════
   COMPONENTES PPTX (.page-topbar, .brand-strip, .sec, .page-footer, etc.)
   ═══════════════════════════════════════════════════════════════════════════ */

function addTopbar(s: pptxgen.Slide, local: string, mesAno: string, brand: string = BRAND_PI) {
  s.addShape('rect', { x: 0, y: 0, w: PW, h: 0.34, fill: { color: NAVY_DEEP } })
  /* marcador gradient green→yellow (.page-topbar .l::before) */
  s.addShape('roundRect', { x: MX, y: 0.11, w: 0.06, h: 0.12, fill: { color: GREEN }, rectRadius: 0.02 })
  s.addShape('roundRect', { x: MX + 0.06, y: 0.11, w: 0.06, h: 0.12, fill: { color: YELLOW }, rectRadius: 0.02 })
  s.addText(brand.toUpperCase(), { x: MX + 0.22, y: 0, w: 7, h: 0.34, fontSize: 9, bold: true, color: WHITE_70, fontFace: FONT_BODY, valign: 'middle', charSpacing: 1.2 })
  s.addText(`${local} · ${mesAno}`.toUpperCase(), { x: 7, y: 0, w: 5.83, h: 0.34, fontSize: 9, bold: true, color: WHITE_55, fontFace: FONT_BODY, valign: 'middle', align: 'right', charSpacing: 0.6 })
}

function addBrandStrip(s: pptxgen.Slide) {
  addStrip6(s, 0.34, 0.06)
}

/* section header — corresponde a .sec do HTML:
   fundo gradient teal (aprox. com teal sólido + círculo decorativo),
   círculo numerado, kicker, h2, subtítulo */
function addSec(s: pptxgen.Slide, num: string, accent: string, kicker: string, title: string, sub: string) {
  const y = 0.40, h = 0.92
  /* fundo navy — gradient 100deg navy → navy2 (fiel ao .sec do PDF) */
  addGradientBand(s, 0, y, PW, h, [{ pos: 0, color: NAVY }, { pos: 1, color: NAVY2 }], 44)
  /* círculos decorativos na cor de acento (.sec::after) — duas camadas p/ profundidade */
  s.addShape('ellipse', { x: PW - 2.0, y: y - 1.0, w: 2.4, h: 2.4, fill: { color: accent, transparency: 94 } })
  s.addShape('ellipse', { x: PW - 1.1, y: y - 0.6, w: 1.5, h: 1.5, fill: { color: accent, transparency: 88 } })
  /* borda superior na cor de acento (.sec border-top 3px) */
  s.addShape('rect', { x: 0, y, w: PW, h: 0.03, fill: { color: accent } })
  /* número em círculo com borda + texto na cor de acento (.sec-num) */
  const cirD = 0.58, cirX = MX, cirY = y + (h - cirD) / 2
  s.addShape('ellipse', { x: cirX, y: cirY, w: cirD, h: cirD, fill: { color: SURFACE, transparency: 92 }, line: { color: accent, width: 1.5 } })
  s.addText(num, { x: cirX, y: cirY - 0.01, w: cirD, h: cirD, fontSize: 20, bold: true, color: accent, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  /* textos — bloco centralizado verticalmente com folga em cima e embaixo */
  const tX = MX + cirD + 0.36
  s.addText(kicker.toUpperCase(), { x: tX, y: y + 0.13, w: 11, h: 0.2, fontSize: 9.5, bold: true, color: accent, fontFace: FONT_BODY, charSpacing: 2.2 })
  s.addText(title, { x: tX, y: y + 0.31, w: 11.2, h: 0.36, fontSize: 20, bold: true, color: SURFACE, fontFace: FONT_TITLE, charSpacing: -0.2 })
  s.addText(sub, { x: tX, y: y + 0.67, w: 11.2, h: 0.2, fontSize: 10, color: WHITE_78, fontFace: FONT_BODY })
}

function addFooter(s: pptxgen.Slide, brand: string = BRAND_PI) {
  s.addShape('rect', { x: 0, y: 7.1, w: PW, h: 0.4, fill: { color: NAVY_DEEP } })
  /* fio de marca 6-cores no topo do rodapé (corresponde ao .brand-strip do PDF) */
  addStrip6(s, 7.1, 0.03)
  s.addText(brand, { x: MX, y: 7.1, w: 6, h: 0.4, fontSize: 9, bold: true, color: WHITE_70, fontFace: FONT_BODY, valign: 'middle' })
  s.addText('Pacto pelas Crianças', { x: PW - MX - 5, y: 7.1, w: 5, h: 0.4, fontSize: 9, color: WHITE_55, fontFace: FONT_BODY, valign: 'middle', align: 'right' })
}

/* destaque — corresponde a .destaque do HTML (4 cards do Panorama):
   borda 1px LINE, border-radius 13px, barra de 3px no topo (--ac),
   .k (label), .v (value), .c (caption) */
function addDestaque(s: pptxgen.Slide, x: number, y: number, w: number, label: string, value: string, caption: string, accent: string) {
  const h = 1.28
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.07 })
  /* barra de acento no topo (.destaque border-top 3px) — assinatura de cor da seção */
  s.addShape('roundRect', { x: x + 0.1, y, w: w - 0.2, h: 0.05, fill: { color: accent }, rectRadius: 0.025 })
  /* marcador de cor (.k) — quadradinho arredondado ao lado do rótulo */
  s.addShape('roundRect', { x: x + 0.18, y: y + 0.23, w: 0.14, h: 0.14, fill: { color: accent }, rectRadius: 0.035 })
  /* .k (label) */
  s.addText(label, { x: x + 0.41, y: y + 0.19, w: w - 0.55, h: 0.24, fontSize: 10.5, bold: true, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
  /* .v (número grande) */
  s.addText(value, { x: x + 0.18, y: y + 0.46, w: w - 0.34, h: 0.48, fontSize: 30, bold: true, color: INK, fontFace: FONT_TITLE, charSpacing: -0.4 })
  /* underline curto na cor de destaque — assinatura discreta sob o número */
  s.addShape('roundRect', { x: x + 0.2, y: y + 0.98, w: 0.5, h: 0.03, fill: { color: accent }, rectRadius: 0.015 })
  /* .c (caption) */
  s.addText(caption, { x: x + 0.18, y: y + 1.03, w: w - 0.34, h: 0.24, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY })
}

/* stat-card — corresponde a .stat-card do HTML:
   borda, border-radius, barra de 4px à esquerda, .label, .value, .sub */
function addStatCard(s: pptxgen.Slide, x: number, y: number, w: number, label: string, value: string, caption: string, accent: string = TEAL) {
  const h = 1.18
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.07 })
  /* barra de acento à esquerda (.stat-card border-left 4px) — assinatura de cor fiel ao PDF */
  s.addShape('roundRect', { x: x + 0.04, y: y + 0.1, w: 0.06, h: h - 0.2, fill: { color: accent }, rectRadius: 0.03 })
  /* label */
  s.addText(label, { x: x + 0.26, y: y + 0.14, w: w - 0.42, h: 0.24, fontSize: 10.5, bold: true, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
  /* value */
  s.addText(value, { x: x + 0.24, y: y + 0.42, w: w - 0.4, h: 0.46, fontSize: 27, bold: true, color: INK, fontFace: FONT_TITLE, charSpacing: -0.3 })
  /* underline curto na cor de destaque */
  s.addShape('roundRect', { x: x + 0.26, y: y + 0.9, w: 0.48, h: 0.03, fill: { color: accent }, rectRadius: 0.015 })
  /* sub */
  s.addText(caption, { x: x + 0.26, y: y + 0.93, w: w - 0.42, h: 0.22, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY })
}

/* comp-card — corresponde a .comp-card do HTML:
   3 variações: .brasil (blue-bg), .piaui (green-bg), .mun (yellow-bg) */
function addCompCard(s: pptxgen.Slide, x: number, y: number, w: number, label: string, value: string, unit: string, variant: 'brasil' | 'ceara' | 'piaui' | 'estado' | 'municipio') {
  const cfg: Record<string, { bg: string; bd: string; tx: string }> = {
    brasil:    { bg: BLUE_BG,  bd: 'CDD9F0', tx: NAVY },
    ceara:     { bg: GREEN_BG, bd: 'AEDDCD', tx: GREEN2 },
    piaui:     { bg: GREEN_BG, bd: 'AEDDCD', tx: GREEN2 },
    estado:    { bg: GREEN_BG, bd: 'AEDDCD', tx: GREEN2 },
    municipio: { bg: YELLOW_BG,bd: 'F1D695', tx: '9A6A00' },
  }
  const c = cfg[variant]
  const h = 1.55
  s.addShape('roundRect', { x, y, w, h, fill: { color: c.bg }, line: { color: c.bd, width: 0.6 }, rectRadius: 0.08 })
  /* barra de acento superior na cor do território — reforça a identidade do comparativo */
  s.addShape('roundRect', { x: x + w / 2 - 0.32, y: y + 0.14, w: 0.64, h: 0.045, fill: { color: c.tx }, rectRadius: 0.022 })
  /* .local — rótulo em maiúsculas na cor do território */
  s.addText(label.toUpperCase(), { x, y: y + 0.26, w, h: 0.26, fontSize: 10, bold: true, color: c.tx, fontFace: FONT_BODY, align: 'center', charSpacing: 1.2 })
  /* .taxa */
  s.addText(value, { x, y: y + 0.54, w, h: 0.62, fontSize: 38, bold: true, color: c.tx, fontFace: FONT_TITLE, align: 'center', charSpacing: -0.5 })
  /* underline centralizado na cor do território */
  s.addShape('roundRect', { x: x + w / 2 - 0.28, y: y + 1.16, w: 0.56, h: 0.03, fill: { color: c.tx }, rectRadius: 0.015 })
  /* .unidade */
  s.addText(unit, { x, y: y + 1.22, w, h: 0.24, fontSize: 9, color: MUTED, fontFace: FONT_BODY, align: 'center' })
}

/* tabela — corresponde a .table-wrap do HTML:
   thead teal, tbody alternado #f8f5ef, padding 11px 18px */
function addTabela(s: pptxgen.Slide, x: number, y: number, w: number, headers: string[], rows: string[][], colW: number[], accent: string = TEAL, rowH: number = 0.32): number {
  /* fina régua de destaque por seção no topo da tabela (identidade de cor, sem prejudicar a leitura) */
  s.addShape('rect', { x, y: y - 0.045, w, h: 0.045, fill: { color: accent } })
  const hRow: pptxgen.TableCell[] = headers.map((h, ci) => ({
    text: h.toUpperCase(),
    options: { bold: true, color: SURFACE, fill: { color: NAVY }, fontSize: 9.5, fontFace: FONT_BODY, align: ci === 0 ? 'left' : 'center', valign: 'middle', charSpacing: 0.6 },
  }))
  const dRows: pptxgen.TableRow[] = rows.map((r, ri) =>
    r.map((c, ci) => ({
      text: c,
      options: { fontSize: 11, bold: ci > 0, color: ci > 0 ? NAVY : INK, fontFace: FONT_BODY, fill: { color: ri % 2 === 0 ? SURFACE : 'F6F3EC' }, align: ci === 0 ? 'left' : 'center', valign: 'middle' },
    }))
  )
  s.addTable([hRow, ...dRows], { x, y, w, colW, border: { type: 'solid', color: LINE2, pt: 0.5 }, rowH })
  /* devolve a altura ocupada para posicionar elementos seguintes sem sobreposição */
  return (rows.length + 1) * rowH
}

/* gráfico de evolução — desenhado à mão (shapes) para renderizar igual em qualquer
   visualizador. Colunas por ano: rótulo do ano embaixo, valor no topo de cada barra.
   Escala a partir de 0, com a maior barra preenchendo a área — comparação clara entre anos. */
function addEvolutionChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, labels: string[], values: number[], color: string,
  fmtVal: (n: number) => string = fmt,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: w - 0.44, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  /* régua de acento sob o título — assinatura de cor consistente com os cards */
  s.addShape('roundRect', { x: x + 0.22, y: y + 0.46, w: 0.44, h: 0.028, fill: { color }, rectRadius: 0.014 })

  const n = values.length
  if (!n) return
  const padL = 0.3, padR = 0.3, padTop = 0.74, padBot = 0.4
  const plotX = x + padL, plotW = w - padL - padR
  const plotTop = y + padTop, plotBot = y + h - padBot, plotH = plotBot - plotTop
  /* linha de base */
  s.addShape('rect', { x: plotX, y: plotBot, w: plotW, h: 0.012, fill: { color: LINE } })

  const vmax = Math.max(...values, 1)
  const slot = plotW / n
  const barW = Math.min(slot * 0.5, 1.0)
  values.forEach((v, i) => {
    const cx = plotX + slot * (i + 0.5)
    const bh = Math.max((v / vmax) * plotH, 0.04)
    const bx = cx - barW / 2, by = plotBot - bh
    /* trilho de fundo (altura total do plot) — dá base e ritmo às colunas */
    s.addShape('roundRect', { x: bx, y: plotTop, w: barW, h: plotH, fill: { color: LINE2 }, line: { type: 'none' }, rectRadius: 0.03 })
    /* gradiente de tom por barra (mais recente = mais forte) */
    const transp = Math.round(40 - (i / Math.max(n - 1, 1)) * 30)
    s.addShape('roundRect', { x: bx, y: by, w: barW, h: bh, fill: { color, transparency: transp }, rectRadius: 0.03 })
    /* valor no topo */
    s.addText(fmtVal(v), { x: cx - slot / 2, y: by - 0.26, w: slot, h: 0.22, fontSize: 9.5, bold: true, color: INK, fontFace: FONT_BODY, align: 'center' })
    /* rótulo do ano */
    s.addText(labels[i], { x: cx - slot / 2, y: plotBot + 0.06, w: slot, h: 0.22, fontSize: 10, color: MUTED, fontFace: FONT_BODY, align: 'center' })
  })
}

/* gráfico de linhas (multi-série) — desenhado à mão com shapes (linhas + pontos),
   para renderizar igual em qualquer visualizador. Espelha o padrão do lineChartCausas
   do relatório HTML: eixo X por ano, legenda no topo, ponto e rótulo de valor por ano.
   Segmentos ascendentes são tratados com flipV (pptxgen desenha a linha no sentido da box). */
function addMultiLineChartCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  title: string, labels: string[],
  series: { name: string; color: string; values: number[] }[],
  fmtVal: (n: number) => string = fmt,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })

  /* legenda (canto superior direito) — marcador + nome por série, só se houver mais de uma.
     Desenhada antes do título para sabermos sua borda esquerda e evitar sobreposição. */
  let legendLeft = x + w - 0.22
  if (series.length > 1) {
    let lgX = x + w - 0.24
    ;[...series].reverse().forEach(se => {
      const tw = 0.072 * se.name.length + 0.14
      lgX -= tw
      s.addText(se.name, { x: lgX, y: y + 0.16, w: tw, h: 0.24, fontSize: 9.5, bold: true, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
      lgX -= 0.18
      s.addShape('rect', { x: lgX, y: y + 0.275, w: 0.14, h: 0.045, fill: { color: se.color } })
      s.addShape('ellipse', { x: lgX + 0.04, y: y + 0.245, w: 0.1, h: 0.1, fill: { color: se.color } })
      lgX -= 0.24
    })
    legendLeft = lgX + 0.24
  }

  /* título — limitado à borda esquerda da legenda (com folga) e com auto-shrink p/ caber em 1 linha */
  const titleW = Math.max(0.6, legendLeft - 0.12 - (x + 0.22))
  s.addText(title, { x: x + 0.22, y: y + 0.16, w: titleW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, fit: 'shrink' })
  /* régua de acento sob o título (cor da série principal) — consistente com o gráfico de barras */
  s.addShape('roundRect', { x: x + 0.22, y: y + 0.47, w: 0.44, h: 0.028, fill: { color: series[0]?.color ?? INK }, rectRadius: 0.014 })

  const n = labels.length
  if (!n) return
  const padL = 0.34, padR = 0.34, padTop = 0.8, padBot = 0.46
  const plotX = x + padL, plotW = w - padL - padR
  const plotTop = y + padTop, plotBot = y + h - padBot, plotH = plotBot - plotTop

  const vmax = Math.max(...series.flatMap(se => se.values), 1)

  /* linhas de grade horizontais (a última é a base do eixo) */
  const grid = 3
  for (let g = 0; g <= grid; g++) {
    const gy = plotTop + (plotH / grid) * g
    s.addShape('rect', { x: plotX, y: gy, w: plotW, h: 0.008, fill: { color: g === grid ? LINE : LINE2 } })
  }

  const px = (i: number) => (n > 1 ? plotX + (plotW / (n - 1)) * i : plotX + plotW / 2)
  const py = (v: number) => plotBot - (v / vmax) * plotH

  /* segmentos de linha por série — desenhados como retângulos finos rotacionados,
     pois addShape('line', { flipV }) não renderiza de forma confiável no pptxgenjs */
  const lineThickness = 0.028
  series.forEach(se => {
    for (let i = 0; i < n - 1; i++) {
      const x1 = px(i), y1 = py(se.values[i])
      const x2 = px(i + 1), y2 = py(se.values[i + 1])
      const dx = x2 - x1, dy = y2 - y1
      const len = Math.sqrt(dx * dx + dy * dy)
      if (len === 0) continue
      const angle = Math.atan2(dy, dx)
      /* o retângulo é desenhado a partir do ponto médio (pptxgen rotaciona ao redor do centro):
         posicionamos a box centrada no segmento e a rotacionamos pelo ângulo */
      const midX = (x1 + x2) / 2, midY = (y1 + y2) / 2
      s.addShape('roundRect', {
        x: midX - len / 2, y: midY - lineThickness / 2, w: len, h: lineThickness,
        fill: { color: se.color }, line: { type: 'none' },
        rectRadius: lineThickness / 2,
        rotate: (angle * 180) / Math.PI,
      })
    }
  })

  /* pontos + rótulos de valor (depois das linhas, para ficarem por cima) */
  series.forEach((se, si) => {
    se.values.forEach((v, i) => {
      const cx = px(i), cy = py(v)
      s.addShape('ellipse', { x: cx - 0.06, y: cy - 0.06, w: 0.12, h: 0.12, fill: { color: SURFACE }, line: { color: se.color, width: 1.5 } })
      /* primeira série rotula acima do ponto, demais abaixo — evita sobreposição */
      const above = si === 0
      s.addText(fmtVal(v), { x: cx - 0.45, y: above ? cy - 0.28 : cy + 0.08, w: 0.9, h: 0.2, fontSize: 8.5, bold: true, color: se.color, fontFace: FONT_BODY, align: 'center' })
    })
  })

  /* rótulos do eixo X (anos) */
  labels.forEach((lb, i) => {
    const cx = px(i)
    s.addText(lb, { x: cx - 0.45, y: plotBot + 0.1, w: 0.9, h: 0.2, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, align: 'center' })
  })
}

/* vacina-card — corresponde a .vacina-card do HTML:
   .verde (GREEN) se >=80%, .laranja (ORANGE) se <80% */
function addVacinaCard(s: pptxgen.Slide, x: number, y: number, w: number, label: string, pctVal: number | null, ano: number | string) {
  const ok = (pctVal ?? 0) >= 80
  const bg = ok ? GREEN : ORANGE
  const bgDeep = ok ? GREEN2 : ORANGE_D
  const h = 0.86
  s.addShape('roundRect', { x, y, w, h, fill: { color: bg }, rectRadius: 0.07 })
  /* faixa inferior mais escura — dá base ao cartão e apoia o ano */
  s.addShape('rect', { x, y: y + h - 0.22, w, h: 0.22, fill: { color: bgDeep } })
  s.addShape('roundRect', { x, y: y + h - 0.14, w, h: 0.14, fill: { color: bgDeep }, rectRadius: 0.07 })
  /* ponto de status no canto — anel branco translúcido */
  s.addShape('ellipse', { x: x + w - 0.28, y: y + 0.12, w: 0.14, h: 0.14, fill: { color: SURFACE, transparency: 45 }, line: { color: SURFACE, width: 0.75, transparency: 30 } })
  s.addText(label, { x: x + 0.16, y: y + 0.08, w: w - 0.46, h: 0.24, fontSize: 9, bold: true, color: SURFACE, fontFace: FONT_BODY, valign: 'middle' })
  s.addText(pctVal === null ? '—' : pct(pctVal), { x: x + 0.16, y: y + 0.31, w: w - 0.3, h: 0.3, fontSize: 19, bold: true, color: SURFACE, fontFace: FONT_TITLE, charSpacing: -0.3 })
  s.addText(String(ano), { x: x + 0.16, y: y + 0.63, w: w - 0.3, h: 0.18, fontSize: 8, bold: true, color: WHITE_78, fontFace: FONT_BODY, charSpacing: 0.4 })
}

/* insight-card — corresponde a .insight-card do HTML:
   fundo navy gradient, círculo decorativo, badge laranja numerado */
function addInsightCard(s: pptxgen.Slide, x: number, y: number, w: number, idx: number, titulo: string, texto: string) {
  const h = 1.22
  s.addShape('roundRect', { x, y, w, h, fill: { color: NAVY_DEEP }, rectRadius: 0.08 })
  /* círculo decorativo laranja de baixa opacidade no canto — profundidade sutil */
  s.addShape('ellipse', { x: x + w - 1.0, y: y - 0.5, w: 1.3, h: 1.3, fill: { color: ORANGE, transparency: 93 } })
  /* barra de acento laranja à esquerda */
  s.addShape('roundRect', { x: x + 0.08, y: y + 0.16, w: 0.06, h: h - 0.32, fill: { color: ORANGE }, rectRadius: 0.03 })
  /* badge numerado (.insight-num) */
  s.addShape('roundRect', { x: x + 0.28, y: y + 0.22, w: 0.46, h: 0.46, fill: { color: ORANGE }, rectRadius: 0.09 })
  s.addText(String(idx), { x: x + 0.28, y: y + 0.22, w: 0.46, h: 0.46, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  /* h4 */
  s.addText(titulo, { x: x + 0.92, y: y + 0.18, w: w - 1.16, h: 0.3, fontSize: 13, bold: true, color: SURFACE, fontFace: FONT_TITLE })
  /* underline curto laranja sob o título */
  s.addShape('roundRect', { x: x + 0.93, y: y + 0.5, w: 0.38, h: 0.028, fill: { color: ORANGE }, rectRadius: 0.014 })
  /* p */
  s.addText(texto, { x: x + 0.92, y: y + 0.58, w: w - 1.16, h: 0.56, fontSize: 11, color: WHITE_78, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.15 })
}

/* carta — corresponde a .carta do HTML:
   fundo navy, barra esquerda (gradient verde→laranja→azul), bullets */
function addCarta(s: pptxgen.Slide, x: number, y: number, w: number, bullets: string[]) {
  const h = 1.9
  s.addShape('roundRect', { x, y, w, h, fill: { color: NAVY_DEEP }, rectRadius: 0.08 })
  /* círculo decorativo verde de baixa opacidade no canto — profundidade sutil */
  s.addShape('ellipse', { x: x + w - 1.6, y: y - 0.9, w: 2.2, h: 2.2, fill: { color: GREEN, transparency: 94 } })
  /* .carta-accent — barra vertical com gradient verde→amarelo→laranja (fatias) */
  const segH = h / 3
  ;[GREEN, YELLOW, ORANGE].forEach((c, i) => s.addShape('rect', { x, y: y + i * segH, w: 0.07, h: segH + 0.02, fill: { color: c } }))
  /* h3 */
  s.addText('Mensagem aos gestores', { x: x + 0.3, y: y + 0.2, w: w - 0.6, h: 0.32, fontSize: 14, bold: true, color: SURFACE, fontFace: FONT_TITLE })
  s.addShape('roundRect', { x: x + 0.31, y: y + 0.54, w: 0.45, h: 0.028, fill: { color: GREEN_L }, rectRadius: 0.014 })
  /* .carta-lista */
  const bs = bullets.length ? bullets.slice(0, 3) : ['Os indicadores consolidados subsidiam o planejamento das ações de primeira infância no Ceará.']
  bs.forEach((b, i) => {
    const by = y + 0.72 + i * 0.38
    /* seta de bullet na cor de destaque + texto */
    s.addText('→', { x: x + 0.3, y: by, w: 0.28, h: 0.32, fontSize: 11, bold: true, color: GREEN_L, fontFace: FONT_BODY, valign: 'top' })
    s.addText(b, { x: x + 0.58, y: by, w: w - 0.86, h: 0.36, fontSize: 11, color: WHITE_90, fontFace: FONT_BODY, valign: 'top' })
  })
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 1 · CAPA (.capa-ce)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCapa(pres: pptxgen, d: CeReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER_COVER }
  const isEst = d.escopo === 'estadual'

  /* ── .capa-band ── faixa teal com gradient horizontal (102deg #0C8F86→#16A38C→#3BB46A) */
  const BAND_H = 1.62
  addGradientBand(s, 0, 0, PW, BAND_H, [
    { pos: 0, color: '0C8F86' }, { pos: 0.46, color: '16A38C' }, { pos: 1, color: '3BB46A' },
  ])

  /* .ring — círculo decorativo translúcido no canto superior direito */
  s.addShape('ellipse', { x: 10.7, y: -1.45, w: 3.3, h: 3.3, fill: { color: SURFACE, transparency: 90 } })

  /* .capa-curve — dome branco que recorta a base da faixa (elipse larga e rasa) */
  s.addShape('ellipse', { x: (PW - 22) / 2, y: BAND_H - 0.27, w: 22, h: 1.6, fill: { color: PAPER_COVER } })

  /* ── .capa-top · logos à esquerda ── */
  const logoBranca = loadImg('pmfbranca.png')   // 996×361
  const logoPref   = loadImg('image.png')       // 6743×2288
  let lx = MX
  if (logoBranca) {
    const h = 0.5, w = h * (996 / 361)
    s.addImage({ data: logoBranca, x: lx, y: (BAND_H - h) / 2 - 0.02, w, h })
    lx += w + 0.3
  }
  /* divisória vertical translúcida */
  s.addShape('rect', { x: lx, y: 0.46, w: 0.012, h: 0.6, fill: { color: SURFACE, transparency: 64 } })
  lx += 0.26
  if (logoPref) {
    const h = 0.72, w = h * (6743 / 2288)
    s.addImage({ data: logoPref, x: lx, y: (BAND_H - h) / 2 - 0.02, w, h })
  }

  /* ── .capa-body ── */
  /* .capa-lei-chip (pílula laranja) */
  s.addShape('roundRect', { x: MX, y: 2.05, w: 1.98, h: 0.38, fill: { color: ORANGE }, rectRadius: 0.19 })
  s.addText('Lei nº 11.633/2026', { x: MX, y: 2.05, w: 1.98, h: 0.38, fontSize: 10, bold: true, color: SURFACE, fontFace: FONT_BODY, align: 'center', valign: 'middle', charSpacing: 0.5 })

  /* .capa-eyebrow (linha + rótulo) */
  s.addShape('line', { x: MX, y: 2.78, w: 0.38, h: 0, line: { color: ORANGE, width: 3 } })
  s.addText(`Relatório ${isEst ? 'Estadual' : 'Municipal'}`.toUpperCase(), { x: MX + 0.52, y: 2.66, w: 6, h: 0.26, fontSize: 11, bold: true, color: ORANGE, fontFace: FONT_BODY, charSpacing: 2.4 })

  /* h1 — .pre (navy) + .name (laranja) */
  s.addText(isEst ? 'Relatório Integrado do' : 'Município de', { x: MX, y: 3.0, w: 10, h: 0.4, fontSize: 19, color: INK, fontFace: FONT_TITLE })
  s.addText(isEst ? 'Estado do Ceará' : d.local, { x: MX - 0.03, y: 3.36, w: 11.5, h: 1.0, fontSize: 46, bold: true, color: ORANGE, fontFace: FONT_TITLE, charSpacing: -0.5 })

  /* .capa-lead */
  s.addText('Análise de nascidos vivos, mortalidade materna e infantil e cobertura vacinal da primeira infância.', { x: MX, y: 4.5, w: 7.4, h: 0.55, fontSize: 13, color: MUTED, fontFace: FONT_BODY, lineSpacingMultiple: 1.4 })

  /* .capa-meta (3 colunas) */
  const metaY = 5.2, metaW = 7.9, itemW = metaW / 3
  s.addShape('roundRect', { x: MX, y: metaY, w: metaW, h: 1.04, fill: { color: SURFACE, transparency: 22 }, line: { color: 'E2E8EE', width: 0.5 }, rectRadius: 0.08 })
  const meta = [
    { label: 'Período de Referência', value: d.mesAno },
    { label: isEst ? 'Abrangência' : 'Município', value: isEst ? 'Estado do Ceará' : d.local },
    { label: 'Fontes', value: 'SIM · SINASC · RNDS' },
  ]
  meta.forEach((m, i) => {
    const mx = MX + i * itemW
    s.addText(m.label.toUpperCase(), { x: mx + 0.2, y: metaY + 0.16, w: itemW - 0.34, h: 0.2, fontSize: 7.5, bold: true, color: '9AA8B4', fontFace: FONT_BODY, charSpacing: 1.4 })
    s.addText(m.value, { x: mx + 0.2, y: metaY + 0.46, w: itemW - 0.34, h: 0.4, fontSize: 13, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'top' })
    if (i < 2) s.addShape('line', { x: mx + itemW, y: metaY + 0.16, w: 0, h: 0.72, line: { color: 'E8EEF3', width: 0.5 } })
  })

  /* ── .capa-bottom ── */
  s.addText('Fortaleza Inclusiva', { x: MX, y: 6.62, w: 5, h: 0.3, fontSize: 14, bold: true, color: TEAL, fontFace: FONT_TITLE })

  /* dots + chip "Gerado em" (alinhados à direita) */
  const chipW = 1.95, chipX = PW - MX - chipW
  const dotR = 0.18, dotGap = 0.14
  const dotsW = dotR * 3 + dotGap * 2
  let dotX = (PW - MX) - dotsW
  ;[GREEN, ORANGE, BLUE].forEach(c => {
    s.addShape('ellipse', { x: dotX, y: 6.34, w: dotR, h: dotR, fill: { color: c } })
    dotX += dotR + dotGap
  })
  s.addShape('roundRect', { x: chipX, y: 6.66, w: chipW, h: 0.36, fill: { color: TEAL }, rectRadius: 0.18 })
  s.addText(`Gerado em ${d.dataGeracao}`, { x: chipX, y: 6.66, w: chipW, h: 0.36, fontSize: 9, bold: true, color: SURFACE, fontFace: FONT_BODY, align: 'center', valign: 'middle' })

  /* ── .brand-strip · barra inferior 4-cores ── */
  const stripY = PH - 0.09
  const segs: [number, number, string][] = [
    [0, 0.28, TEAL], [0.28, 0.52, GREEN_L], [0.52, 0.78, ORANGE], [0.78, 1, BLUE],
  ]
  segs.forEach(([a, b, c]) => s.addShape('rect', { x: PW * a, y: stripY, w: PW * (b - a) + 0.02, h: 0.09, fill: { color: c } }))
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 2 · PANORAMA GERAL
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlidePanorama(pres: pptxgen, d: CeReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, d.local, d.mesAno)
  addBrandStrip(s)
  addSec(s, '✦', C_GOLD, 'Síntese', 'Panorama Geral', 'Leitura integrada dos indicadores e principais pontos de atenção')

  /* .lead — texto integral (cap generoso só como rede de segurança) */
  const leadFull = n.resumoExecutivo || `Este relatório consolida indicadores da primeira infância ${d.escopo === 'estadual' ? 'do estado do Ceará' : `do município de ${d.local}`} — nascidos vivos, mortalidade materna e infantil (SIM/DATASUS) e cobertura vacinal (RNDS) — orientando a priorização de ações intersetoriais.`
  const lead = leadFull.length > 620 ? leadFull.slice(0, 617).replace(/\s+\S*$/, '') + '…' : leadFull
  s.addText(lead, { x: MX, y: 1.45, w: CW, h: 1.3, fontSize: 11, color: INK, fontFace: FONT_BODY, lineSpacingMultiple: 1.3, valign: 'top' })

  /* .destaque-grid (4 cards) */
  const cw = 2.75, cgap = 0.32
  const tw = cw * 4 + cgap * 3
  const tx = (PW - tw) / 2
  const cardsY = 2.92
  addDestaque(s, tx, cardsY, cw, 'Nascidos vivos', fmt(d.nascTotalRecente), d.nascAnoRecente ? `registros · ${d.nascAnoRecente}` : '', C_PURPLE)
  addDestaque(s, tx + (cw + cgap), cardsY, cw, 'Cobertura vacinal média', dec(d.vacMediaPct) + '%', d.vacAno ? `média das vacinas · ${d.vacAno}` : '', C_GREEN)
  addDestaque(s, tx + (cw + cgap) * 2, cardsY, cw, 'Mortalidade materna', dec(d.matMun), `óbitos / 100 mil NV${d.matAnoRecente ? ` · ${d.matAnoRecente}` : ''}`, C_YELLOW)
  addDestaque(s, tx + (cw + cgap) * 3, cardsY, cw, 'Mortalidade infantil', dec(d.infMun), `óbitos / 1.000 NV${d.infAnoRecente ? ` · ${d.infAnoRecente}` : ''}`, ORANGE)

  /* .fontes-box */
  s.addText('DE ONDE VÊM ESTES INDICADORES', { x: MX, y: 4.55, w: CW, h: 0.2, fontSize: 9, bold: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.4 })
  const fontes = [
    ['Nascidos vivos', 'Sistema de Informações sobre Nascidos Vivos — SINASC.'],
    ['Mortalidade materna e infantil', 'Sistema de Informação sobre Mortalidade — SIM (DATASUS / Ministério da Saúde).'],
    ['Cobertura vacinal', 'Rede Nacional de Dados em Saúde — RNDS.'],
  ]
  fontes.forEach(([f, dsc], i) => {
    const fy = 4.83 + i * 0.34
    s.addShape('rect', { x: MX, y: fy, w: CW, h: 0.3, fill: { color: i % 2 === 0 ? SURFACE : 'F0F5F8' }, rectRadius: 0.02 })
    s.addText(f, { x: MX + 0.14, y: fy, w: 2.6, h: 0.3, fontSize: 10, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
    s.addText(dsc, { x: MX + 2.8, y: fy, w: CW - 3.0, h: 0.3, fontSize: 10, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
  })

  s.addText('Síntese gerada por inteligência artificial a partir dos dados consolidados. Os números são extraídos diretamente das bases oficiais; a análise textual destaca prioridades.', { x: MX, y: 6.05, w: CW, h: 0.3, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 3 · NASCIDOS VIVOS
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideNascidos(pres: pptxgen, d: CeReportData, n?: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, d.local, d.mesAno)
  addBrandStrip(s)
  addSec(s, '1', C_PURPLE, 'Natalidade', 'Nascidos Vivos', 'Evolução anual · Fonte: SINASC')

  /* coluna esquerda — cards empilhados */
  const cardW = 3.3
  addStatCard(s, MX, 1.45, cardW, `Nascidos vivos${d.nascAnoRecente ? ` (${d.nascAnoRecente})` : ''}`, fmt(d.nascTotalRecente), 'registros no período', C_PURPLE)
  const varC = d.nascVariacao != null && d.nascVariacao >= 0 ? GREEN : RED
  const varV = d.nascVariacao != null ? `${d.nascVariacao >= 0 ? '+' : ''}${dec(d.nascVariacao)}%` : '—'
  addStatCard(s, MX, 2.8, cardW, 'Variação vs. ano anterior', varV, '', varC)

  /* coluna direita — gráfico de linha (evolução anual) */
  const tableX = MX + cardW + 0.45
  const tableW = PW - tableX - MX
  let fonteY = 4.4
  if (d.nascPorAno.length) {
    addEvolutionChartCard(s, tableX, 1.45, tableW, 2.8,
      `Evolução anual de nascidos vivos (${d.nascPorAno[0].ano}–${d.nascPorAno.at(-1)!.ano})`,
      d.nascPorAno.map(r => String(r.ano)), d.nascPorAno.map(r => r.total), C_PURPLE, fmt)
  }

  /* fontes + iaNote */
  const fonteH = n?.notas?.nascidos ? 0.95 : 0.6
  s.addShape('rect', { x: MX, y: fonteY, w: CW, h: fonteH, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  s.addShape('rect', { x: MX, y: fonteY, w: 0.05, h: fonteH, fill: { color: GOLD } })
  s.addText('Fonte dos dados', { x: MX + 0.18, y: fonteY + 0.06, w: 3, h: 0.2, fontSize: 7, bold: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.3 })
  s.addText('Nascidos vivos — Sistema de Informações sobre Nascidos Vivos — SINASC.', { x: MX + 0.18, y: fonteY + 0.28, w: CW - 0.36, h: 0.2, fontSize: 8, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.3 })
  if (n?.notas?.nascidos) {
    s.addText(`Apontamento: ${n.notas.nascidos}`, { x: MX + 0.18, y: fonteY + 0.5, w: CW - 0.36, h: 0.32, fontSize: 8, italic: true, color: INK, fontFace: FONT_BODY, valign: 'top', charSpacing: 0.3 })
  }
  addFooter(s)
}

// HACK: as funções de slide que usam n são chamadas com narrative como argumento
// mas addSlideNascidos, addSlideMaterna, etc não recebem n por enquanto.
// Para evitar duplicação, vamos re-declarar com parâmetro opcional.

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 4 · MORTALIDADE MATERNA
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideMaterna(pres: pptxgen, d: CeReportData, n?: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, d.local, d.mesAno)
  addBrandStrip(s)
  addSec(s, '2', C_YELLOW, 'Vigilância', 'Mortalidade Materna', `Comparativo Brasil × Ceará${d.escopo === 'estadual' ? '' : ' × Município'} · taxa por 100 mil NV`)

  const isEst = d.escopo === 'estadual'
  const comps = isEst
    ? [{ l: 'Brasil', e: 'brasil' as const, v: d.matBrasil }, { l: 'Ceará', e: 'ceara' as const, v: d.matMun }]
    : [{ l: 'Brasil', e: 'brasil' as const, v: d.matBrasil }, { l: 'Ceará', e: 'ceara' as const, v: d.matCeara }, { l: d.local, e: 'municipio' as const, v: d.matMun }]
  const cw = isEst ? 4.5 : 3.3, cgap = 0.5
  const ctw = comps.length * cw + (comps.length - 1) * cgap
  const cx = (PW - ctw) / 2

  /* retângulo branco em volta dos cards + legenda */
  s.addShape('rect', { x: MX, y: 1.32, w: CW , h: 2.00, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  comps.forEach((c, i) => addCompCard(s, cx + i * (cw + cgap), 1.4, cw, c.l, dec(c.v), 'óbitos / 100 mil NV', c.e))

  if (d.matAnoRecente) {
    s.addText(`Dados referentes ao ano de ${d.matAnoRecente} · Fonte: SIM/DATASUS (Ministério da Saúde).`, { x: MX + 0.1, y: 3.05, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.3 })
  }

  /* stat-grid cols-2 */
  const sw = 4.5, sgap = 0.5
  const stw = sw * 2 + sgap
  const sx = (PW - stw) / 2
  addStatCard(s, sx, 3.55, sw, `Óbitos maternos${d.matAnoRecente ? ` (${d.matAnoRecente})` : ''}`, fmt(d.matObitos), 'No período de referência', ORANGE)
  const tC = d.matTendencia === 'down' ? GREEN : d.matTendencia === 'up' ? RED : YELLOW
  addStatCard(s, sx + sw + sgap, 3.55, sw, 'Variação', d.matTendLabel, '', tC)

  if (d.matPorAno.length) {
    addEvolutionChartCard(s, MX, 4.95, CW, 1.95,
      `Evolução histórica da taxa de mortalidade materna (${d.matPorAno[0].ano}–${d.matPorAno.at(-1)!.ano})`,
      d.matPorAno.map(r => String(r.ano)), d.matPorAno.map(r => r.taxa), C_YELLOW, dec)
  }

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 5 · MORTALIDADE INFANTIL
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideInfantil(pres: pptxgen, d: CeReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, d.local, d.mesAno)
  addBrandStrip(s)
  addSec(s, '3', C_YELLOW, 'Vigilância', 'Mortalidade Infantil', `Comparativo Brasil × Ceará${d.escopo === 'estadual' ? '' : ' × Município'} · óbitos por grupo etário e causas evitáveis`)

  const isEst = d.escopo === 'estadual'
  const comps = isEst
    ? [{ l: 'Brasil', e: 'brasil' as const, v: d.infBrasil }, { l: 'Ceará', e: 'ceara' as const, v: d.infMun }]
    : [{ l: 'Brasil', e: 'brasil' as const, v: d.infBrasil }, { l: 'Ceará', e: 'ceara' as const, v: d.infCeara }, { l: d.local, e: 'municipio' as const, v: d.infMun }]
  const cw = isEst ? 4.5 : 3.3, cgap = 0.5
  const ctw = comps.length * cw + (comps.length - 1) * cgap
  const cx = (PW - ctw) / 2

  /* retângulo branco em volta dos cards + legenda */
  s.addShape('rect', { x: MX - 0.1, y: 1.32, w: CW + 0.2, h: 2.08, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  comps.forEach((c, i) => addCompCard(s, cx + i * (cw + cgap), 1.4, cw, c.l, dec(c.v), 'óbitos / 1.000 NV', c.e))

  if (d.infAnoRecente) {
    s.addText(`Dados referentes ao ano de ${d.infAnoRecente} · Fonte: SIM/DATASUS (Ministério da Saúde).`, { x: MX + 0.1, y: 3.05, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.3 })
  }

  if (d.infTable.length) {
    s.addText(`Óbitos por grupo etário e causas evitáveis${d.infAnoRecente ? ` (${d.infAnoRecente})` : ''}`, { x: MX, y: 3.55, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, charSpacing: 0.3 })
    addTabela(s, MX, 3.9, CW, ['Grupo etário', 'Óbitos totais', 'Causas evitáveis', '% evitáveis'],
      d.infTable.map(r => [r.grupo, fmt(r.obitos), fmt(r.evitaveis), pct(r.pctEvit)]),
      [CW * 0.3, CW * 0.2, CW * 0.25, CW * 0.25], C_YELLOW)
  }

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 6 · COBERTURA VACINAL
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideVacinas(pres: pptxgen, d: CeReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, d.local, d.mesAno)
  addBrandStrip(s)
  addSec(s, '4', C_GREEN, 'Imunização', 'Cobertura Vacinal', `Cobertura por imunobiológico${d.vacAno ? ` · ${d.vacAno}` : ''} · Fonte: RNDS`)

  s.addText('A cobertura vacinal é um índice e pode ultrapassar 100%. Cartões em verde indicam cobertura ≥ 80%.', { x: MX, y: 1.35, w: CW, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })

  const cols = 4, vw = 2.75, vgap = 0.25
  const vtw = cols * vw + (cols - 1) * vgap
  let vx = (PW - vtw) / 2

  let cardY = 1.65
  d.vacinaGrupos.forEach((g) => {
    s.addText(g.titulo.toUpperCase(), { x: vx, y: cardY, w: vtw, h: 0.2, fontSize: 8, bold: true, color: INK, fontFace: FONT_BODY, charSpacing: 0.3 })
    cardY += 0.26
    const items = g.items.slice(0, 8)
    const ch = 0.85
    items.forEach((v, i) => {
      const col = i % cols, row = Math.floor(i / cols)
      const cx = vx + col * (vw + vgap), cy = cardY + row * (ch + 0.12)
      addVacinaCard(s, cx, cy, vw, v.label, v.pct, d.vacAno ?? '')
    })
    cardY += Math.ceil(items.length / cols) * (ch + 0.12) + 0.06
  })

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 7 · CADÚNICO — PERFIL ETÁRIO (FORTALEZA)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCadFaixa(pres: pptxgen, cad: CeCadUnico, local: string, mesAno: string) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, local, mesAno)
  addBrandStrip(s)
  addSec(s, '5', C_PURPLE, 'Inclusão Social', 'CadÚnico · Perfil Etário', 'Pessoas cadastradas no Cadastro Único por faixa etária — Fortaleza')

  s.addText(`Os dados do CadÚnico referem-se ao município de Fortaleza${cad.referencia ? ` · referência ${cad.referencia}` : ''} · Fonte: Cadastro Único (MDS).`, { x: MX, y: 1.35, w: CW, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.3 })

  /* ── COLUNA ESQUERDA · tabela por faixa etária ───────────────────────────── */
  const colL = MX, colLW = 5.9
  if (cad.porFaixa.length) {
    s.addText(`Pessoas por faixa etária${cad.referencia ? ` (${cad.referencia})` : ''}`, { x: colL, y: 1.65, w: colLW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    /* altura de linha adaptativa para nunca passar do rodapé (área útil até ~6.8) */
    const tableTop = 1.95
    const rowH = Math.min(0.34, (6.75 - tableTop) / (cad.porFaixa.length + 1))
    addTabela(s, colL, tableTop, colLW, ['Faixa Etária', 'Total', '%'],
      cad.porFaixa.map(f => [`${f.faixa} anos`, fmt(f.total), pct(f.pct)]),
      [colLW * 0.42, colLW * 0.34, colLW * 0.24], C_PURPLE, rowH)
  }

  /* ── COLUNA DIREITA · total + indicadores de vulnerabilidade ─────────────── */
  const colR = MX + colLW + 0.45, colRW = PW - colR - MX
  addStatCard(s, colR, 1.6, colRW, 'Pessoas cadastradas', fmt(cad.totalCadastrados), cad.referencia ? `no CadÚnico · ${cad.referencia}` : '', C_PURPLE)

  s.addText(`Indicadores de vulnerabilidade${cad.referencia ? ` (${cad.referencia})` : ''}`, { x: colR, y: 3.0, w: colRW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  addStatCard(s, colR, 3.3, colRW, 'Pessoas com deficiência', fmt(cad.pcd), 'cadastradas (PCD)', C_NAVY)
  addStatCard(s, colR, 4.55, colRW, 'Famílias em pobreza / BF', fmt(cad.familiasPobreza), `${fmt(cad.pessoasPobreza)} pessoas`, ORANGE)
  addStatCard(s, colR, 5.8, colRW, 'Famílias unipessoais', pct(cad.pctUnipessoais), 'do total de famílias', YELLOW)

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 8 · CADÚNICO — GRUPOS DE ATENÇÃO (FORTALEZA)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCadGrupos(pres: pptxgen, cad: CeCadUnico, local: string, mesAno: string) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, local, mesAno)
  addBrandStrip(s)
  addSec(s, '6', C_ORANGE, 'Inclusão Social', 'CadÚnico · Grupos de Atenção', 'Grupos de atenção, pessoas com deficiência e pobreza — Fortaleza')

  const gf = (frag: string) => cad.porGrupo.find(g => norm(g.grupo).includes(frag))
  const gCata = gf('catador')
  const gRua = gf('situacao')

  /* coluna direita — cards empilhados */
  const colR = MX + 5.9 + 0.45, colRW = PW - colR - MX
  addStatCard(s, colR, 1.5, colRW, 'Catadores de material reciclável', fmt(gCata?.total ?? 0), 'famílias cadastradas', C_ORANGE)
  addStatCard(s, colR, 2.85, colRW, 'Famílias em situação de rua', fmt(gRua?.total ?? cad.situacaoRua), 'famílias cadastradas', C_PINK)
  addStatCard(s, colR, 4.2, colRW, 'Fam. sit. rua c/ Bolsa Família', fmt(cad.situacaoRuaBolsaFamilia), 'famílias beneficiárias', C_NAVY)

  /* coluna esquerda — tabela */
  const gt = cad.porGrupo.filter(g => g !== gCata && g !== gRua).slice(0, 10)
  if (gt.length) {
    s.addText(`Demais grupos de atenção${cad.referencia ? ` (${cad.referencia})` : ''}`, { x: MX, y: 1.55, w: 5.9, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY, charSpacing: 0.3 })
    addTabela(s, MX, 1.85, 5.9, ['Grupo de atenção', 'Famílias'],
      gt.map(g => [g.grupo, fmt(g.total)]),
      [3.9, 1.5], C_ORANGE)
  }

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 9 · CADÚNICO — POBREZA E VULNERABILIDADE (FORTALEZA)
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCadPobreza(pres: pptxgen, cad: CeCadUnico, local: string, mesAno: string) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, local, mesAno)
  addBrandStrip(s)
  addSec(s, '6', C_ORANGE, 'Inclusão Social', 'CadÚnico · Pobreza e Vulnerabilidade', 'Evolução da pobreza e das famílias unipessoais — Fortaleza')

  if (cad.pobrezaPorAno.length) {
    const pAno = cad.pobrezaPorAno
    const a0 = pAno[0], aN = pAno.at(-1)!
    const periodo = `${a0.ano}–${aN.ano}`

    /* ── COLUNA ESQUERDA · dois gráficos de barras ─────────────────────────── */
    const chartX = MX, labelW = 0.5, barX = chartX + 0.56, barMax = 4.0, rows = pAno.slice(0, 5)

    type PobrezaRow = (typeof pAno)[number]
    const drawBars = (titulo: string, titleY: number, valOf: (r: PobrezaRow) => number, fmtVal: (n: number) => string, color: string) => {
      s.addText(titulo, { x: chartX, y: titleY, w: 6.6, h: 0.24, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
      const maxV = Math.max(...rows.map(valOf), 1)
      rows.forEach((r, i) => {
        const by = titleY + 0.35 + i * 0.32
        const bw = Math.max((valOf(r) / maxV) * barMax, 0.35)
        s.addText(String(r.ano), { x: chartX, y: by, w: labelW, h: 0.24, fontSize: 9, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
        s.addShape('roundRect', { x: barX, y: by + 0.015, w: bw, h: 0.22, fill: { color, transparency: 18 + i * 10 }, rectRadius: 0.03 })
        s.addText(fmtVal(valOf(r)), { x: barX + bw + 0.1, y: by, w: 1.3, h: 0.24, fontSize: 9, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
      })
    }

    drawBars(`Pessoas em pobreza c/ Bolsa Família (${periodo})`, 1.5, r => r.pessoasPobreza ?? 0, fmt, ORANGE)
    const chart2Y = 1.5 + 0.35 + rows.length * 0.32 + 0.35
    drawBars(`% Famílias unipessoais por ano (${periodo})`, chart2Y, r => r.pctUnipessoais ?? 0, pct, YELLOW)

    /* ── COLUNA DIREITA · cards-resumo ─────────────────────────────────────── */
    const colR = 7.7, colRW = PW - colR - MX
    addStatCard(s, colR, 1.5, colRW, 'Famílias em pobreza', fmt(cad.familiasPobreza), 'beneficiárias do Bolsa Família', C_ORANGE)
    addStatCard(s, colR, 2.78, colRW, 'Pessoas em pobreza', fmt(cad.pessoasPobreza), `cadastradas · ${aN.ano}`, ORANGE)
    addStatCard(s, colR, 4.06, colRW, 'Famílias unipessoais', pct(cad.pctUnipessoais), 'do total de famílias', YELLOW)

    /* ── LEITURA DOS DADOS · análise textual ───────────────────────────────── */
    const dPess = a0.pessoasPobreza ? ((aN.pessoasPobreza - a0.pessoasPobreza) / a0.pessoasPobreza) * 100 : 0
    const dUni = (aN.pctUnipessoais ?? 0) - (a0.pctUnipessoais ?? 0)
    const tendP = dPess < 0 ? 'recuou' : 'avançou'
    const tendU = dUni < 0 ? 'caiu' : 'subiu'
    const leitura = `Entre ${a0.ano} e ${aN.ano}, o número de pessoas em pobreza beneficiárias do Bolsa Família ${tendP} ${dec(Math.abs(dPess))}% — de ${fmt(a0.pessoasPobreza)} para ${fmt(aN.pessoasPobreza)}. No mesmo período, a proporção de famílias unipessoais ${tendU} de ${pct(a0.pctUnipessoais)} para ${pct(aN.pctUnipessoais)}, indicando mudança no perfil dos domicílios cadastrados. Hoje, ${fmt(cad.familiasPobreza)} famílias seguem em situação de pobreza em Fortaleza, demandando atenção continuada das políticas de assistência social e transferência de renda.`

    const rbY = Math.max(chart2Y + 0.35 + rows.length * 0.32 + 0.25, 5.35)
    const rbH = 6.95 - rbY
    s.addShape('roundRect', { x: MX, y: rbY, w: CW, h: rbH, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
    s.addShape('rect', { x: MX, y: rbY + 0.12, w: 0.05, h: rbH - 0.24, fill: { color: C_ORANGE } })
    s.addText('LEITURA DOS DADOS', { x: MX + 0.24, y: rbY + 0.14, w: CW - 0.5, h: 0.22, fontSize: 9, bold: true, color: C_ORANGE, fontFace: FONT_BODY, charSpacing: 1 })
    s.addText(leitura, { x: MX + 0.24, y: rbY + 0.4, w: CW - 0.5, h: rbH - 0.52, fontSize: 11, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.3 })
  }

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 10 · INSIGHTS + CARTA
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideFim(pres: pptxgen, n: ReportNarrative, local: string, mesAno: string) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, local, mesAno)
  addBrandStrip(s)
  addSec(s, '✦', C_TEAL, 'Análise', 'Insights e Recomendações', 'Leitura analítica gerada por inteligência artificial')

  n.insights.slice(0, 3).forEach((ins, i) => {
    const cy = 1.45 + i * 1.35
    addInsightCard(s, MX, cy, CW, i + 1, ins.titulo, ins.texto)
  })

  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE 11 · CARTA AOS GESTORES
   ═══════════════════════════════════════════════════════════════════════════ */
function addSlideCarta(pres: pptxgen, n: ReportNarrative, local: string, mesAno: string) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, local, mesAno)
  addBrandStrip(s)
  addSec(s, '✦', C_TEAL, 'Análise', 'Insights e Recomendações', 'Leitura analítica gerada por inteligência artificial')

  addCarta(s, MX, 1.6, CW, n.cartaBullets)
  addFooter(s)
}

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN BUILDER
   ═══════════════════════════════════════════════════════════════════════════ */
export function buildCePresentation(data: CeReportData, narrative: ReportNarrative): pptxgen {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE'
  pres.author = 'Fortaleza Inclusiva'
  pres.title = `Relatório Primeira Infância - ${data.local}`
  pres.subject = 'Relatório de Indicadores da Primeira Infância'
  pres.company = 'Governo do Estado do Ceará'

  addSlideCapa(pres, data)
  addSlidePanorama(pres, data, narrative)
  addSlideNascidos(pres, data, narrative)
  addSlideMaterna(pres, data, narrative)
  addSlideInfantil(pres, data)
  addSlideVacinas(pres, data)

  if (data.cadunico) {
    addSlideCadFaixa(pres, data.cadunico, data.local, data.mesAno)
    addSlideCadGrupos(pres, data.cadunico, data.local, data.mesAno)
    addSlideCadPobreza(pres, data.cadunico, data.local, data.mesAno)
  }

  addSlideFim(pres, narrative, data.local, data.mesAno)
  addSlideCarta(pres, narrative, data.local, data.mesAno)

  return pres
}

/* ═══════════════════════════════════════════════════════════════════════════
   ███  APRESENTAÇÃO PIAUÍ — Pacto pelas Crianças (a partir de ReportData)  ███
   Reaproveita os componentes acima (sec, destaque, stat-card, comp-card,
   tabela, evolution-chart, vacina-card, insight-card, carta) com a marca PPI.
   Escopo: núcleo do relatório (Panorama → Crianças → Gestantes → Mort. Materna
   → Mort. Infantil → Nutrição → Educação → Vacinas → Insights → Carta).
   ═══════════════════════════════════════════════════════════════════════════ */

const BRAND_PI = 'Piauí Primeira Infância'

const fmtLocPI = (d: ReportData) => (d.escopo === 'estadual' ? 'Piauí' : d.municipio)

/* logos da marca (brancas, para fundo navy escuro da capa) */
const PI_LOGO_HOR_BRANCA = 'Logo Piauí Primeira Infância 2/PNG/PPI_Logo_Hor_Branca.png'  // 1080×312
const PI_ICONE_BRANCO    = 'Logo Piauí Primeira Infância 2/PNG/PPI_Icone_Branco.png'     // 1080×1638

/* ── SLIDE 1 · CAPA PIAUÍ ──────────────────────────────────────────────── */
function addSlideCapaPI(pres: pptxgen, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: NAVY }
  const isEst = d.escopo === 'estadual'

  /* fundo navy com profundidade — gradient navy-soft → navy → navy-deep (.capa do PDF) */
  addGradientBand(s, 0, 0, PW, PH, [
    { pos: 0, color: NAVY_SOFT }, { pos: 0.42, color: NAVY }, { pos: 1, color: NAVY_DEEP },
  ], 60)
  /* anéis decorativos translúcidos (.capa-rings) */
  s.addShape('ellipse', { x: 9.6, y: -2.1, w: 4.6, h: 4.6, fill: { color: NAVY_DEEP, transparency: 100 }, line: { color: SURFACE, width: 1, transparency: 88 } })
  s.addShape('ellipse', { x: -1.8, y: 5.0, w: 4.0, h: 4.0, fill: { color: YELLOW, transparency: 92 } })

  /* ícone PPI como marca d'água sutil no canto inferior direito */
  const iconeBranco = loadImg(PI_ICONE_BRANCO)
  if (iconeBranco) {
    const ih = 3.2, iw = ih * (1080 / 1638)
    s.addImage({ data: iconeBranco, x: PW - iw - 0.4, y: PH - ih - 0.3, w: iw, h: ih, transparency: 90 })
  }

  /* ── topo: logo branca PPI à esquerda + selo à direita ── */
  const logoHor = loadImg(PI_LOGO_HOR_BRANCA)
  if (logoHor) {
    const lh = 0.6, lw = lh * (1080 / 312)
    s.addImage({ data: logoHor, x: MX, y: 0.55, w: lw, h: lh })
  } else {
    s.addText(BRAND_PI, { x: MX, y: 0.55, w: 6, h: 0.6, fontSize: 16, bold: true, color: SURFACE, fontFace: FONT_TITLE, valign: 'middle' })
  }
  /* selo oficial (.capa-seal) */
  const sealW = 2.5, sealX = PW - MX - sealW
  s.addShape('roundRect', { x: sealX, y: 0.5, w: sealW, h: 0.7, fill: { color: SURFACE, transparency: 94 }, line: { color: SURFACE, width: 0.5, transparency: 80 }, rectRadius: 0.06 })
  s.addText('PACTO PELAS CRIANÇAS', { x: sealX, y: 0.58, w: sealW, h: 0.24, fontSize: 9.5, bold: true, color: WHITE_90, fontFace: FONT_BODY, align: 'center', charSpacing: 1, valign: 'middle' })
  s.addText('Governo do Estado do Piauí', { x: sealX, y: 0.86, w: sealW, h: 0.24, fontSize: 8.5, color: WHITE_55, fontFace: FONT_BODY, align: 'center', valign: 'middle' })

  /* ── eyebrow (linha amarela + rótulo) ── */
  s.addShape('roundRect', { x: MX, y: 2.915, w: 0.44, h: 0.035, fill: { color: YELLOW }, rectRadius: 0.017 })
  s.addText(`Relatório ${isEst ? 'Estadual' : 'Municipal'}`.toUpperCase(), { x: MX + 0.58, y: 2.8, w: 8, h: 0.26, fontSize: 11, bold: true, color: YELLOW, fontFace: FONT_BODY, charSpacing: 3.0 })

  /* ── título (.pre branco translúcido + .name amarelo) ── */
  s.addText(isEst ? 'Relatório Integrado do' : 'Município de', { x: MX, y: 3.14, w: 11, h: 0.4, fontSize: 20, color: WHITE_78, fontFace: FONT_TITLE, charSpacing: 0.2 })
  s.addText(isEst ? 'Estado do Piauí' : d.municipio, { x: MX - 0.03, y: 3.5, w: 11.9, h: 1.0, fontSize: 48, bold: true, color: YELLOW, fontFace: FONT_TITLE, charSpacing: -0.6 })

  /* ── lead ── */
  s.addText('Panorama da primeira infância: crianças e gestantes cadastradas no PPI, mortalidade materna e infantil e cobertura vacinal.', { x: MX, y: 4.72, w: 7.7, h: 0.6, fontSize: 13, italic: true, color: WHITE_78, fontFace: FONT_BODY, lineSpacingMultiple: 1.4 })

  /* ── meta (3 colunas, vidro translúcido) ── */
  const metaY = 5.5, metaW = 8.2, itemW = metaW / 3
  s.addShape('roundRect', { x: MX, y: metaY, w: metaW, h: 1.0, fill: { color: SURFACE, transparency: 94 }, line: { color: SURFACE, width: 0.5, transparency: 84 }, rectRadius: 0.08 })
  const meta = [
    { label: 'Período de Referência', value: d.mesAno },
    { label: isEst ? 'Abrangência' : 'Município', value: isEst ? 'Estado do Piauí' : d.municipio },
    { label: 'Fontes', value: 'PPI · SIM · RNDS' },
  ]
  meta.forEach((m, i) => {
    const mx = MX + i * itemW
    s.addText(m.label.toUpperCase(), { x: mx + 0.2, y: metaY + 0.16, w: itemW - 0.34, h: 0.2, fontSize: 7.5, bold: true, color: WHITE_55, fontFace: FONT_BODY, charSpacing: 1.4 })
    s.addText(m.value, { x: mx + 0.2, y: metaY + 0.44, w: itemW - 0.34, h: 0.4, fontSize: 13, bold: true, color: SURFACE, fontFace: FONT_TITLE, valign: 'top' })
    if (i < 2) s.addShape('line', { x: mx + itemW, y: metaY + 0.16, w: 0, h: 0.68, line: { color: SURFACE, width: 0.5, transparency: 80 } })
  })

  /* ── rodapé da capa: wordmark + chip "Gerado em" ── */
  s.addText(BRAND_PI, { x: MX, y: 6.78, w: 6, h: 0.3, fontSize: 13, bold: true, color: WHITE_70, fontFace: FONT_TITLE })

  const chipW = 2.4, chipX = PW - MX - chipW
  s.addShape('roundRect', { x: chipX, y: 6.74, w: chipW, h: 0.38, fill: { color: GREEN }, rectRadius: 0.07 })
  s.addText(`Gerado em ${d.dataGeracao}`, { x: chipX, y: 6.74, w: chipW, h: 0.38, fontSize: 9.5, bold: true, color: SURFACE, fontFace: FONT_BODY, align: 'center', valign: 'middle' })

  /* ── brand-strip 6-cores na base ── */
  addStrip6(s, PH - 0.09, 0.09)
}

/* ── SLIDE 2 · PANORAMA GERAL ──────────────────────────────────────────── */
function addSlidePanoramaPI(pres: pptxgen, d: ReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '✦', C_GOLD, 'Síntese', 'Panorama Geral', 'Leitura integrada dos indicadores e principais pontos de atenção')

  const leadFull = n.resumoExecutivo || `Este relatório consolida indicadores da primeira infância ${d.escopo === 'estadual' ? 'do estado do Piauí' : `do município de ${d.municipio}`} a partir da plataforma PPI, mortalidade SIM/DATASUS e cobertura vacinal RNDS.`
  const lead = leadFull.length > 620 ? leadFull.slice(0, 617).replace(/\s+\S*$/, '') + '…' : leadFull
  s.addText(lead, { x: MX, y: 1.45, w: CW, h: 1.3, fontSize: 11, color: INK, fontFace: FONT_BODY, lineSpacingMultiple: 1.3, valign: 'top' })

  const cw = 2.75, cgap = 0.32
  const tw = cw * 4 + cgap * 3
  const tx = (PW - tw) / 2
  const cardsY = 2.92
  addDestaque(s, tx, cardsY, cw, 'Crianças de 0 a 6 anos', fmt(d.criancasTotal), 'cadastradas no PPI', C_PURPLE)
  addDestaque(s, tx + (cw + cgap), cardsY, cw, 'Gestantes ativas', fmt(d.gestTotal), `${fmt(d.gestAltoRisco)} em alto risco`, C_PINK)
  addDestaque(s, tx + (cw + cgap) * 2, cardsY, cw, 'Mortalidade materna', dec(d.matMun), `óbitos / 100 mil NV${d.matAnoRecente ? ` · ${d.matAnoRecente}` : ''}`, C_YELLOW)
  addDestaque(s, tx + (cw + cgap) * 3, cardsY, cw, 'Mortalidade infantil', dec(d.infMun), `óbitos / 1.000 NV${d.infAnoRecente ? ` · ${d.infAnoRecente}` : ''}`, ORANGE)

  s.addText('DE ONDE VÊM ESTES INDICADORES', { x: MX, y: 4.55, w: CW, h: 0.2, fontSize: 9, bold: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.4 })
  const fontes = [
    ['Crianças e gestantes', 'Plataforma PPI — Piauí Primeira Infância (cadastros das equipes municipais).'],
    ['Mortalidade materna e infantil', 'Sistema de Informação sobre Mortalidade — SIM (DATASUS / Ministério da Saúde).'],
    ['Cobertura vacinal', 'Rede Nacional de Dados em Saúde — RNDS / SI-PNI.'],
  ]
  fontes.forEach(([f, dsc], i) => {
    const fy = 4.83 + i * 0.34
    s.addShape('rect', { x: MX, y: fy, w: CW, h: 0.3, fill: { color: i % 2 === 0 ? SURFACE : 'F0F5F8' }, rectRadius: 0.02 })
    s.addText(f, { x: MX + 0.14, y: fy, w: 2.9, h: 0.3, fontSize: 10, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
    s.addText(dsc, { x: MX + 3.1, y: fy, w: CW - 3.3, h: 0.3, fontSize: 10, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
  })

  s.addText('Síntese gerada por inteligência artificial a partir dos dados consolidados. Os números são extraídos diretamente das bases; a análise textual destaca prioridades.', { x: MX, y: 6.05, w: CW, h: 0.3, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 3 · CRIANÇAS CADASTRADAS ────────────────────────────────────── */
function addSlideCriancasPI(pres: pptxgen, d: ReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '1', C_PURPLE, 'Cadastros', 'Crianças Cadastradas no PPI', 'Por faixa etária, zona de residência e cor/raça')

  /* coluna esquerda — faixa etária + zona */
  const colW = 5.7
  const faixas: [string, number][] = [['0 a 3 anos', d.faixa.f03], ['4 a 5 anos', d.faixa.f45], ['6 anos', d.faixa.f6]]
  const faixaTotal = faixas.reduce((sx, [, v]) => sx + v, 0) || 1
  s.addText('Crianças por faixa etária', { x: MX, y: 1.5, w: colW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  faixas.forEach(([lbl, v], i) => {
    const by = 1.86 + i * 0.46
    const barMax = 3.4
    const bw = Math.max((v / Math.max(...faixas.map(ff => ff[1]), 1)) * barMax, 0.3)
    s.addText(lbl, { x: MX, y: by, w: 1.4, h: 0.34, fontSize: 10, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
    s.addShape('roundRect', { x: MX + 1.4, y: by + 0.04, w: bw, h: 0.26, fill: { color: C_PURPLE, transparency: 18 + i * 12 }, rectRadius: 0.03 })
    s.addText(`${fmt(v)} · ${pct(v / faixaTotal * 100)}`, { x: MX + 1.4 + bw + 0.1, y: by, w: 1.8, h: 0.34, fontSize: 9.5, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
  })

  /* zona */
  s.addText('Crianças por zona', { x: MX, y: 3.5, w: colW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  addStatCard(s, MX, 3.86, colW / 2 - 0.1, 'Zona urbana', fmt(d.zona.urbana), pct(d.zona.pctUrbana), BLUE)
  addStatCard(s, MX + colW / 2 + 0.1, 3.86, colW / 2 - 0.1, 'Zona rural', fmt(d.zona.rural), pct(d.zona.pctRural), ORANGE)

  /* coluna direita — cor/raça */
  const colR = MX + colW + 0.45, colRW = PW - colR - MX
  if (d.cor.length) {
    s.addText('Crianças por cor / raça', { x: colR, y: 1.5, w: colRW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    addTabela(s, colR, 1.86, colRW, ['Cor / Raça', 'Total', '%'],
      d.cor.map(c => [c.label, fmt(c.total), pct(c.pct)]),
      [colRW * 0.46, colRW * 0.3, colRW * 0.24], C_PURPLE, 0.34)
  }
  if (n.notas?.criancas) {
    s.addText(`Apontamento: ${n.notas.criancas}`, { x: colR, y: 4.4, w: colRW, h: 1.2, fontSize: 9.5, italic: true, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.2 })
  }

  /* fonte */
  s.addShape('rect', { x: MX, y: 6.1, w: CW, h: 0.6, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  s.addShape('rect', { x: MX, y: 6.1, w: 0.05, h: 0.6, fill: { color: C_PURPLE } })
  s.addText('Fonte dos dados', { x: MX + 0.18, y: 6.16, w: 3, h: 0.2, fontSize: 7, bold: true, color: MUTED, fontFace: FONT_BODY })
  s.addText('Crianças cadastradas — Plataforma PPI (Piauí Primeira Infância).', { x: MX + 0.18, y: 6.36, w: CW - 0.36, h: 0.2, fontSize: 8, color: MUTED, fontFace: FONT_BODY })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 4 · GESTANTES ───────────────────────────────────────────────── */
function addSlideGestantesPI(pres: pptxgen, d: ReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '2', C_PINK, 'Pré-natal', 'Gestantes Cadastradas na Plataforma', 'Dados gerais, adolescentes, alto risco e meses prováveis de parto')

  const sw = (CW - 0.8) / 3
  addStatCard(s, MX, 1.5, sw, 'Gestantes ativas', fmt(d.gestTotal), 'em concepção', C_PINK)
  addStatCard(s, MX + sw + 0.4, 1.5, sw, 'Gestantes adolescentes', fmt(d.gestAdolescentes), `${pct(d.gestPctAdolescentes)} · até 19 anos`, YELLOW)
  addStatCard(s, MX + (sw + 0.4) * 2, 1.5, sw, 'Em alto risco', fmt(d.gestAltoRisco), 'estratificação gestacional', RED)

  if (d.mesesParto.length) {
    s.addText('Meses prováveis de parto (próximos picos)', { x: MX, y: 3.0, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    addTabela(s, MX, 3.36, CW, ['Mês', 'Gestantes', '% do total', 'Relevância'],
      d.mesesParto.map(m => [m.mes, fmt(m.n), pct(m.pct), m.relevancia]),
      [CW * 0.28, CW * 0.2, CW * 0.2, CW * 0.32], C_PINK)
  }

  /* alerta Piauí Saúde Digital */
  s.addShape('roundRect', { x: MX, y: 5.0, w: CW, h: 1.0, fill: { color: GREEN_BG }, line: { color: 'AEDDCD', width: 0.5 }, rectRadius: 0.08 })
  s.addShape('rect', { x: MX, y: 5.0, w: 0.06, h: 1.0, fill: { color: GREEN } })
  s.addText('Gestantes de alto risco · Piauí Saúde Digital', { x: MX + 0.24, y: 5.12, w: CW - 0.5, h: 0.26, fontSize: 11, bold: true, color: NAVY_DEEP, fontFace: FONT_TITLE })
  s.addText('As gestantes de alto risco devem ter acompanhamento conjunto com o Piauí Saúde Digital (telemedicina para hospitais estaduais). Mantenha o cadastro atualizado no PPI para melhor rastreabilidade.', { x: MX + 0.24, y: 5.42, w: CW - 0.5, h: 0.5, fontSize: 10, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.2 })

  if (n.notas?.gestantes) {
    s.addText(`Apontamento: ${n.notas.gestantes}`, { x: MX, y: 6.15, w: CW, h: 0.5, fontSize: 8.5, italic: true, color: MUTED, fontFace: FONT_BODY, valign: 'top' })
  }
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 5 · MORTALIDADE MATERNA ─────────────────────────────────────── */
function addSlideMaternaPI(pres: pptxgen, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  const isEst = d.escopo === 'estadual'
  addSec(s, '3', C_YELLOW, 'Vigilância', 'Mortalidade Materna', `Comparativo Brasil × Piauí${isEst ? '' : ` × ${d.municipio}`} · taxa por 100 mil NV`)

  const comps = isEst
    ? [{ l: 'Brasil', e: 'brasil' as const, v: d.matBrasil }, { l: 'Piauí', e: 'piaui' as const, v: d.matMun }]
    : [{ l: 'Brasil', e: 'brasil' as const, v: d.matBrasil }, { l: 'Piauí', e: 'piaui' as const, v: d.matPiaui }, { l: d.municipio, e: 'municipio' as const, v: d.matMun }]
  const cw = isEst ? 4.5 : 3.3, cgap = 0.5
  const ctw = comps.length * cw + (comps.length - 1) * cgap
  const cx = (PW - ctw) / 2

  s.addShape('rect', { x: MX, y: 1.32, w: CW, h: 2.0, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  comps.forEach((c, i) => addCompCard(s, cx + i * (cw + cgap), 1.4, cw, c.l, dec(c.v), 'óbitos / 100 mil NV', c.e))

  if (d.matAnoRecente) {
    s.addText(`Dados referentes ao ano de ${d.matAnoRecente} · Fonte: SIM/DATASUS (Ministério da Saúde).`, { x: MX + 0.1, y: 3.05, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  }

  const sw = 4.5, sgap = 0.5
  const stw = sw * 2 + sgap
  const sx = (PW - stw) / 2
  addStatCard(s, sx, 3.55, sw, `Óbitos maternos${d.matAnoRecente ? ` (${d.matAnoRecente})` : ''}`, fmt(d.matObitos), 'no período de referência', ORANGE)
  const tC = d.matTendencia === 'down' ? GREEN : d.matTendencia === 'up' ? RED : YELLOW
  addStatCard(s, sx + sw + sgap, 3.55, sw, 'Variação', d.matTendLabel, '', tC)

  const temTabela = d.matPorCausaPorAno.length > 0
  const lowW = temTabela ? CW * 0.56 : CW
  if (d.matPorAno.length) {
    /* gráfico de linha — evolução histórica da taxa (série única, amarelo) */
    addMultiLineChartCard(s, MX, 4.95, lowW, 1.95,
      `Evolução histórica da taxa de mortalidade materna (${d.matPorAno[0].ano}–${d.matPorAno.at(-1)!.ano})`,
      d.matPorAno.map(r => String(r.ano)),
      [{ name: 'Taxa', color: C_YELLOW, values: d.matPorAno.map(r => r.taxa) }], dec)
  }

  /* segundo gráfico de linhas — evolução de causas diretas × indiretas por ano */
  if (temTabela) {
    const tx = MX + lowW + 0.3
    const tw = CW - lowW - 0.3
    const anos = d.matPorCausaPorAno
    addMultiLineChartCard(s, tx, 4.95, tw, 1.95,
      `Causas diretas × indiretas por ano (${anos[0].ano}–${anos.at(-1)!.ano})`,
      anos.map(r => String(r.ano)),
      [
        { name: 'Diretas', color: C_ORANGE, values: anos.map(r => r.diretas) },
        { name: 'Indiretas', color: C_GREEN, values: anos.map(r => r.indiretas) },
      ], fmt)
  }
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 5b · MORTALIDADE MATERNA POR CAUSA ──────────────────────────── */
function addSlideCausasMaternasPI(pres: pptxgen, d: ReportData) {
  const c = d.matPorCausa
  if (!c || c.total <= 0) return
  const isEst = d.escopo === 'estadual'
  const linhas: { label: string; n: number; sub?: boolean }[] = [
    { label: 'Causas obstétricas diretas', n: c.diretas },
    { label: 'Aborto', n: c.aborto, sub: true },
    { label: 'Hemorragia', n: c.hemorragia, sub: true },
    { label: 'Hipertensão', n: c.hipertensao, sub: true },
    { label: 'Infecção puerperal', n: c.infeccao, sub: true },
    { label: 'Causas obstétricas indiretas', n: c.indiretas },
    { label: 'AIDS', n: c.aids, sub: true },
    { label: 'Doenças do aparelho circulatório', n: c.circulatorio, sub: true },
    { label: 'Causas não especificadas', n: c.naoEspecificadas },
  ].filter(r => r.n > 0)
  if (!linhas.length) return

  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '5', C_YELLOW, 'Vigilância', 'Mortalidade Materna por Causa', `Detalhamento dos óbitos maternos declarados por causa obstétrica${isEst ? '' : ` · ${d.municipio}`}`)

  if (d.matAnoRecente) {
    s.addText(`Dados referentes ao ano de ${d.matAnoRecente} · Fonte: SIM/DATASUS (Ministério da Saúde).`, { x: MX + 0.1, y: 1.4, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  }

  s.addText('Óbitos maternos por causa (2026)', { x: MX, y: 1.85, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })

  if (d.matPorCausaPorAno.length) {
    /* gráfico de linhas — evolução das causas obstétricas diretas × indiretas ao longo dos anos */
    const anos = d.matPorCausaPorAno
    addMultiLineChartCard(s, MX, 2.25, CW, 4.35,
      `Evolução por ano · causas obstétricas diretas × indiretas (${anos[0].ano}–${anos.at(-1)!.ano})`,
      anos.map(r => String(r.ano)),
      [
        { name: 'Diretas', color: C_ORANGE, values: anos.map(r => r.diretas) },
        { name: 'Indiretas', color: C_GREEN, values: anos.map(r => r.indiretas) },
      ], fmt)
  } else {
    /* fallback — tabela de causas no ano de referência (sem série histórica disponível) */
    const rows = linhas.map(r => [
      (r.sub ? '    ' : '') + r.label,
      fmt(r.n),
      pct(c.total > 0 ? (r.n / c.total) * 100 : 0),
    ])
    rows.push(['Total de óbitos maternos declarados', fmt(c.total), '100%'])
    addTabela(s, MX, 2.2, CW, ['Causa', 'Óbitos', '% do total de maternos'],
      rows, [CW * 0.5, CW * 0.2, CW * 0.3], C_YELLOW)
  }
  addFooter(s, BRAND_PI)
}

/* ── SLIDE: ÓBITOS MATERNOS 2026 (casos em acompanhamento) ──────────────── */
function addSlideObitosMaternos2026PI(pres: pptxgen, d: ReportData) {
  const rows = d.obitosMaternos2026
  if (!rows?.length) return
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '5', C_YELLOW, 'Vigilância', 'Óbitos Maternos — Casos em Acompanhamento', 'Registros de óbito materno no SIM em 2026 · Piauí')

  s.addText(`Total: ${rows.length} casos · Fonte: SIM/DATASUS`, { x: MX + 0.1, y: 1.45, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })

  const tblRows = rows.slice(0, 12).map(r => [
    String(r.ordem),
    r.idade,
    r.municipio,
    r.causa.length > 50 ? r.causa.substring(0, 48) + '…' : r.causa,
    r.status,
  ])
  addTabela(s, MX, 1.9, CW, ['#', 'Idade', 'Município', 'Causa (CID)', 'Status'],
    tblRows, [CW * 0.05, CW * 0.08, CW * 0.18, CW * 0.44, CW * 0.25], C_YELLOW)
  addFooter(s, BRAND_PI)
}

/* ── SLIDE: PRINCIPAIS CAUSAS IDENTIFICADAS (2026) ──────────────────────── */
function addSlideCausasIdentificadasPI(pres: pptxgen) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, 'Piauí', '', BRAND_PI)
  addBrandStrip(s)
  addSec(s, '5', C_YELLOW, 'Vigilância', 'Principais Causas Identificadas', 'Análise das declarações de óbito materno — 2026')

  s.addText('Predominância de causas obstétricas diretas nas declarações de óbito materno de 2026.',
    { x: MX, y: 1.45, w: CW, h: 0.24, fontSize: 11, color: INK, fontFace: FONT_BODY })

  /* ── três cards grandes lado a lado: uma categoria por card ──
     cores vibrantes, emoji no topo, sombra em múltiplas camadas */
  const cats: { color: string; deep: string; bg: string; icon: string; title: string; sub: string; items: string[] }[] = [
    { color: 'E11D2A', deep: 'A8121C', bg: 'FCE9EA', icon: 'heart-pulse', title: 'Hipertensão', sub: 'Síndromes hipertensivas da gestação e puerpério', items: ['Eclâmpsia no puerpério', 'Pré-eclâmpsia não especificada'] },
    { color: 'F97316', deep: 'C2530A', bg: 'FDEEE0', icon: 'droplet',     title: 'Hemorragia',  sub: 'Hemorragias obstétricas', items: ['Hemorragia pós-parto imediato', 'Inércia uterina'] },
    { color: '0E9DB8', deep: '0A7588', bg: 'E3F4F7', icon: 'biohazard',   title: 'Infecção',    sub: 'Infecções da gestação e do puerpério', items: ['Infecção puerperal', 'Infecção do trato urinário na gravidez'] },
  ]
  const gap = 0.36
  const cardW = (CW - gap * 2) / 3
  const cardY = 1.9, cardH = 2.92
  const icoD = 0.7
  cats.forEach((cat, ci) => {
    const x = MX + ci * (cardW + gap)
    /* sombra em duas camadas (deslocada e translúcida) */
    s.addShape('roundRect', { x: x + 0.07, y: cardY + 0.11, w: cardW, h: cardH, fill: { color: cat.deep, transparency: 86 }, line: { type: 'none' }, rectRadius: 0.12 })
    s.addShape('roundRect', { x: x + 0.035, y: cardY + 0.055, w: cardW, h: cardH, fill: { color: cat.deep, transparency: 72 }, line: { type: 'none' }, rectRadius: 0.12 })
    /* corpo do card — branco com borda na cor vibrante */
    s.addShape('roundRect', { x, y: cardY, w: cardW, h: cardH, fill: { color: SURFACE }, line: { color: cat.color, width: 1.25 }, rectRadius: 0.12 })
    /* faixa colorida superior */
    const headH = 1.02
    s.addShape('roundRect', { x, y: cardY, w: cardW, h: headH, fill: { color: cat.color }, rectRadius: 0.12 })
    s.addShape('rect', { x, y: cardY + headH - 0.16, w: cardW, h: 0.16, fill: { color: cat.color } })
    /* ícone/emoji — círculo branco centralizado, sobreposto à faixa */
    const icoX = x + (cardW - icoD) / 2
    const icoY = cardY + headH - icoD / 2 - 0.02
    s.addShape('ellipse', { x: icoX - 0.04, y: icoY - 0.04, w: icoD + 0.08, h: icoD + 0.08, fill: { color: cat.bg }, line: { type: 'none' } })
    s.addShape('ellipse', { x: icoX, y: icoY, w: icoD, h: icoD, fill: { color: SURFACE }, line: { color: cat.color, width: 1.25 } })
    /* ícone lucide centralizado no círculo branco, na cor vibrante do card */
    const glyph = icoD * 0.52
    s.addImage({ data: lucideIcon(cat.icon, cat.color, 2.1), x: icoX + (icoD - glyph) / 2, y: icoY + (icoD - glyph) / 2, w: glyph, h: glyph })
    /* título grande centralizado na faixa */
    s.addText(cat.title, { x: x + 0.12, y: cardY + 0.16, w: cardW - 0.24, h: 0.42, fontSize: 18, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
    /* subtítulo clínico centralizado abaixo do ícone */
    s.addText(cat.sub, { x: x + 0.2, y: icoY + icoD + 0.04, w: cardW - 0.4, h: 0.5, fontSize: 8.5, color: MUTED, fontFace: FONT_BODY, align: 'center', valign: 'top', lineSpacingMultiple: 1.0 })
    /* bullets estilizados — marcador na cor vibrante */
    cat.items.forEach((it, i) => {
      const by = icoY + icoD + 0.62 + i * 0.46
      s.addShape('roundRect', { x: x + 0.26, y: by + 0.045, w: 0.12, h: 0.12, fill: { color: cat.color }, line: { type: 'none' }, rectRadius: 0.03 })
      s.addText(it, { x: x + 0.48, y: by - 0.02, w: cardW - 0.72, h: 0.42, fontSize: 9, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.05 })
    })
  })

  /* ── card inferior: outras condições registradas → chips coloridos ── */
  const botY = 5.04, botH = 1.78
  /* sombra do card inferior */
  s.addShape('roundRect', { x: MX + 0.05, y: botY + 0.08, w: CW, h: botH, fill: { color: '8A6A12', transparency: 84 }, line: { type: 'none' }, rectRadius: 0.12 })
  s.addShape('roundRect', { x: MX, y: botY, w: CW, h: botH, fill: { color: YELLOW_BG }, line: { color: 'EFC76A', width: 1 }, rectRadius: 0.12 })
  s.addShape('roundRect', { x: MX, y: botY, w: 0.1, h: botH, fill: { color: C_YELLOW }, rectRadius: 0.05 })
  s.addShape('rect', { x: MX, y: botY + 0.1, w: 0.05, h: botH - 0.2, fill: { color: C_YELLOW } })
  /* ícone "+" em círculo amarelo */
  const bIco = 0.46
  s.addShape('ellipse', { x: MX + 0.32, y: botY + 0.22, w: bIco, h: bIco, fill: { color: C_YELLOW }, line: { type: 'none' } })
  s.addText('+', { x: MX + 0.32, y: botY + 0.18, w: bIco, h: bIco, fontSize: 26, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  s.addText('Outras condições registradas', { x: MX + 0.94, y: botY + 0.22, w: CW - 1.2, h: 0.3, fontSize: 13, bold: true, color: INK, fontFace: FONT_TITLE })
  s.addText('Casos associados a outras complicações clínicas e obstétricas', { x: MX + 0.94, y: botY + 0.52, w: CW - 1.2, h: 0.24, fontSize: 9, color: MUTED, fontFace: FONT_BODY })

  /* chips/tags coloridos — palette rotativa vibrante */
  const chips: { txt: string; c: string; bg: string }[] = [
    { txt: 'Doenças do aparelho circulatório', c: '9333EA', bg: 'F2E6FB' },
    { txt: 'Doenças respiratórias na gravidez', c: '0EA5B7', bg: 'E0F4F7' },
    { txt: 'Diabetes mellitus tipo 1', c: 'E11D2A', bg: 'FBE6E7' },
    { txt: 'Gravidez ectópica', c: 'F97316', bg: 'FDEEE0' },
    { txt: 'Causa obstétrica não especificada', c: '2563C9', bg: 'E5EDFB' },
  ]
  const chipH = 0.34, chipGap = 0.14, rowGap = 0.12
  const chipX0 = MX + 0.94
  const maxX = MX + CW - 0.28
  let chipX = chipX0, chipY = botY + 0.9
  chips.forEach(ch => {
    const cw = 0.088 * ch.txt.length + 0.5
    /* quebra de linha quando estoura a largura */
    if (chipX + cw > maxX) { chipX = chipX0; chipY += chipH + rowGap }
    /* pílula colorida */
    s.addShape('roundRect', { x: chipX, y: chipY, w: cw, h: chipH, fill: { color: ch.bg }, line: { color: ch.c, width: 1 }, rectRadius: chipH / 2 })
    s.addShape('ellipse', { x: chipX + 0.16, y: chipY + chipH / 2 - 0.05, w: 0.1, h: 0.1, fill: { color: ch.c }, line: { type: 'none' } })
    s.addText(ch.txt, { x: chipX + 0.34, y: chipY, w: cw - 0.44, h: chipH, fontSize: 8.5, bold: true, color: ch.c, fontFace: FONT_BODY, valign: 'middle' })
    chipX += cw + chipGap
  })

  addFooter(s, BRAND_PI)
}

/* ── SLIDE: ESTRATÉGIA PPI ──────────────────────────────────────────────── */
function addSlideEstrategiaPPI(pres: pptxgen) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, 'Piauí', '', BRAND_PI)
  addBrandStrip(s)
  addSec(s, '5', C_YELLOW, 'Vigilância', 'Estratégia PPI', 'Ações para redução da mortalidade materna')

  const estrategias: { color: string; title: string; desc: string }[] = [
    { color: C_GREEN,  title: 'Estratificação precoce do risco gestacional', desc: 'Identificação oportuna de gestantes de risco ainda no pré-natal da Atenção Primária, com a classificação de risco registrada e atualizada no PPI.' },
    { color: C_TEAL,   title: 'Acompanhamento das gestantes de alto risco', desc: 'Monitoramento contínuo e referenciado para serviços especializados, com condutas de obstetrícia de alto risco apoiadas pelo Piauí Saúde Digital.' },
    { color: 'E11D2A', title: 'Linha de Emergência Obstétrica', desc: 'Acionamento imediato diante de sinais de gravidade — hemorragia, hipertensão grave e infecção/sepse —, com regulação ágil de leito e transporte para a maternidade de referência.' },
    { color: C_PURPLE, title: 'Piauí Saúde Digital · Telemedicina', desc: 'Telemedicina conectada a todos os hospitais estaduais: teleconsulta, telediagnóstico e segunda opinião especializada para condutas obstétricas sem deslocamento da família.' },
    { color: C_YELLOW, title: 'Vigilância ativa do puerpério', desc: 'Acompanhamento sistemático no pós-parto — principal janela dos óbitos maternos tardios — para identificação precoce de complicações.' },
    { color: C_ORANGE, title: 'Monitoramento em tempo real', desc: 'Casos acompanhados pela Plataforma Piauí Primeira Infância, com dados atualizados e rastreabilidade individual de cada gestante.' },
    { color: C_NAVY,   title: 'Integração entre serviços', desc: 'Conexão entre Atenção Primária, maternidades e serviços especializados para intervenções oportunas em toda a rede de cuidado.' },
  ]

  const cardH = 0.66, cardGap = 0.1
  let y = 1.46
  estrategias.forEach((e, i) => {
    /* card */
    s.addShape('roundRect', { x: MX, y, w: CW, h: cardH, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.08 })
    /* barra de acento à esquerda */
    s.addShape('rect', { x: MX, y, w: 0.07, h: cardH, fill: { color: e.color } })
    /* badge numerado */
    const bd = 0.46
    s.addShape('roundRect', { x: MX + 0.24, y: y + (cardH - bd) / 2, w: bd, h: bd, fill: { color: e.color }, rectRadius: 0.1 })
    s.addText(String(i + 1), { x: MX + 0.24, y: y + (cardH - bd) / 2, w: bd, h: bd, fontSize: 18, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
    /* título + descrição */
    s.addText(e.title, { x: MX + 0.92, y: y + 0.1, w: CW - 1.2, h: 0.24, fontSize: 11.5, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'middle' })
    s.addText(e.desc, { x: MX + 0.92, y: y + 0.34, w: CW - 1.2, h: 0.28, fontSize: 8.6, color: MUTED, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.02 })
    y += cardH + cardGap
  })

  addFooter(s, BRAND_PI)
}

/* ── SLIDE 6 · MORTALIDADE INFANTIL ────────────────────────────────────── */
function addSlideInfantilPI(pres: pptxgen, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  const isEst = d.escopo === 'estadual'
  addSec(s, '4', C_YELLOW, 'Vigilância', 'Mortalidade Infantil', `Comparativo Brasil × Piauí${isEst ? '' : ` × ${d.municipio}`} · óbitos por grupo etário e causas evitáveis`)

  const comps = isEst
    ? [{ l: 'Brasil', e: 'brasil' as const, v: d.infBrasil }, { l: 'Piauí', e: 'piaui' as const, v: d.infMun }]
    : [{ l: 'Brasil', e: 'brasil' as const, v: d.infBrasil }, { l: 'Piauí', e: 'piaui' as const, v: d.infPiaui }, { l: d.municipio, e: 'municipio' as const, v: d.infMun }]
  const cw = isEst ? 4.5 : 3.3, cgap = 0.5
  const ctw = comps.length * cw + (comps.length - 1) * cgap
  const cx = (PW - ctw) / 2

  s.addShape('rect', { x: MX - 0.1, y: 1.32, w: CW + 0.2, h: 2.08, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  comps.forEach((c, i) => addCompCard(s, cx + i * (cw + cgap), 1.4, cw, c.l, dec(c.v), 'óbitos / 1.000 NV', c.e))

  if (d.infAnoRecente) {
    s.addText(`Dados referentes ao ano de ${d.infAnoRecente} · Fonte: SIM/DATASUS (Ministério da Saúde).`, { x: MX + 0.1, y: 3.05, w: CW - 0.2, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  }

  if (d.infTable.length) {
    s.addText(`Óbitos por grupo etário e causas evitáveis${d.infAnoRecente ? ` (${d.infAnoRecente})` : ''}`, { x: MX, y: 3.55, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    addTabela(s, MX, 3.9, CW, ['Grupo etário', 'Óbitos totais', 'Causas evitáveis', '% evitáveis'],
      d.infTable.map(r => [r.grupo, fmt(r.obitos), fmt(r.evitaveis), pct(r.pctEvit)]),
      [CW * 0.3, CW * 0.2, CW * 0.25, CW * 0.25], C_YELLOW)
  }
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 7 · NUTRIÇÃO ────────────────────────────────────────────────── */
function addSlideNutricaoPI(pres: pptxgen, d: ReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '5', C_PURPLE, 'Nutrição', 'Estado Nutricional das Crianças', 'Distribuição por peso e indicadores antropométricos')

  /* peso — tabela */
  if (d.pesoDist.length) {
    s.addText('Distribuição por classificação de peso', { x: MX, y: 1.5, w: 6.0, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    const rowH = Math.min(0.36, (6.5 - 1.86) / (d.pesoDist.length + 1))
    addTabela(s, MX, 1.86, 6.0, ['Classificação', 'Crianças', '%'],
      d.pesoDist.map(p => [p.label, fmt(p.n), pct(p.pct)]),
      [6.0 * 0.5, 6.0 * 0.27, 6.0 * 0.23], C_PURPLE, rowH)
  }

  /* coluna direita — indicadores com dados */
  const colR = MX + 6.0 + 0.45, colRW = PW - colR - MX
  s.addText('Avaliações antropométricas com dados', { x: colR, y: 1.5, w: colRW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  addStatCard(s, colR, 1.86, colRW, 'Estatura / altura', fmt(d.estaturaComDados), pct(d.estaturaPct) + ' das avaliadas', C_GREEN)
  addStatCard(s, colR, 3.1, colRW, 'IMC', fmt(d.imcN), pct(d.imcPct) + ' das avaliadas', C_TEAL)
  addStatCard(s, colR, 4.34, colRW, 'Perímetro cefálico', fmt(d.cefalicoComDados), pct(d.cefalicoPct) + ' das avaliadas', C_NAVY)

  if (n.notas?.nutricao) {
    s.addText(`Apontamento: ${n.notas.nutricao}`, { x: MX, y: 6.05, w: CW, h: 0.5, fontSize: 8.5, italic: true, color: MUTED, fontFace: FONT_BODY, valign: 'top' })
  }
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 8 · EDUCAÇÃO ────────────────────────────────────────────────── */
function addSlideEducacaoPI(pres: pptxgen, d: ReportData, n: ReportNarrative) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '6', C_GREEN, 'Educação', 'Educação e Matrícula Escolar', 'Crianças de 0 a 6 anos · rede pública (PPI)')

  const sw = (CW - 0.4) / 2
  addStatCard(s, MX, 1.5, sw, 'Matriculados', fmt(d.matriculados), pct(d.pctMatriculados) + ' · ' + `rural: ${fmt(d.matRural)}`, C_GREEN)
  addStatCard(s, MX + sw + 0.4, 1.5, sw, 'Sem matrícula registrada', fmt(d.naoMatriculados), pct(d.pctNaoMatriculados) + ' · ' + `rural: ${fmt(d.naoRural)}`, ORANGE)

  if (d.bncc) {
    s.addText('Avaliações BNCC e encaminhamentos', { x: MX, y: 3.0, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    addTabela(s, MX, 3.36, CW, ['Indicador', 'Total', '%'],
      [
        ['Crianças avaliadas (BNCC)', fmt(d.bncc.avaliadas), '—'],
        ['Encaminhadas à Saúde', fmt(d.bncc.encamSaude), pct(d.bncc.pctSaude)],
        ['Encaminhadas à Assistência', fmt(d.bncc.encamAssist), pct(d.bncc.pctAssist)],
      ],
      [CW * 0.5, CW * 0.27, CW * 0.23], C_GREEN)
  }

  /* nota investigativa */
  s.addShape('roundRect', { x: MX, y: 5.0, w: CW, h: 0.9, fill: { color: GREEN_BG }, line: { color: 'AEDDCD', width: 0.5 }, rectRadius: 0.08 })
  s.addShape('rect', { x: MX, y: 5.0, w: 0.06, h: 0.9, fill: { color: GREEN } })
  s.addText(n.notas?.educacao || 'Os dados de matrícula refletem a rede pública integrada ao PPI. Crianças sem registro podem estar na rede privada ou em plataformas não integradas — verifique antes de qualquer conclusão.', { x: MX + 0.24, y: 5.12, w: CW - 0.5, h: 0.68, fontSize: 10, color: INK, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.2 })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 9 · COBERTURA VACINAL ───────────────────────────────────────── */
function addSlideVacinasPI(pres: pptxgen, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '7', C_TEAL, 'Imunização', 'Cobertura Vacinal', `Crianças de 0 a 6 anos · calendário básico${d.vacAno ? ` · ${d.vacAno}` : ''} · Fonte: RNDS`)

  s.addText('A cobertura vacinal é um índice e pode ultrapassar 100%. Cartões em verde indicam cobertura ≥ 80%.', { x: MX, y: 1.35, w: CW, h: 0.18, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })

  const cols = 4, vw = 2.75, vgap = 0.25
  const vtw = cols * vw + (cols - 1) * vgap
  const vx = (PW - vtw) / 2

  let cardY = 1.65
  d.vacinaGrupos.forEach((g) => {
    if (cardY > 6.2) return
    s.addText(g.titulo.toUpperCase(), { x: vx, y: cardY, w: vtw, h: 0.2, fontSize: 8, bold: true, color: INK, fontFace: FONT_BODY, charSpacing: 0.3 })
    cardY += 0.26
    const items = g.items.slice(0, 8)
    const ch = 0.85
    items.forEach((v, i) => {
      const col = i % cols, row = Math.floor(i / cols)
      const cx = vx + col * (vw + vgap), cy = cardY + row * (ch + 0.12)
      addVacinaCard(s, cx, cy, vw, v.label, v.pct, d.vacAno ?? '')
    })
    cardY += Math.ceil(items.length / cols) * (ch + 0.12) + 0.06
  })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 10 · INSIGHTS ───────────────────────────────────────────────── */
function addSlideInsightsPI(pres: pptxgen, n: ReportNarrative, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '✦', C_GOLD, 'Inteligência', 'Orientações e Insights', 'Recomendações estratégicas com base nos dados (Pacto pelas Crianças)')

  n.insights.slice(0, 3).forEach((ins, i) => {
    const cy = 1.45 + i * 1.35
    addInsightCard(s, MX, cy, CW, i + 1, ins.titulo, ins.texto)
  })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE 11 · CARTA ──────────────────────────────────────────────────── */
function addSlideCartaPI(pres: pptxgen, n: ReportNarrative, d: ReportData) {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  const isEst = d.escopo === 'estadual'
  addSec(s, '✦', C_GREEN, 'Compromisso', `Carta do Pacto ${isEst ? 'ao Estado' : 'ao Município'}`, 'Reconhecimento e recomendações para gestores locais')

  addCarta(s, MX, 1.55, CW, n.cartaBullets)

  /* assinatura — Isabel Fonteles */
  const sigY = 3.7
  s.addShape('ellipse', { x: MX, y: sigY, w: 0.62, h: 0.62, fill: { color: C_PINK } })
  s.addText('IF', { x: MX, y: sigY, w: 0.62, h: 0.62, fontSize: 16, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  s.addText('Isabel Fonteles', { x: MX + 0.8, y: sigY + 0.04, w: 8, h: 0.3, fontSize: 14, bold: true, color: INK, fontFace: FONT_TITLE })
  s.addText('Primeira-Dama do Estado do Piauí · Coordenadora do Pacto pelas Crianças', { x: MX + 0.8, y: sigY + 0.36, w: 9, h: 0.26, fontSize: 10, color: MUTED, fontFace: FONT_BODY })

  /* fontes no rodapé do conteúdo */
  s.addText('Fontes: PPI — Piauí Primeira Infância · SIM (DATASUS/MS) · RNDS / SI-PNI.', { x: MX, y: 6.4, w: CW, h: 0.24, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  addFooter(s, BRAND_PI)
}

/* ── SLIDE EXTRA · RECOMENDAÇÕES DE IA ──────────────────────────────────── */
function addSlideRecomendacoesPI(pres: pptxgen, d: ReportData, rec: RecomendacaoTopico, accent: string) {
  const s = pres.addSlide()
  s.background = { color: NAVY_DEEP }
  /* fundo navy com profundidade — consistente com a capa */
  addGradientBand(s, 0, 0, PW, PH, [
    { pos: 0, color: NAVY }, { pos: 0.55, color: NAVY2 }, { pos: 1, color: NAVY_DEEP },
  ], 60)
  /* fio de marca no topo */
  addStrip6(s, 0, 0.07)
  /* círculo decorativo translúcido na cor de acento */
  s.addShape('ellipse', { x: PW - 2.6, y: -1.4, w: 3.6, h: 3.6, fill: { color: accent, transparency: 90 } })

  /* cabeçalho */
  s.addText('INTELIGÊNCIA · RECOMENDAÇÕES', { x: MX, y: 0.5, w: CW, h: 0.24, fontSize: 11, bold: true, color: accent, fontFace: FONT_BODY, charSpacing: 1.8 })
  s.addText(`Recomendações — ${rec.titulo}`, { x: MX, y: 0.8, w: CW, h: 0.56, fontSize: 26, bold: true, color: SURFACE, fontFace: FONT_TITLE })
  s.addShape('rect', { x: MX + 0.02, y: 1.42, w: 0.6, h: 0.04, fill: { color: accent } })
  s.addText('Análise gerada por IA a partir dos dados reais consolidados deste recorte.', { x: MX, y: 1.52, w: CW, h: 0.22, fontSize: 9, italic: true, color: WHITE_55, fontFace: FONT_BODY })

  const colGap = 0.5
  const colW = (CW - colGap) / 2
  const blockY = 2.0, blockH = 4.7

  /* coluna esquerda — pontos de atenção identificados */
  s.addShape('roundRect', { x: MX, y: blockY, w: colW, h: blockH, fill: { color: SURFACE, transparency: 92 }, line: { color: SURFACE, width: 0.5, transparency: 80 }, rectRadius: 0.08 })
  s.addShape('rect', { x: MX, y: blockY, w: 0.06, h: blockH, fill: { color: YELLOW } })
  s.addText('PONTOS DE ATENÇÃO IDENTIFICADOS', { x: MX + 0.28, y: blockY + 0.2, w: colW - 0.5, h: 0.24, fontSize: 11, bold: true, color: YELLOW, fontFace: FONT_BODY, charSpacing: 0.8 })
  const probs = rec.problemas.slice(0, 6)
  s.addText(
    (probs.length ? probs : ['Os indicadores deste tópico estão dentro do esperado para o recorte analisado.'])
      .map((p, i, arr) => ({ text: p + (i < arr.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2022', indent: 14 }, color: WHITE_90 } })),
    { x: MX + 0.28, y: blockY + 0.56, w: colW - 0.5, h: blockH - 0.76, fontSize: 12, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.18, paraSpaceAfter: 7 },
  )

  /* coluna direita — condutas recomendadas */
  const rx = MX + colW + colGap
  s.addShape('roundRect', { x: rx, y: blockY, w: colW, h: blockH, fill: { color: SURFACE, transparency: 92 }, line: { color: SURFACE, width: 0.5, transparency: 80 }, rectRadius: 0.08 })
  s.addShape('rect', { x: rx, y: blockY, w: 0.06, h: blockH, fill: { color: GREEN_L } })
  s.addText('CONDUTAS RECOMENDADAS', { x: rx + 0.28, y: blockY + 0.2, w: colW - 0.5, h: 0.24, fontSize: 11, bold: true, color: GREEN_L, fontFace: FONT_BODY, charSpacing: 0.8 })
  const recs = rec.recomendacoes.slice(0, 6)
  s.addText(
    (recs.length ? recs : ['Manter o acompanhamento e os registros atualizados na plataforma PPI.'])
      .map((r, i, arr) => ({ text: r + (i < arr.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2192', indent: 16 }, color: WHITE_90 } })),
    { x: rx + 0.28, y: blockY + 0.56, w: colW - 0.5, h: blockH - 0.76, fontSize: 12, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.18, paraSpaceAfter: 7 },
  )

  addFooter(s, BRAND_PI)
}

/* ═══════════════════════════════════════════════════════════════════════════
   ███  IMPLANTAÇÃO DA PLATAFORMA PPI  ███
   Estado da adesão à plataforma em três slides: profissionais cadastrados,
   unidades cadastradas e solicitações de cadastro. Cada recorte é apresentado
   em DOIS blocos distintos — por ÁREA DE ATUAÇÃO (Saúde / Educação / Assistência
   Social) e por MUNICÍPIO — nunca combinados. TERRITÓRIO (agregação geográfica)
   só aparece nas solicitações e apenas no escopo estadual.
   ═══════════════════════════════════════════════════════════════════════════ */

/* cor por área de atuação — Saúde=verde, Educação=teal, Assistência=laranja */
const IMPL_COR_SAUDE  = C_GREEN
const IMPL_COR_EDUC   = C_TEAL
const IMPL_COR_ASSIST = C_ORANGE
const implAreaColor = (area: string): string => {
  const a = norm(area)
  if (a.includes('saude')) return IMPL_COR_SAUDE
  if (a.includes('educ')) return IMPL_COR_EDUC
  if (a.includes('assist')) return IMPL_COR_ASSIST
  return C_NAVY
}

/* barras horizontais por categoria — mesmo padrão visual das faixas etárias
   (rótulo à esquerda, barra arredondada na cor da categoria, valor + % à direita) */
function addImplBars(
  s: pptxgen.Slide, x: number, y: number, w: number,
  items: { label: string; value: number; color: string }[],
): number {
  const total = items.reduce((sx, it) => sx + it.value, 0) || 1
  const max = Math.max(...items.map(it => it.value), 1)
  const labelW = 1.85, valW = 1.7, rowH = 0.5
  const barMax = Math.max(w - labelW - valW - 0.2, 0.5)
  items.forEach((it, i) => {
    const by = y + i * rowH
    const bw = Math.max((it.value / max) * barMax, 0.3)
    s.addText(it.label, { x, y: by, w: labelW, h: 0.34, fontSize: 10, color: MUTED, fontFace: FONT_BODY, valign: 'middle' })
    s.addShape('roundRect', { x: x + labelW, y: by + 0.04, w: bw, h: 0.26, fill: { color: it.color }, rectRadius: 0.03 })
    s.addText(`${fmt(it.value)} · ${pct(it.value / total * 100)}`, { x: x + labelW + bw + 0.1, y: by, w: valW, h: 0.34, fontSize: 9.5, bold: true, color: INK, fontFace: FONT_BODY, valign: 'middle' })
  })
  return items.length * rowH
}

/* box de fonte padrão (idêntico ao usado nos demais slides PI) */
function addImplFonte(s: pptxgen.Slide, texto: string, accent: string) {
  s.addShape('rect', { x: MX, y: 6.1, w: CW, h: 0.6, fill: { color: SURFACE }, line: { color: LINE, width: 0.4 }, rectRadius: 0.1 })
  s.addShape('rect', { x: MX, y: 6.1, w: 0.05, h: 0.6, fill: { color: accent } })
  s.addText('Fonte dos dados', { x: MX + 0.18, y: 6.16, w: 3, h: 0.2, fontSize: 7, bold: true, color: MUTED, fontFace: FONT_BODY })
  s.addText(texto, { x: MX + 0.18, y: 6.36, w: CW - 0.36, h: 0.2, fontSize: 8, color: MUTED, fontFace: FONT_BODY })
}

/* três cards de área (Saúde / Educação / Assistência) distribuídos na largura
   total, seguidos de barras horizontais largas — layout usado por profissionais
   e unidades, ambos recortados APENAS por área de atuação. */
function addImplPorArea(
  s: pptxgen.Slide, tituloBloco: string,
  saude: number, educacao: number, assistencia: number,
) {
  const total = saude + educacao + assistencia || 1
  const gap = 0.4
  const cardW = (CW - gap * 2) / 3
  const cards: [string, number, string][] = [
    ['Saúde', saude, IMPL_COR_SAUDE],
    ['Educação', educacao, IMPL_COR_EDUC],
    ['Assistência Social', assistencia, IMPL_COR_ASSIST],
  ]
  cards.forEach(([lbl, v, cor], i) => {
    addStatCard(s, MX + i * (cardW + gap), 1.7, cardW, lbl, fmt(v), `${pct(v / total * 100)} do total`, cor)
  })

  /* barras horizontais largas — proporção visual entre as áreas */
  s.addText(tituloBloco, { x: MX, y: 3.45, w: CW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  addImplBars(s, MX, 3.9, CW, [
    { label: 'Saúde', value: saude, color: IMPL_COR_SAUDE },
    { label: 'Educação', value: educacao, color: IMPL_COR_EDUC },
    { label: 'Assistência Social', value: assistencia, color: IMPL_COR_ASSIST },
  ])
}

/* ── SLIDE · IMPLANTAÇÃO — PROFISSIONAIS CADASTRADOS ───────────────────────
   Recorte único: por ÁREA de atuação (Saúde / Educação / Assistência Social). */
function addSlideImplProfissionaisPI(pres: pptxgen, d: ReportData) {
  const im = d.implantacao
  if (!im) return
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '✦', C_TEAL, 'Implantação', 'Profissionais Cadastrados no PPI', 'Adesão dos profissionais à plataforma, por área de atuação')

  const pa = im.profissionais.porArea

  /* faixa de total centralizada acima dos cards de área */
  s.addText([
    { text: `${fmt(pa.total)}  `, options: { fontSize: 22, bold: true, color: C_TEAL, fontFace: FONT_TITLE } },
    { text: 'profissionais cadastrados na plataforma PPI', options: { fontSize: 12, color: MUTED, fontFace: FONT_BODY } },
  ], { x: MX, y: 1.32, w: CW, h: 0.3, align: 'center', valign: 'middle' })

  addImplPorArea(s, 'Profissionais por área de atuação', pa.saude, pa.educacao, pa.assistencia)

  addImplFonte(s, 'Profissionais cadastrados — Plataforma PPI (Piauí Primeira Infância). Área = área de atuação do profissional.', C_TEAL)
  addFooter(s, BRAND_PI)
}

/* ── SLIDE · IMPLANTAÇÃO — UNIDADES CADASTRADAS ────────────────────────────
   Recorte único: por ÁREA de atuação (Saúde / Educação / Assistência Social). */
function addSlideImplUnidadesPI(pres: pptxgen, d: ReportData) {
  const im = d.implantacao
  if (!im) return
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '✦', C_TEAL, 'Implantação', 'Unidades Cadastradas no PPI', 'Cobertura de unidades na plataforma, por área de atuação')

  const ua = im.unidades.porArea

  /* faixa de total centralizada acima dos cards de área */
  s.addText([
    { text: `${fmt(im.unidades.total)}  `, options: { fontSize: 22, bold: true, color: C_TEAL, fontFace: FONT_TITLE } },
    { text: 'unidades cadastradas na plataforma PPI', options: { fontSize: 12, color: MUTED, fontFace: FONT_BODY } },
  ], { x: MX, y: 1.32, w: CW, h: 0.3, align: 'center', valign: 'middle' })

  addImplPorArea(s, 'Unidades por área de atuação', ua.saude, ua.educacao, ua.assistencia)

  addImplFonte(s, 'Unidades cadastradas — Plataforma PPI (Piauí Primeira Infância). Área = área de atuação da unidade.', C_TEAL)
  addFooter(s, BRAND_PI)
}

/* ── SLIDE · IMPLANTAÇÃO — SOLICITAÇÕES DE CADASTRO ────────────────────────
   Card de total + gráfico por ÁREA de atuação. TERRITÓRIO somente no escopo
   estadual (municipal não exibe território — porTerritorio virá vazio). */
function addSlideImplSolicitacoesPI(pres: pptxgen, d: ReportData) {
  const im = d.implantacao
  if (!im) return
  const isEst = d.escopo === 'estadual'
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, fmtLocPI(d), d.mesAno, BRAND_PI)
  addBrandStrip(s)
  addSec(s, '✦', C_TEAL, 'Implantação', 'Solicitações de Cadastro', `Pedidos de cadastro na plataforma por área de atuação${isEst ? ' e por território' : ''}`)

  const sol = im.solicitacoes

  /* coluna esquerda — total + por ÁREA de atuação */
  const colW = isEst ? 5.7 : CW
  addStatCard(s, MX, 1.5, isEst ? colW : colW / 2 - 0.2, 'Total de solicitações', fmt(sol.total), 'pedidos de cadastro registrados', C_TEAL)

  s.addText('Solicitações por área de atuação', { x: MX, y: 2.95, w: colW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  const areas = [...sol.porArea].sort((a, b) => b.total - a.total)
  if (areas.length) {
    addImplBars(s, MX, 3.35, colW, areas.map(a => ({ label: fmtLabel(a.area), value: a.total, color: implAreaColor(a.area) })))
  } else {
    s.addText('Sem solicitações por área no período.', { x: MX, y: 3.35, w: colW, h: 0.4, fontSize: 9.5, italic: true, color: MUTED, fontFace: FONT_BODY })
  }

  /* coluna direita — por TERRITÓRIO (somente estadual) */
  if (isEst) {
    const colR = MX + colW + 0.45, colRW = PW - colR - MX
    s.addText('Solicitações por território', { x: colR, y: 1.5, w: colRW, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
    const terrs = [...sol.porTerritorio].sort((a, b) => b.total - a.total).slice(0, 14)
    if (terrs.length) {
      addTabela(s, colR, 1.9, colRW, ['Território', 'Solicitações'],
        terrs.map(t => [t.territorio, fmt(t.total)]),
        [colRW * 0.64, colRW * 0.36], C_TEAL, 0.30)
    } else {
      s.addText('Sem solicitações por território no período.', { x: colR, y: 1.9, w: colRW, h: 0.4, fontSize: 9.5, italic: true, color: MUTED, fontFace: FONT_BODY })
    }
  }

  addImplFonte(s, `Solicitações de cadastro — Plataforma PPI (Piauí Primeira Infância). Área = área de atuação${isEst ? '; território = agregação geográfica' : ''}.`, C_TEAL)
  addFooter(s, BRAND_PI)
}

/* ── MAIN BUILDER PIAUÍ ────────────────────────────────────────────────── */
export function buildPresentation(data: ReportData, narrative: ReportNarrative, topicos?: string[], recomendacoes?: Recomendacoes): pptxgen {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE'
  pres.author = 'Pacto pelas Crianças · Piauí'
  pres.title = `Relatório Primeira Infância - ${fmtLocPI(data)}`
  pres.subject = 'Relatório de Indicadores da Primeira Infância'
  pres.company = 'Governo do Estado do Piauí'

  /* Quando `topicos` é fornecido (não-vazio), apenas os slides cujo ID está
     na lista são gerados. Sem `topicos` → comportamento atual (todos). */
  const filtrar = Array.isArray(topicos) && topicos.length > 0
  const want = (id: string) => !filtrar || topicos!.includes(id)

  /* cor de acento por tópico — alinhada à seção correspondente */
  const ACCENT_TOPICO: Record<string, string> = {
    'demografia': C_PURPLE,
    'mortalidade-materna': C_YELLOW,
    'mortalidade-infantil': C_YELLOW,
    'nutricao': C_PURPLE,
    'educacao': C_GREEN,
    'cobertura-vacinal': C_TEAL,
  }
  /* insere o slide de recomendações logo após o slide de dados do tópico */
  const addRec = (id: string) => {
    const r = recomendacoes?.[id]
    if (r) addSlideRecomendacoesPI(pres, data, r, ACCENT_TOPICO[id] ?? C_GOLD)
  }

  /* Capa, Panorama, Insights e Carta são estruturais — sempre presentes. */
  addSlideCapaPI(pres, data)
  addSlidePanoramaPI(pres, data, narrative)

  /* Implantação da plataforma PPI — profissionais, unidades e solicitações.
     Só entra quando a camada de dados popula `data.implantacao`. */
  if (data.implantacao && want('implantacao')) {
    addSlideImplProfissionaisPI(pres, data)
    addSlideImplUnidadesPI(pres, data)
    addSlideImplSolicitacoesPI(pres, data)
    addRec('implantacao')
  }

  if (want('demografia')) {
    addSlideCriancasPI(pres, data, narrative)
    addSlideGestantesPI(pres, data, narrative)
    addRec('demografia')
  }
  if (want('mortalidade-materna')) {
    addSlideMaternaPI(pres, data)
    addSlideCausasMaternasPI(pres, data)
    addSlideObitosMaternos2026PI(pres, data)
    addSlideCausasIdentificadasPI(pres)
    addSlideEstrategiaPPI(pres)
    addRec('mortalidade-materna')
  }
  if (want('mortalidade-infantil')) { addSlideInfantilPI(pres, data);            addRec('mortalidade-infantil') }
  if (want('nutricao'))             { addSlideNutricaoPI(pres, data, narrative); addRec('nutricao') }
  if (want('educacao'))             { addSlideEducacaoPI(pres, data, narrative); addRec('educacao') }
  if (want('cobertura-vacinal'))    { addSlideVacinasPI(pres, data);             addRec('cobertura-vacinal') }

  addSlideInsightsPI(pres, narrative, data)
  addSlideCartaPI(pres, narrative, data)

  return pres
}

/* ═══════════════════════════════════════════════════════════════════════════
   ███  REVISTA · ALERTA 2026 — Mortalidade Materna no Piauí  ███
   Recria, em formato .pptx, o conteúdo editorial curado da "Revista Alerta 2026"
   (buildRevistaMaternaHtml de reportTemplate.ts) reaproveitando o mesmo sistema
   de design da apresentação Piauí (topbar, sec, footer, brand-strip, destaque,
   gráfico de linha, carta). Dados = revista; design = pptx existente.
   ═══════════════════════════════════════════════════════════════════════════ */

/* paleta editorial da revista (idêntica ao objeto P de buildRevistaMaternaHtml) */
const REV = {
  navy: '18406E', teal: '0E9DB8', pink: 'C2185B', orange: 'E8650A',
  purple: '9D4CB3', green: '10956D', salmon: 'F16A6A', gold: GOLD,
} as const

/* card editorial — corresponde ao .alerta/.card do HTML da revista:
   fundo branco, régua de acento à esquerda, título display + corpo.
   `body`: string (parágrafo) ou string[] (lista com marcadores). */
function revCard(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  accent: string, title: string, body: string | string[],
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addShape('rect', { x, y: y + 0.08, w: 0.06, h: h - 0.16, fill: { color: accent } })
  s.addText(title, { x: x + 0.26, y: y + 0.14, w: w - 0.46, h: 0.32, fontSize: 12.5, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'top' })
  const bodyY = y + 0.52, bodyH = h - 0.66
  if (Array.isArray(body)) {
    s.addText(
      body.map((t, i, a) => ({ text: t + (i < a.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2022', indent: 12 }, color: INK } })),
      { x: x + 0.26, y: bodyY, w: w - 0.5, h: bodyH, fontSize: 9.5, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.12, paraSpaceAfter: 3 },
    )
  } else {
    s.addText(body, { x: x + 0.26, y: bodyY, w: w - 0.5, h: bodyH, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.16 })
  }
}

/* faixa de alerta — corresponde a .alerta.{azul|amarelo|verde} do HTML:
   régua de acento, tile colorido com glifo, título + corpo. */
function revAlert(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  accent: string, tileBg: string, title: string, body: string,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.06 })
  s.addShape('rect', { x, y: y + 0.08, w: 0.06, h: h - 0.16, fill: { color: accent } })
  const tile = 0.42
  s.addShape('roundRect', { x: x + 0.24, y: y + 0.2, w: tile, h: tile, fill: { color: tileBg }, rectRadius: 0.09 })
  s.addText('i', { x: x + 0.24, y: y + 0.18, w: tile, h: tile, fontSize: 17, bold: true, italic: true, color: accent, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  const tx = x + 0.24 + tile + 0.22, tw = x + w - tx - 0.24
  s.addText(title, { x: tx, y: y + 0.16, w: tw, h: 0.3, fontSize: 12, bold: true, color: INK, fontFace: FONT_TITLE })
  s.addText(body, { x: tx, y: y + 0.48, w: tw, h: h - 0.6, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.2 })
}

/* etapa numerada — corresponde ao revStep() do HTML (fluxos assistenciais). */
function revStep(
  s: pptxgen.Slide, x: number, y: number, w: number, h: number,
  num: number, color: string, title: string, desc: string,
) {
  s.addShape('roundRect', { x, y, w, h, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.08 })
  s.addShape('rect', { x, y, w, h: 0.06, fill: { color } })
  const bd = 0.42
  s.addShape('ellipse', { x: x + 0.2, y: y + 0.2, w: bd, h: bd, fill: { color } })
  s.addText(String(num), { x: x + 0.2, y: y + 0.19, w: bd, h: bd, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  s.addText(title, { x: x + 0.2, y: y + 0.7, w: w - 0.4, h: 0.34, fontSize: 10.5, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'top' })
  s.addText(desc, { x: x + 0.2, y: y + 1.04, w: w - 0.4, h: h - 1.14, fontSize: 8.3, color: MUTED, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.08 })
}

/* barras horizontais — corresponde a revBarsH/revBarsV do HTML (macrorregiões, causas). */
function revBarsH(
  s: pptxgen.Slide, x: number, y: number, w: number, title: string,
  items: { label: string; valor: number; valStr?: string; color: string }[],
  rowH = 0.42,
) {
  s.addText(title, { x, y, w, h: 0.26, fontSize: 11, bold: true, color: INK, fontFace: FONT_BODY })
  const labelW = 3.4, valW = 1.5
  const trackX = x + labelW + 0.15
  const trackMaxW = w - labelW - valW - 0.3
  const vmax = Math.max(...items.map(i => i.valor), 1)
  let by = y + 0.42
  items.forEach(it => {
    s.addText(it.label, { x, y: by, w: labelW, h: rowH - 0.06, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY, valign: 'middle', align: 'right' })
    s.addShape('roundRect', { x: trackX, y: by + 0.09, w: trackMaxW, h: 0.18, fill: { color: 'ECE8DF' }, rectRadius: 0.09 })
    const bw = Math.max((it.valor / vmax) * trackMaxW, 0.12)
    s.addShape('roundRect', { x: trackX, y: by + 0.09, w: bw, h: 0.18, fill: { color: it.color }, rectRadius: 0.09 })
    s.addText(it.valStr ?? String(it.valor), { x: trackX + trackMaxW + 0.12, y: by, w: valW, h: rowH - 0.06, fontSize: 10, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'middle' })
    by += rowH
  })
  return by
}

const REV_BRAND = 'Pacto pelas Crianças'

/* ── SLIDE 1 · CAPA ────────────────────────────────────────────────────────
   Dossiê técnico-editorial. Composição editorial assimétrica: bloco
   tipográfico à esquerda + medalhão do Pacto à direita como contrapeso.
   Assinatura: anéis concêntricos de "pulso/alerta" irradiando atrás do
   medalhão (radar/batimento — específico do tema "Alerta"). Faixa discreta
   com os três números-manchete (81,9 · 12 · +33,3%) antecipa o conteúdo. */
const REV_INK   = '0E2447'   /* navy profundo do campo */
const REV_SLATE = '9FB0C8'   /* ardósia — textos de apoio */
const REV_GOLD  = 'E9C84A'   /* ouro Pacto */
const REV_CORAL = 'F16A6A'   /* coral de alerta (usado com parcimônia) */
function addRevCapa(pres: pptxgen, _mesAno: string, corte: string, _dataGeracao: string) {
  const s = pres.addSlide()
  s.background = { color: REV_INK }

  /* campo navy com profundidade — gradient horizontal (esquerda legível → direita mais escura) */
  addGradientBand(s, 0, 0, PW, PH, [{ pos: 0, color: '17325C' }, { pos: 1, color: REV_INK }], 60)
  /* atmosfera: brilho teal muito sutil no canto inferior esquerdo */
  s.addShape('ellipse', { x: -2.2, y: 4.4, w: 6.2, h: 6.2, fill: { color: '1F8A80', transparency: 92 }, line: { type: 'none' } })

  /* ── ASSINATURA · anéis de pulso/alerta atrás do medalhão ── */
  const cx = 9.95, cy = 3.35
  ;[[1.34, 70], [1.82, 80], [2.32, 88], [2.86, 93]].forEach(([r, t]) => {
    s.addShape('ellipse', { x: cx - r, y: cy - r, w: r * 2, h: r * 2, fill: { color: REV_INK, transparency: 100 }, line: { color: REV_GOLD, width: 1, transparency: t } })
  })

  /* ── topo: logo PPI branca à esquerda + selo textual à direita ── */
  const logoHor = loadImg(PI_LOGO_HOR_BRANCA)
  if (logoHor) {
    const lh = 0.56, lw = lh * (1080 / 312)
    s.addImage({ data: logoHor, x: MX, y: 0.56, w: lw, h: lh })
  } else {
    s.addText(REV_BRAND, { x: MX, y: 0.56, w: 6, h: 0.56, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE, valign: 'middle' })
  }
  s.addText('PACTO PELAS CRIANÇAS · GOVERNO DO PIAUÍ', { x: PW - MX - 6, y: 0.6, w: 6, h: 0.44, fontSize: 9, bold: true, color: REV_SLATE, fontFace: FONT_BODY, align: 'right', valign: 'middle', charSpacing: 1.2 })

  /* ── eyebrow ── */
  s.addShape('rect', { x: MX, y: 2.12, w: 0.44, h: 0.03, fill: { color: REV_GOLD } })
  s.addText('RELATÓRIO TÉCNICO-EDITORIAL · PIAUÍ', { x: MX + 0.6, y: 2.0, w: 6.5, h: 0.26, fontSize: 10.5, bold: true, color: REV_GOLD, fontFace: FONT_BODY, charSpacing: 2.6, valign: 'middle' })

  /* ── pré-título + hero ── */
  s.addText('Mortalidade materna no Piauí', { x: MX - 0.02, y: 2.4, w: 7.7, h: 0.5, fontSize: 22, color: 'D7E0EC', fontFace: FONT_TITLE, valign: 'middle' })
  s.addText('Alerta 2026', { x: MX - 0.06, y: 2.9, w: 8, h: 1.2, fontSize: 66, bold: true, color: REV_GOLD, fontFace: FONT_TITLE, charSpacing: -0.5, valign: 'middle' })
  /* régua coral curta sob o hero (sinal de alerta, sem exagero) */
  s.addShape('rect', { x: MX, y: 4.2, w: 1.45, h: 0.06, fill: { color: REV_CORAL } })

  /* ── lead ── */
  s.addText('Síntese do alerta epidemiológico — tendência, territórios, causas e resposta assistencial imediata da rede.',
    { x: MX, y: 4.42, w: 6.95, h: 0.62, fontSize: 12.5, italic: true, color: REV_SLATE, fontFace: FONT_BODY, lineSpacingMultiple: 1.34, valign: 'top' })

  /* ── cover tease · três números-manchete (antecipa o conteúdo) ── */
  const barY = 5.5, barW = 7.15, barH = 1.02
  s.addShape('roundRect', { x: MX, y: barY, w: barW, h: barH, fill: { color: SURFACE, transparency: 93 }, line: { color: SURFACE, width: 0.5, transparency: 84 }, rectRadius: 0.09 })
  const stats: { v: string; l: string; c: string }[] = [
    { v: '81,9', l: 'razão de mort. materna 2026*', c: REV_GOLD },
    { v: '12', l: 'óbitos maternos*', c: SURFACE },
    { v: '+33,3%', l: 'variação vs. 2025', c: REV_CORAL },
  ]
  const itemW = barW / 3
  stats.forEach((st, i) => {
    const ix = MX + i * itemW
    s.addText(st.v, { x: ix + 0.26, y: barY + 0.14, w: itemW - 0.3, h: 0.46, fontSize: 25, bold: true, color: st.c, fontFace: FONT_TITLE, valign: 'middle' })
    s.addText(st.l, { x: ix + 0.28, y: barY + 0.62, w: itemW - 0.36, h: 0.32, fontSize: 8.3, color: REV_SLATE, fontFace: FONT_BODY, valign: 'top' })
    if (i < 2) s.addShape('line', { x: ix + itemW, y: barY + 0.2, w: 0, h: barH - 0.4, line: { color: SURFACE, width: 0.5, transparency: 80 } })
  })

  /* ── medalhão branco com a logo colorida do Pacto (contrapeso à direita) ── */
  const med = 2.5, medX = cx - med / 2, medY = cy - med / 2
  s.addShape('ellipse', { x: medX - 0.06, y: medY - 0.06, w: med + 0.12, h: med + 0.12, fill: { color: REV_GOLD, transparency: 70 }, line: { type: 'none' } })
  s.addShape('ellipse', { x: medX, y: medY, w: med, h: med, fill: { color: SURFACE }, line: { type: 'none' } })
  const logo = loadImg('logo-pacto-colorida.png')
  if (logo) {
    const lg = med * 0.84
    s.addImage({ data: logo, x: medX + (med - lg) / 2, y: medY + (med - lg) / 2, w: lg, h: lg })
  }

  /* ── rodapé: fio de marca 6-cores + wordmark + corte ── */
  addStrip6(s, PH - 0.08, 0.08)
  s.addText('Piauí Primeira Infância · Pacto pelas Crianças', { x: MX, y: 6.74, w: 7.5, h: 0.3, fontSize: 11, bold: true, color: 'B3BECC', fontFace: FONT_TITLE, valign: 'middle' })
  s.addText(`Dados parciais até ${corte}`, { x: PW - MX - 4.5, y: 6.76, w: 4.5, h: 0.3, fontSize: 10, color: REV_SLATE, fontFace: FONT_BODY, align: 'right', valign: 'middle' })
}

/* helper de chrome comum às páginas internas da revista */
function revPage(pres: pptxgen, mesAno: string, num: string, accent: string, kicker: string, title: string, sub: string): pptxgen.Slide {
  const s = pres.addSlide()
  s.background = { color: PAPER }
  addTopbar(s, 'Piauí', mesAno, REV_BRAND)
  addBrandStrip(s)
  addSec(s, num, accent, kicker, title, sub)
  return s
}

function addRevFoot(s: pptxgen.Slide, corte: string) {
  s.addText(`Mortalidade materna no Piauí · dados parciais até ${corte}`, { x: MX, y: 6.86, w: 8, h: 0.2, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY })
  addFooter(s, 'Piauí Primeira Infância')
}

/* ── SLIDE 2 · SÍNTESE ─────────────────────────────────────────────────── */
function addRevSintese(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '1', REV.gold, 'Síntese', 'Sumário executivo do alerta epidemiológico',
    'A razão de mortalidade materna parcial de 2026 apresenta elevação e requer resposta assistencial imediata.')

  const cw = 2.75, cgap = 0.32
  const tx = (PW - (cw * 4 + cgap * 3)) / 2
  const cy = 1.5
  addDestaque(s, tx, cy, cw, 'Razão de mort. materna 2026*', '81,9', 'óbitos por 100 mil NV', REV.pink)
  addDestaque(s, tx + (cw + cgap), cy, cw, 'Óbitos 2026*', '12', `até ${corte}`, REV.orange)
  addDestaque(s, tx + (cw + cgap) * 2, cy, cw, 'Nascidos vivos*', '14.651', 'SINASC parcial', REV.teal)
  addDestaque(s, tx + (cw + cgap) * 3, cy, cw, 'Variação', '+33,3%', 'Razão de 61,4 para 81,9', REV.purple)

  const gap = 0.4, cardW = (CW - gap) / 2, cardY = 3.05, cardH = 2.35
  revCard(s, MX, cardY, cardW, cardH, REV.pink, 'Leitura para decisão', [
    'Reduzir vazios assistenciais nos hospitais regionais.',
    'Garantir resposta de especialista em tempo oportuno.',
    'Padronizar protocolos para causas evitáveis.',
    'Monitorar semanalmente óbitos e near miss.',
  ])
  revCard(s, MX + cardW + gap, cardY, cardW, cardH, REV.teal, 'Resposta integrada',
    'A resposta assistencial combina vigilância, estratificação de risco, atenção básica, teleobstetrícia de urgência, Piauí Saúde Digital para alto risco e acompanhamento puerperal. O dado de 2026 não deve esperar o fechamento anual: mesmo parcial, já ultrapassa 2025.')

  revAlert(s, MX, 5.65, CW, 1.02, REV.gold, YELLOW_BG, 'Mensagem central',
    'Transformar dados preocupantes em cuidado real: identificar risco, agir antes do agravamento, reduzir atrasos de decisão e aproximar especialistas das equipes regionais.')
  addRevFoot(s, corte)
}

/* ── SLIDE 3 · TENDÊNCIA ───────────────────────────────────────────────── */
function addRevTendencia(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '2', REV.teal, 'Tendência', 'Evolução da razão de mortalidade materna (2022–2026)',
    'Após redução em 2025, a razão parcial de 2026 retorna a patamar elevado.')

  const trend = [
    { ano: 2022, taxa: 87.5 }, { ano: 2023, taxa: 54.6 }, { ano: 2024, taxa: 88.6 },
    { ano: 2025, taxa: 61.4 }, { ano: 2026, taxa: 81.9 },
  ]
  s.addText('A razão de mortalidade materna expressa óbitos maternos por 100 mil nascidos vivos. A referência global recomendada é inferior a 70/100 mil NV.',
    { x: MX, y: 1.42, w: CW, h: 0.3, fontSize: 9.5, italic: true, color: MUTED, fontFace: FONT_BODY })
  addMultiLineChartCard(s, MX, 1.85, CW, 2.9, 'Razão de mortalidade materna parcial por ano',
    trend.map(t => String(t.ano)),
    [{ name: 'Razão', color: REV.teal, values: trend.map(t => t.taxa) }], dec)

  const gap = 0.36, cardW = (CW - gap * 2) / 3, cardY = 4.95, cardH = 1.7
  revCard(s, MX, cardY, cardW, cardH, REV.teal, 'Sinal precoce', 'O ano ainda é parcial, mas o indicador já ultrapassa o valor de 2025.')
  revCard(s, MX + cardW + gap, cardY, cardW, cardH, REV.pink, 'Magnitude', `12 óbitos maternos registrados até ${corte}.`)
  revCard(s, MX + (cardW + gap) * 2, cardY, cardW, cardH, REV.orange, 'Resposta', 'A prioridade é encurtar o tempo entre risco, decisão e tratamento.')
  addRevFoot(s, corte)
}

/* ── SLIDE 4 · TERRITÓRIOS ─────────────────────────────────────────────── */
function addRevTerritorios(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '3', REV.orange, 'Territórios', 'Distribuição regional da razão parcial',
    'Em 2026, Litoral e Cerrados apresentam as maiores razões parciais de mortalidade materna.')

  const macro = [
    { label: 'Litoral', valor: 139.1, obitos: 4, color: REV.pink },
    { label: 'Cerrados', valor: 98.9, obitos: 3, color: REV.orange },
    { label: 'Meio Norte', valor: 60.4, obitos: 4, color: REV.teal },
    { label: 'Semiárido', valor: 47.1, obitos: 1, color: REV.purple },
  ]
  revBarsH(s, MX, 1.5, CW, 'Razão de mortalidade materna parcial em 2026 por macrorregião',
    macro.map(m => ({ label: m.label, valor: m.valor, valStr: m.valor.toFixed(1).replace('.', ','), color: m.color })))

  const cw = 2.75, cgap = 0.32
  const tx = (PW - (cw * 4 + cgap * 3)) / 2
  macro.forEach((m, i) => addDestaque(s, tx + i * (cw + cgap), 3.95, cw, m.label, m.valor.toFixed(1).replace('.', ','), `${m.obitos} óbito${m.obitos === 1 ? '' : 's'}`, m.color))

  revAlert(s, MX, 5.55, CW, 1.12, REV.navy, BLUE_BG, 'Nota de interpretação',
    'Macrorregiões com menor quantidade de nascidos vivos podem apresentar razão elevada com poucos óbitos. A gestão deve combinar três leituras: a razão de mortalidade materna, o número absoluto de óbitos e a capacidade local de resposta assistencial.')
  addRevFoot(s, corte)
}

/* ── SLIDE 5 · CAUSAS ──────────────────────────────────────────────────── */
function addRevCausas(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '4', REV.pink, 'Causas', 'Distribuição das causas dos óbitos maternos',
    'Agrupamento preliminar das causas em 2026, antes da conclusão das investigações.')

  const causas = [
    { label: 'Doenças clínicas maternas', valor: 3, color: REV.navy },
    { label: 'Infecção / sepse / ITU', valor: 2, color: REV.pink },
    { label: 'Hipertensão / eclâmpsia', valor: 2, color: REV.orange },
    { label: 'Causa obstétrica não especificada', valor: 2, color: REV.purple },
    { label: 'Hemorragia pós-parto', valor: 1, color: REV.teal },
    { label: 'Gravidez ectópica / aborto', valor: 1, color: REV.green },
    { label: 'Complicação do parto', valor: 1, color: REV.salmon },
  ]
  revBarsH(s, MX, 1.45, CW, 'Óbitos maternos 2026: agrupamento provável das causas',
    causas.map(c => ({ label: c.label, valor: c.valor, color: c.color })), 0.34)

  const gap = 0.4, cardW = (CW - gap) / 2, cardH = 1.0
  const rows: [string, string, string][] = [
    [REV.navy, 'Doenças clínicas maternas', 'Integração com cardiologia, endocrinologia, neurologia e pneumologia para gestantes clínicas complexas.'],
    [REV.teal, 'Infecção / sepse / ITU', 'Protocolo de sepse materna, antibioticoterapia em até 1 hora após suspeita, rastreamento e tratamento oportuno de ITU e protocolo para pielonefrite.'],
    [REV.pink, 'Hipertensão / eclâmpsia', 'Kit eclâmpsia, sulfato de magnésio, anti-hipertensivos e teleobstetrícia para PA grave.'],
    [REV.orange, 'Hemorragia / parto', 'Estratificação de risco hemorrágico, uterotônicos, ácido tranexâmico e rota de sangue.'],
  ]
  rows.forEach(([c, t, b], i) => {
    const cx = MX + (i % 2) * (cardW + gap)
    const cy = 4.45 + Math.floor(i / 2) * (cardH + 0.14)
    revCard(s, cx, cy, cardW, cardH, c, t, b)
  })
  addRevFoot(s, corte)
}

/* ── SLIDE 6 · FLUXO (teleobstetrícia de urgência) ─────────────────────── */
function addRevFluxo(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '5', REV.teal, 'Fluxo', 'Fluxo assistencial: teleobstetrícia de urgência',
    'Para gestante ou puérpera em hospital regional com sinais de gravidade ou gatilho clínico.')

  revAlert(s, MX, 1.45, CW, 0.98, REV.teal, 'E3F4F7', 'Rede de urgência obstétrica',
    'Em urgência/emergência, a gestante procura os hospitais regionais de referência. A equipe clínica aciona a plataforma Piauí Primeira Infância e realiza teleatendimento com obstetra de plantão 24 horas para manejo, estabilização e transferência.')

  const sgap = 0.24, sw = (CW - sgap * 3) / 4, sy = 2.6, sh = 1.55
  const steps: [number, string, string, string][] = [
    [1, REV.teal, 'Entrada e triagem', 'Sinais vitais, idade gestacional, comorbidades, queixa e sinais de risco.'],
    [2, REV.orange, 'Gatilho clínico', 'PA grave, sangramento, sepse, dispneia, dor torácica, choque ou alteração neurológica.'],
    [3, REV.teal, 'Aciona obstetra', 'Teleobstetrícia 24h com equipe local, regulação e registro padronizado.'],
    [4, REV.orange, 'Estabiliza e decide', 'Medicação, exames, sangue, antibiótico e transferência segura.'],
  ]
  steps.forEach(([n, c, t, d], i) => revStep(s, MX + i * (sw + sgap), sy, sw, sh, n, c, t, d))

  /* box navy — gatilhos obrigatórios */
  const boxY = 4.4, boxH = 2.25
  s.addShape('roundRect', { x: MX, y: boxY, w: CW, h: boxH, fill: { color: NAVY_DEEP }, rectRadius: 0.1 })
  s.addText('Gatilhos obrigatórios de teleobstetrícia', { x: MX + 0.3, y: boxY + 0.16, w: CW - 0.6, h: 0.32, fontSize: 13, bold: true, color: SURFACE, fontFace: FONT_TITLE })
  const gats = ['Hipertensão grave', 'Pré-eclâmpsia/eclâmpsia', 'Cefaleia/alteração neurológica', 'Dor torácica/dispneia', 'Sangramento', 'Choque', 'Parto iminente de alto risco', 'Suspeita de gravidez ectópica', 'Sepse/infecção grave', 'Diabetes descompensado', 'Dor abdominal grave', 'Necessidade de transferência']
  const cols = 3, colW = (CW - 0.6) / cols, gy0 = boxY + 0.58, gRowH = 0.4
  gats.forEach((g, i) => {
    const col = i % cols, row = Math.floor(i / cols)
    const gx = MX + 0.3 + col * colW, gy = gy0 + row * gRowH
    s.addShape('ellipse', { x: gx, y: gy + 0.07, w: 0.1, h: 0.1, fill: { color: YELLOW } })
    s.addText(g, { x: gx + 0.2, y: gy, w: colW - 0.28, h: 0.34, fontSize: 9.5, color: WHITE_90, fontFace: FONT_BODY, valign: 'middle' })
  })
  addRevFoot(s, corte)
}

/* ── SLIDE 7 · ALTO RISCO (ambulatório digital) ────────────────────────── */
function addRevAltoRisco(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '6', REV.purple, 'Alto risco', 'Ambulatório digital de alto risco',
    'A gestante de alto risco não deve permanecer sem avaliação especializada enquanto aguarda a referência.')

  revCard(s, MX, 1.4, CW, 1.28, REV.purple, 'Critério assistencial para gestantes de alto risco', [
    'Toda gestante classificada como alto risco deve ter teleconsulta pelo Piauí Saúde Digital em até 72 horas.',
    'Gestantes de risco habitual em condições especiais devem ser avaliadas em até 7 dias.',
    'A conduta deve orientar seguimento, exames pendentes, sinais de alarme e destino assistencial.',
  ])

  const sgap = 0.24, sw = (CW - sgap * 3) / 4, sy = 2.82, sh = 1.42
  const steps: [number, string, string, string][] = [
    [1, REV.orange, 'Estratifica', 'APS/hospital registra risco na caderneta ou prontuário.'],
    [2, REV.purple, 'Fila única', 'Gestantes de alto risco entram em fila regulada e transparente.'],
    [3, REV.orange, 'Teleconsulta', 'Obstetra orienta plano de cuidado enquanto aguarda referência.'],
    [4, REV.purple, 'Busca ativa', 'Faltosas e puérperas de risco com alertas D1, D3, D7 e D42.'],
  ]
  steps.forEach(([n, c, t, d], i) => revStep(s, MX + i * (sw + sgap), sy, sw, sh, n, c, t, d))

  const gap = 0.4, cardW = (CW - gap) / 2, cardY = 4.42, cardH = 2.24
  revCard(s, MX, cardY, cardW, cardH, REV.orange, 'Quem priorizar', [
    'Hipertensão, pré-eclâmpsia precoce ou HELLP',
    'Diabetes prévio ou insulinodependente',
    'Cardiopatia, doença respiratória ou renal',
    'Pielonefrite, infecção grave ou sepse prévia',
    'Placenta prévia/acretismo, anemia grave',
    'História de óbito fetal ou puérpera de risco',
  ])
  revCard(s, MX + cardW + gap, cardY, cardW, cardH, REV.teal, 'Produto esperado da teleconsulta',
    'Plano individual de cuidado: exames pendentes, medicações, sinais de alarme, maternidade de referência, rota de transporte, data da próxima avaliação e responsabilidade da APS. Indicador de processo: proporção de gestantes de alto risco com teleconsulta no prazo definido.')
  addRevFoot(s, corte)
}

/* ── SLIDE 8 · ATENÇÃO BÁSICA ──────────────────────────────────────────── */
function addRevAtencaoBasica(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '7', REV.green, 'Atenção básica', 'Pré-natal oportuno e APS preparada',
    'Reduzir a mortalidade materna requer risco identificado, acompanhamento longitudinal e equipes capacitadas.')

  const gap = 0.4, cardW = (CW - gap) / 2, cardH = 1.28
  const cards: [string, string, string][] = [
    [REV.teal, 'Mínimo de 7 consultas pré-natais', 'Acompanhamento mais próximo, com registro do risco, sinais de alarme, exames e plano de parto/referência.'],
    [REV.pink, 'Educação continuada das equipes', 'Capacitação permanente das equipes de atenção básica para manejo inicial, sinais de gravidade, protocolos e fluxos digitais.'],
    [REV.orange, 'Busca ativa de faltosas', 'Alertas para ausência em consulta, exames pendentes, puerpério de risco e gestantes sem consulta em tempo adequado.'],
    [REV.purple, 'Integração APS · regional · referência', 'Linha de cuidado com responsabilidades claras, contrarreferência após alta e seguimento puerperal em D7 e D42.'],
  ]
  cards.forEach(([c, t, b], i) => {
    const cx = MX + (i % 2) * (cardW + gap)
    const cy = 1.5 + Math.floor(i / 2) * (cardH + 0.18)
    revCard(s, cx, cy, cardW, cardH, c, t, b)
  })

  revAlert(s, MX, 4.5, CW, 2.15, REV.green, GREEN_BG, 'Aplicação prática na rede',
    'Toda gestante com risco identificado recebe plano de cuidado e data da próxima avaliação. A UBS acompanha faltas, exames pendentes, pressão arterial, sinais de alarme e puerpério. As equipes regionais utilizam protocolos padronizados para hipertensão, hemorragia, sepse e causas clínicas. A gestante de alto risco é inserida em teleconsulta enquanto aguarda o serviço de referência.')
  addRevFoot(s, corte)
}

/* ── SLIDE 9 · PROTOCOLOS POR CAUSA ────────────────────────────────────── */
function addRevProtocolos(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '8', REV.pink, 'Protocolos', 'Protocolos por causa de óbito',
    'A resposta precisa ser clínica, operacional e mensurável.')

  const grupos: { c: string; t: string; a: string[]; ind: string[] }[] = [
    { c: REV.pink, t: 'Hipertensão / eclâmpsia', a: ['Kit eclâmpsia em todos os regionais', 'Sulfato de magnésio e anti-hipertensivos', 'Teleobstetrícia obrigatória para PA grave', 'Consulta puerperal precoce para hipertensas'], ind: ['% unidades com MgSO4', 'Tempo PA grave → tratamento', '% gatilhos com teleobstetrícia'] },
    { c: REV.orange, t: 'Hemorragia / parto', a: ['Estratificação de risco hemorrágico', 'Kit hemorragia e uterotônicos', 'Ácido tranexâmico quando indicado', 'Rota de sangue e transferência segura'], ind: ['Tempo diagnóstico → uterotônico/TXA', 'Disponibilidade de sangue', 'Adesão ao checklist'] },
    { c: REV.teal, t: 'Infecção / sepse / ITU', a: ['Protocolo de sepse materna', 'Antibioticoterapia em até 1 hora após suspeita', 'Rastreamento e tratamento oportuno de ITU', 'Protocolo para pielonefrite e infecção puerperal'], ind: ['Tempo suspeita → antibiótico', '% protocolo completo', '% ITU tratada'] },
  ]
  const cardH = 1.5, cardGap = 0.1
  let y = 1.34
  grupos.forEach(g => {
    s.addShape('roundRect', { x: MX, y, w: CW, h: cardH, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.07 })
    s.addShape('rect', { x: MX, y: y + 0.08, w: 0.06, h: cardH - 0.16, fill: { color: g.c } })
    s.addText(g.t, { x: MX + 0.26, y: y + 0.1, w: CW * 0.6, h: 0.28, fontSize: 12, bold: true, color: INK, fontFace: FONT_TITLE })
    const colX = MX + 0.26, colW = CW * 0.58
    s.addText('AÇÕES ASSISTENCIAIS', { x: colX, y: y + 0.42, w: colW, h: 0.18, fontSize: 7.5, bold: true, color: MUTED, fontFace: FONT_BODY, charSpacing: 0.6 })
    s.addText(g.a.map((t, i, a) => ({ text: t + (i < a.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2022', indent: 9 }, color: INK } })),
      { x: colX, y: y + 0.6, w: colW, h: cardH - 0.68, fontSize: 7.8, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 0.96 })
    /* coluna direita — indicadores em bloco cinza */
    const rx = MX + CW * 0.62, rw = CW * 0.36
    s.addShape('roundRect', { x: rx, y: y + 0.1, w: rw, h: cardH - 0.2, fill: { color: 'F7F8FB' }, rectRadius: 0.06 })
    s.addText('INDICADORES', { x: rx + 0.16, y: y + 0.2, w: rw - 0.3, h: 0.18, fontSize: 7.5, bold: true, color: NAVY, fontFace: FONT_BODY, charSpacing: 0.6 })
    s.addText(g.ind.map((t, i, a) => ({ text: t + (i < a.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2022', indent: 9 }, color: INK } })),
      { x: rx + 0.16, y: y + 0.4, w: rw - 0.3, h: cardH - 0.5, fontSize: 7.8, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 0.96 })
    y += cardH + cardGap
  })

  revAlert(s, MX, y + 0.02, CW, 0.72, REV.navy, BLUE_BG, 'Causas clínicas e não especificadas',
    'Cardiopatias, diabetes, causas O95/não especificadas e eventos sentinela exigem investigação estruturada, revisão do percurso assistencial e classificação de evitabilidade e dos três atrasos.')
  addRevFoot(s, corte)
}

/* ── SLIDE 10 · LINHA DE CUIDADO ───────────────────────────────────────── */
function addRevLinhaCuidado(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '9', REV.teal, 'Linha de cuidado', 'Linha de cuidado materno-infantil',
    'Da identificação precoce ao cuidado especializado: um fluxo único, regionalizado e monitorado.')

  const etapas: [string, string, string][] = [
    [REV.teal, 'Identificação na APS', 'Cadastro, pré-natal, estratificação de risco, exames e sinais de alarme.'],
    [REV.pink, 'Acompanhamento próximo', 'Mínimo de 7 consultas pré-natais, busca ativa de faltosas e plano de cuidado.'],
    [REV.orange, 'Alto risco no Piauí Saúde Digital', 'Alto risco em até 72 horas; risco habitual em condições especiais em até 7 dias.'],
    [REV.purple, 'Urgência no hospital regional', 'Gatilho clínico, estabilização e teleobstetrícia 24h com obstetra de plantão.'],
    [REV.green, 'Referência e contrarreferência', 'Transferência segura quando indicada, alta com plano e retorno à APS/puerpério.'],
  ]
  const cardH = 0.7, cardGap = 0.14
  let y = 1.5
  etapas.forEach(([c, t, d], i) => {
    s.addShape('roundRect', { x: MX, y, w: CW, h: cardH, fill: { color: SURFACE }, line: { color: LINE, width: 0.5 }, rectRadius: 0.08 })
    s.addShape('rect', { x: MX, y, w: 0.07, h: cardH, fill: { color: c } })
    const bd = 0.46
    s.addShape('ellipse', { x: MX + 0.24, y: y + (cardH - bd) / 2, w: bd, h: bd, fill: { color: c } })
    s.addText(String(i + 1), { x: MX + 0.24, y: y + (cardH - bd) / 2, w: bd, h: bd, fontSize: 18, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
    s.addText(t, { x: MX + 0.92, y: y + 0.1, w: CW - 1.2, h: 0.26, fontSize: 12, bold: true, color: INK, fontFace: FONT_TITLE, valign: 'middle' })
    s.addText(d, { x: MX + 0.92, y: y + 0.38, w: CW - 1.2, h: 0.28, fontSize: 8.8, color: MUTED, fontFace: FONT_BODY, valign: 'top' })
    y += cardH + cardGap
  })

  revAlert(s, MX, y, CW, 6.68 - y, REV.navy, BLUE_BG, 'Princípio operacional',
    'Cada etapa deve gerar registro, indicador e responsabilidade definida. O cuidado não termina na transferência: retorna à APS com plano de acompanhamento e vigilância puerperal.')
  addRevFoot(s, corte)
}

/* ── SLIDE 11 · CARTA DE RECOMENDAÇÃO ──────────────────────────────────── */
function addRevCarta(pres: pptxgen, mesAno: string, corte: string) {
  const s = revPage(pres, mesAno, '10', REV.gold, 'Síntese', 'Síntese das medidas assistenciais',
    'Conjunto de ações apresentadas à Secretaria de Saúde para resposta imediata à mortalidade materna em 2026.')

  /* carta navy — mesma linguagem do addCarta, com bullets da carta editorial */
  const cx = MX, cy = 1.45, cw = CW, ch = 4.2
  s.addShape('roundRect', { x: cx, y: cy, w: cw, h: ch, fill: { color: NAVY_DEEP }, rectRadius: 0.1 })
  const segH = ch / 3
  ;[REV.green, YELLOW, REV.orange].forEach((c, i) => s.addShape('rect', { x: cx, y: cy + i * segH, w: 0.08, h: segH + 0.02, fill: { color: c } }))
  s.addText('Carta de recomendação — Pacto pelas Crianças do Piauí', { x: cx + 0.34, y: cy + 0.22, w: cw - 0.68, h: 0.34, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE })
  s.addText('Ações apresentadas à Secretaria de Saúde para resposta imediata à mortalidade materna em 2026 · Coordenação: Isabel Fonteles', { x: cx + 0.34, y: cy + 0.58, w: cw - 0.68, h: 0.26, fontSize: 9.5, color: WHITE_55, fontFace: FONT_BODY })

  const bullets = [
    'Garantir teleconsulta pelo Piauí Saúde Digital para toda gestante de alto risco em até 72 horas e para gestante de risco habitual em condições especiais em até 7 dias.',
    'Organizar a rede de urgência: gestantes em urgência/emergência procuram hospitais regionais de referência.',
    'Permitir que o clínico acione, pela plataforma, obstetra de plantão 24h para orientar tratamento, estabilização e transferência.',
    'Reforçar educação continuada para equipes da atenção básica e hospitais regionais.',
    'Assegurar mínimo de 7 consultas pré-natais e busca ativa de faltosas, puérperas e gestantes de risco.',
    'Estabelecer e monitorar protocolos para hipertensão/eclâmpsia, hemorragia, sepse/infecção, causas clínicas e puerpério.',
  ]
  s.addText(
    bullets.map((b, i, a) => ({ text: b + (i < a.length - 1 ? '\n' : ''), options: { bullet: { characterCode: '2192', indent: 16 }, color: WHITE_90 } })),
    { x: cx + 0.34, y: cy + 0.98, w: cw - 0.68, h: ch - 1.14, fontSize: 10, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.12, paraSpaceAfter: 3 },
  )

  /* assinatura */
  const sigY = 5.9
  s.addShape('ellipse', { x: MX, y: sigY, w: 0.6, h: 0.6, fill: { color: REV.pink } })
  s.addText('IF', { x: MX, y: sigY, w: 0.6, h: 0.6, fontSize: 15, bold: true, color: SURFACE, fontFace: FONT_TITLE, align: 'center', valign: 'middle' })
  s.addText('Isabel Fonteles', { x: MX + 0.78, y: sigY + 0.02, w: 6, h: 0.3, fontSize: 13, bold: true, color: INK, fontFace: FONT_TITLE })
  s.addText('Coordenadora do Pacto pelas Crianças', { x: MX + 0.78, y: sigY + 0.32, w: 6, h: 0.26, fontSize: 9.5, color: MUTED, fontFace: FONT_BODY })
  s.addText('Base de apoio: SESAPI/SIM/SINASC · razão de mortalidade materna do Piauí e regiões 2022–2026 · Ministério da Saúde e OMS.',
    { x: MX + 6.9, y: sigY + 0.04, w: CW - 6.9, h: 0.6, fontSize: 8, italic: true, color: MUTED, fontFace: FONT_BODY, valign: 'top', lineSpacingMultiple: 1.15 })
  addRevFoot(s, corte)
}

/* ── MAIN BUILDER · REVISTA ALERTA 2026 ────────────────────────────────── */
export function buildRevistaMaternaPresentation(opts?: { mesAno?: string; corte?: string; dataGeracao?: string }): pptxgen {
  const mesAno = opts?.mesAno ?? 'Junho/2026'
  const corte = opts?.corte ?? '09/06/2026'
  const dataGeracao = opts?.dataGeracao ?? new Date().toLocaleDateString('pt-BR')

  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE'
  pres.author = 'Pacto pelas Crianças · Piauí'
  pres.title = 'Mortalidade Materna no Piauí — Alerta 2026'
  pres.subject = 'Relatório técnico-editorial de mortalidade materna'
  pres.company = 'Governo do Estado do Piauí'

  addRevCapa(pres, mesAno, corte, dataGeracao)
  addRevSintese(pres, mesAno, corte)
  addRevTendencia(pres, mesAno, corte)
  addRevTerritorios(pres, mesAno, corte)
  addRevCausas(pres, mesAno, corte)
  addRevFluxo(pres, mesAno, corte)
  addRevAltoRisco(pres, mesAno, corte)
  addRevAtencaoBasica(pres, mesAno, corte)
  addRevProtocolos(pres, mesAno, corte)
  addRevLinhaCuidado(pres, mesAno, corte)
  addRevCarta(pres, mesAno, corte)

  return pres
}
