/**
 * Relatório de Educação — Pactos pela Primeira Infância · Governo do Piauí.
 * Mesmo sistema de design do relatório integrado (src/lib/reportTemplate.ts):
 * Bricolage Grotesque (display) + Plus Jakarta Sans (UI) + Fraunces (formal),
 * paleta navy/verde, capa institucional e cromo de página idênticos.
 *
 * Diferenças de escopo (por contrato):
 *  - Somente GRÁFICOS. Nenhum card/KPI: todo número aparece dentro de um gráfico.
 *  - Cada uma das 5 seções encerra com um bloco de APONTAMENTOS editável.
 */

/* Contrato de dados: fonte da verdade é src/lib/reportEducacaoData.ts (Query-Arch). */
import type {
  EducacaoReportData,
  EducacaoApontamentos,
  EducacaoCarta,
  MatriculaBreakdownRow,
} from '@/lib/reportEducacaoData'

/* ── helpers ─────────────────────────────────────────────────────────────── */
const fmt = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const pct = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',') + '%'
const w = (n: number | null | undefined) => Math.max(0, Math.min(100, n ?? 0))
const esc = (s: string) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fmtLabel = (v: string) => {
  const s = (v ?? '').replace(/_/g, ' ').toLowerCase().trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'
}

const C = {
  green: '#10956d', green2: '#0b7757', purple: '#9d4cb3', yellow: '#f0a92e',
  orange: '#e8650a', teal: '#1f7a8c', gold: '#caa24a', pink: '#ed4da3', navy: '#18406e',
}

const LUCIDE: Record<string, string> = {
  'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  'bar-chart': '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  'calendar': '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  'clipboard-list': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
}
const iic = (name: string, size = 14, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;margin-right:6px;flex-shrink:0">${LUCIDE[name] ?? ''}</svg>`

const CAPA_ICON_SVG = `<img class="capa-logo-svg" src="/Logo-Pacto-pelas-Criancas_branco.png" alt="Pacto pelas Crianças" />`

/* Assinatura da capa — "Constelação da Infância": 6 pontos nas 6 cores da marca,
   dispostos em arco sutil no canto superior-direito, atrás do selo. (Coerente com o PPTX.) */
const CAPA_CONSTELACAO_SVG = `<svg class="capa-constelacao" viewBox="0 0 300 220" fill="none" aria-hidden="true">
  <circle cx="34"  cy="150" r="2"   fill="#18406e" opacity=".55"/>
  <circle cx="86"  cy="118" r="1.8" fill="#10956d" opacity=".62"/>
  <circle cx="140" cy="92"  r="2"   fill="#f0a92e" opacity=".8"/>
  <circle cx="194" cy="74"  r="1.8" fill="#9d4cb3" opacity=".62"/>
  <circle cx="244" cy="62"  r="1.6" fill="#ed4da3" opacity=".58"/>
  <circle cx="286" cy="56"  r="1.6" fill="#e8650a" opacity=".55"/>
</svg>`

/* Arco incompleto (~25% do círculo) que abraça o bloco do h1 pela direita — círculo de proteção. */
const CAPA_ARCO_SVG = `<svg class="capa-arco" viewBox="0 0 200 200" fill="none" aria-hidden="true"
  preserveAspectRatio="xMaxYMid meet">
  <circle cx="100" cy="100" r="92" stroke="#f0a92e" stroke-width="1.5" stroke-linecap="round"
    opacity=".38" stroke-dasharray="145 434" stroke-dashoffset="72"/>
</svg>`

/* ── estilo ──────────────────────────────────────────────────────────────── */
const STYLE = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --navy:#18406e; --navy2:#142d4d; --navy-deep:#0c2342; --navy-soft:#1d4a7e;
    --green:#10956d; --green2:#0b7757; --green-bg:#e6f4ee;
    --yellow:#f0a92e; --yellow-bg:#fdf4df; --gold:#caa24a;
    --purple:#9d4cb3; --purple-bg:#f4ecf8; --pink:#ed4da3; --orange:#e8650a; --orange-bg:#fdeee2; --teal:#1f7a8c;
    --paper:#faf8f3; --ink:#14233c; --muted:#5d6b7e; --line:#e8e3d8; --line2:#efebe2;
    --radius-card:14px; --radius-sm:10px;
    --shadow-card:0 1px 2px rgba(20,35,60,.04), 0 8px 24px rgba(20,35,60,.06);
    --shadow-soft:0 1px 3px rgba(20,35,60,.05);
  }
  body {
    font-family:'Plus Jakarta Sans',sans-serif; background:#d7dbe2; color:var(--ink);
    font-size:13px; line-height:1.6; -webkit-print-color-adjust:exact; print-color-adjust:exact;
    -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility;
    font-feature-settings:'kern' 1, 'liga' 1;
  }
  .page {
    width:794px; margin:30px auto; background:var(--paper); border-radius:16px; overflow:hidden;
    box-shadow:0 1px 0 rgba(255,255,255,.6) inset, 0 10px 44px rgba(12,35,66,.16);
    position:relative;
  }
  @media screen { .page { animation: rise .5s cubic-bezier(.2,.7,.2,1) both; } }
  @keyframes rise { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:none; } }

  .brand-strip {
    height:5px;
    background:linear-gradient(90deg,var(--navy) 0 18%,var(--green) 18% 38%,var(--yellow) 38% 54%,var(--purple) 54% 70%,var(--pink) 70% 85%,var(--orange) 85% 100%);
  }

  /* ─── CAPA ─── */
  /* Plano 1: fundo navy diagonal + soft-glow verde/teal no canto inferior-esquerdo */
  .capa {
    position:relative; overflow:hidden; min-height:1010px; padding:64px 64px 52px;
    display:flex; flex-direction:column; justify-content:space-between;
    background:
      radial-gradient(120% 80% at 82% 6%, rgba(31,122,140,.34) 0%, rgba(24,64,110,0) 46%),
      radial-gradient(78% 62% at 6% 100%, rgba(16,149,109,.08) 0%, rgba(31,122,140,.06) 38%, rgba(24,64,110,0) 72%),
      linear-gradient(160deg, var(--navy-soft) 0%, var(--navy) 38%, var(--navy-deep) 100%);
    color:#fff;
  }
  /* grain reduzido — a constelação assume o peso decorativo */
  .capa-grain { position:absolute; inset:0; opacity:.025; mix-blend-mode:overlay; pointer-events:none;
    background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  /* Plano 2: anéis concêntricos — hairlines discretas (textura de fundo, não elemento de destaque:
     o peso decorativo é da constelação + arco de proteção) */
  .capa-rings { position:absolute; top:-180px; right:-150px; width:560px; height:560px; pointer-events:none;
    border-radius:50%; border:1px solid rgba(255,255,255,.08); }
  .capa-rings::before, .capa-rings::after { content:''; position:absolute; border-radius:50%; }
  .capa-rings::before { inset:-62px; border:1px solid rgba(255,255,255,.06); }
  .capa-rings::after  { inset:-134px; border:1px solid rgba(255,255,255,.05); }
  /* grid de pontos apenas no terço superior-direito (máscara radial) */
  .capa-grid { position:absolute; inset:0; opacity:.55; pointer-events:none;
    background-image:radial-gradient(rgba(255,255,255,.06) 1px, transparent 1px); background-size:26px 26px;
    -webkit-mask-image:radial-gradient(58% 42% at 86% 12%, #000 0%, rgba(0,0,0,.55) 46%, transparent 78%);
            mask-image:radial-gradient(58% 42% at 86% 12%, #000 0%, rgba(0,0,0,.55) 46%, transparent 78%); }
  /* Assinatura: constelação da infância (6 pontos da marca) atrás do selo */
  .capa-constelacao { position:absolute; top:0; right:0; width:300px; height:220px; pointer-events:none; z-index:1; }
  .capa-arco { position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; z-index:1; overflow:visible; }
  .capa-top { position:relative; z-index:2; display:flex; justify-content:space-between; align-items:flex-start; }
  .capa-id { display:flex; align-items:center; gap:18px; }
  .capa-logo-svg { width:50px; height:auto; object-fit:contain; opacity:.95; }
  .capa-id .div { width:1px; height:42px; background:rgba(255,255,255,.22); }
  .capa-id strong { display:block; font-family:'Bricolage Grotesque',sans-serif; font-size:13px; font-weight:700; letter-spacing:.4px; }
  .capa-id span { color:rgba(255,255,255,.55); font-size:11px; }
  .capa-seal { position:relative; z-index:2; text-align:right; border:1px solid rgba(255,255,255,.2); border-radius:8px; padding:9px 15px;
    background:rgba(255,255,255,.05); }
  .capa-seal b { display:block; font-size:10.5px; letter-spacing:1px; color:rgba(255,255,255,.85); text-transform:uppercase; font-weight:700; }
  .capa-seal span { font-size:10px; color:rgba(255,255,255,.5); }
  /* Bloco título+meta ocupa o miolo vertical da capa (evita metade inferior vazia) */
  .capa-mid { position:relative; z-index:2; flex:1; display:flex; flex-direction:column; justify-content:center; padding:36px 0 28px; }
  /* eyebrow: linha em gradiente amarelo → verde (cor com função) */
  .capa-eyebrow { display:inline-flex; align-items:center; gap:12px; margin-bottom:22px; }
  .capa-eyebrow .ln { width:44px; height:2px; border-radius:2px;
    background:linear-gradient(90deg, var(--yellow) 0%, var(--green) 100%);
    box-shadow:0 0 14px rgba(240,169,46,.45); }
  .capa-eyebrow span { color:var(--yellow); font-size:11.5px; font-weight:700; letter-spacing:3.4px; text-transform:uppercase; }
  /* Tipografia em 4 degraus: eyebrow → pre → name → lead */
  .capa-h1wrap { position:relative; display:inline-block; padding-right:34px; }
  .capa h1 { position:relative; z-index:2; font-family:'Bricolage Grotesque',sans-serif; font-weight:800; line-height:1.02; letter-spacing:-1px; }
  .capa h1 .pre { display:block; font-size:23px; font-weight:600; color:rgba(255,255,255,.74); letter-spacing:.6px; margin-bottom:6px; }
  .capa h1 .name { display:block; font-size:62px; color:var(--yellow); letter-spacing:-.03em; line-height:.94;
    text-shadow:0 2px 20px rgba(240,169,46,.22); }
  .capa-lead { font-family:'Fraunces',serif; font-size:15.5px; font-style:italic; color:rgba(255,255,255,.78);
    max-width:55ch; margin:22px 0 32px; line-height:1.6; }
  /* Meta: cartão de autoridade — hairline amarela, accent bars com função, glass profundo */
  .capa-meta { position:relative; display:flex; border:1px solid rgba(255,255,255,.16); border-radius:14px; overflow:hidden; max-width:600px;
    background:rgba(255,255,255,.05); backdrop-filter:blur(2px); box-shadow:0 12px 40px rgba(0,0,0,.18); }
  .capa-meta::before { content:''; position:absolute; top:0; left:0; width:20%; height:1.5px; background:var(--yellow);
    box-shadow:0 0 12px rgba(240,169,46,.5); z-index:3; }
  .capa-meta-item { flex:1; padding:17px 22px; position:relative; }
  .capa-meta-item + .capa-meta-item::after { content:''; position:absolute; top:20%; left:0; width:1px; height:60%;
    background:rgba(255,255,255,.12); }
  .capa-meta-item::before { content:''; position:absolute; top:17px; left:0; width:2px; height:12px; border-radius:2px; opacity:.85; }
  .capa-meta-item:nth-child(1)::before { background:var(--green); }
  .capa-meta-item:nth-child(2)::before { background:var(--teal); }
  .capa-meta-item:nth-child(3)::before { background:var(--yellow); }
  .capa-meta-item label { display:block; color:rgba(255,255,255,.45); font-size:9.5px; letter-spacing:2px; text-transform:uppercase; font-weight:700; margin-bottom:6px; }
  .capa-meta-item span { font-family:'Bricolage Grotesque',sans-serif; font-size:15px; font-weight:700; color:#fff; letter-spacing:.1px; }
  .capa-bottom { position:relative; z-index:2; display:flex; justify-content:space-between; align-items:flex-end; }
  .capa-wordmark { font-family:'Bricolage Grotesque',sans-serif; font-size:15px; font-weight:700; color:rgba(255,255,255,.5); letter-spacing:.3px; }
  .capa-bottom .r { text-align:right; }
  .capa-chip { display:inline-block; background:linear-gradient(135deg,var(--green),var(--green2)); border-radius:8px; padding:9px 17px; font-size:12px; font-weight:700; margin-bottom:8px; letter-spacing:.2px;
    box-shadow:0 6px 18px rgba(11,119,87,.4); }
  .capa-url { display:block; color:rgba(255,255,255,.4); font-size:10.5px; }
  /* faixa 6 cores da capa: mais encorpada, com fade interno no topo */
  .capa + .brand-strip { position:relative; height:11px; }
  .capa + .brand-strip::after { content:''; position:absolute; inset:0;
    background:linear-gradient(180deg, rgba(12,35,66,.42) 0%, rgba(12,35,66,0) 62%); }

  /* ─── PAGE CHROME ─── */
  .page-topbar { background:var(--navy-deep); padding:11px 56px; display:flex; justify-content:space-between; align-items:center; }
  .page-topbar .l { display:flex; align-items:center; gap:9px; color:rgba(255,255,255,.62); font-size:10px; font-weight:600; letter-spacing:1.2px; text-transform:uppercase; }
  .page-topbar .l::before { content:''; width:14px; height:14px; border-radius:4px;
    background:linear-gradient(135deg,var(--green),var(--yellow)); }
  .page-topbar .r { color:rgba(255,255,255,.42); font-size:10px; font-weight:600; letter-spacing:1px; text-transform:uppercase; }
  .page-footer { background:var(--navy-deep); padding:15px 56px; display:flex; justify-content:space-between; align-items:center; }
  .page-footer span { color:rgba(255,255,255,.45); font-size:10.5px; letter-spacing:.3px; }
  .page-footer .right { color:rgba(255,255,255,.32); font-size:10.5px; }

  /* ─── SECTION HEADER ─── */
  .sec { position:relative; background:linear-gradient(100deg, var(--navy) 0%, var(--navy2) 100%);
    padding:24px 56px 22px; display:flex; align-items:center; gap:20px; border-top:3px solid var(--ac); overflow:hidden; }
  .sec::after { content:''; position:absolute; right:-40px; top:-40px; width:150px; height:150px; border-radius:50%;
    background:var(--ac); opacity:.10; }
  .sec-num { position:relative; z-index:1; flex-shrink:0; width:46px; height:46px; border-radius:50%;
    display:flex; align-items:center; justify-content:center; border:1.5px solid var(--ac);
    font-family:'Bricolage Grotesque',sans-serif; font-size:18px; font-weight:800; color:var(--ac);
    background:rgba(255,255,255,.04); box-shadow:0 0 0 5px rgba(255,255,255,.03), inset 0 0 14px rgba(255,255,255,.05); }
  .sec-tx { position:relative; z-index:1; }
  .sec-kicker { display:block; color:var(--ac); font-size:10px; font-weight:800; letter-spacing:2.6px; text-transform:uppercase; margin-bottom:4px; }
  .sec h2 { font-family:'Bricolage Grotesque',sans-serif; color:#fff; font-size:19px; font-weight:700; line-height:1.2; letter-spacing:-.2px; }
  .sec p { color:rgba(255,255,255,.64); font-size:11.5px; margin-top:3px; }
  .section-body { padding:32px 56px; }
  /* Seção 1 (um único gráfico): preenche o miolo do A4 sem inventar dados */
  .section-body.sec-hero {
    flex:1 1 auto; display:flex; flex-direction:column; justify-content:center;
    padding-top:28px; padding-bottom:24px; min-height:0;
  }
  .section-body.sec-hero .chart-card { padding:32px 28px 22px; margin-bottom:0; flex:0 0 auto; }
  .section-body.sec-hero .chart-card > .chart-title { font-size:12.5px; letter-spacing:1.4px; margin-bottom:20px; }
  .section-body.sec-hero .apont { margin-top:28px; flex:0 0 auto; }

  .subsection-title { font-family:'Bricolage Grotesque',sans-serif; font-size:13.5px; font-weight:700; color:var(--navy);
    margin-bottom:15px; display:flex; align-items:center; gap:11px; letter-spacing:-.1px; }
  .subsection-title::before { content:''; width:16px; height:3px; border-radius:2px; background:linear-gradient(90deg,var(--green),var(--green2)); }
  .subsection-title::after { content:''; flex:1; height:1px; background:linear-gradient(90deg,var(--line),transparent); }

  /* ─── BAR CHART (horizontal) ─── */
  .bar-chart { margin-bottom:24px; }
  .bar-row { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
  .bar-label { width:150px; font-size:11.5px; font-weight:600; color:var(--muted); text-align:right; flex-shrink:0; }
  .bar-track { flex:1; height:14px; background:#ece8df; border-radius:100px; overflow:hidden; box-shadow:inset 0 1px 2px rgba(20,35,60,.06); }
  .bar-fill { height:100%; border-radius:100px; background:var(--green); box-shadow:inset 0 -1px 0 rgba(0,0,0,.08), inset 0 1px 0 rgba(255,255,255,.18); }
  .bar-pct { flex-shrink:0; font-family:'Bricolage Grotesque',sans-serif; font-size:11px; font-weight:700; color:var(--muted); width:48px; text-align:right; }
  .bar-value { width:56px; font-family:'Bricolage Grotesque',sans-serif; font-size:13px; font-weight:700; color:var(--ink); flex-shrink:0; text-align:right; }

  /* ─── MOLDURA DE GRÁFICO ─── */
  .chart-card { background:#fff; border-radius:13px; border:1px solid var(--line); padding:18px 20px 10px;
    margin-bottom:20px; box-shadow:0 2px 10px rgba(20,35,60,.04); }
  .chart-card > .chart-title { font-family:'Bricolage Grotesque',sans-serif; font-size:11px; font-weight:800;
    text-transform:uppercase; letter-spacing:1.2px; color:var(--navy); margin-bottom:12px; }
  .chart-legend { display:flex; justify-content:center; flex-wrap:wrap; gap:18px; margin:2px 0 12px; }
  .chart-legend span { display:flex; align-items:center; gap:7px; font-size:11px; font-weight:600; color:var(--muted); }
  .chart-legend .dot { width:11px; height:11px; border-radius:50%; flex-shrink:0; }

  /* ─── BARRA DIVIDIDA (sim/não) ─── */
  .split-item { margin-bottom:14px; }
  .split-item .q { font-size:12px; color:var(--ink); font-weight:600; margin-bottom:7px; line-height:1.4; }
  .split-bar { display:flex; height:32px; border-radius:9px; overflow:hidden; box-shadow:inset 0 -2px 0 rgba(0,0,0,.08); }
  .split-bar > div { display:flex; align-items:center; justify-content:center; color:#fff; font-size:11px; font-weight:700; white-space:nowrap; }

  .note { font-size:11px; color:var(--muted); background:#f4f1ea; border-radius:8px; padding:10px 14px; margin-top:10px; font-style:italic; border-left:3px solid var(--line); }
  .empty { text-align:center; color:var(--muted); font-size:11.5px; background:#fff; border:1px dashed var(--line);
    border-radius:var(--radius-sm); padding:22px; margin-bottom:20px; }

  /* ─── APONTAMENTOS (bloco analítico editável) ─── */
  .apont { margin-top:20px; background:linear-gradient(100deg, #f3f7fb 0%, #eef4ef 100%);
    border:1px solid #dbe6dd; border-left:4px solid var(--gold); border-radius:var(--radius-sm);
    padding:15px 18px; box-shadow:var(--shadow-soft); }
  .apont h4 { font-family:'Bricolage Grotesque',sans-serif; font-size:10px; font-weight:800; text-transform:uppercase;
    letter-spacing:1.6px; color:var(--navy); margin-bottom:7px; display:flex; align-items:center; gap:7px; }
  .apont h4::after { content:''; flex:1; height:1px; background:linear-gradient(90deg,#cfdcd4,transparent); }
  .apont p { font-size:11.5px; line-height:1.6; color:#2a3a52; text-align:justify; }
  .apont p b { color:var(--green2); font-weight:700; }

  /* ─── EDIÇÃO INLINE DOS APONTAMENTOS ─── */
  body.ppi-editing [data-editable] { cursor:text; border-radius:5px; transition:background .15s, box-shadow .15s; }
  body.ppi-editing [data-editable]:not(:focus) { background:rgba(45,190,122,.07); box-shadow:0 0 0 1.5px rgba(45,190,122,.35); }
  body.ppi-editing [data-editable]:hover:not(:focus) { background:rgba(45,190,122,.13); }
  body.ppi-editing [data-editable]:focus { outline:none; background:#fff; box-shadow:0 0 0 2px #2DBE7A; }
  @media print { [data-editable] { background:transparent !important; box-shadow:none !important; outline:none !important; } }

  /* ─── CARTA DE RECOMENDAÇÃO (página final) ─── */
  .carta { background:linear-gradient(150deg,#18406e 0%,#0f2c50 100%); border-radius:16px; padding:30px 36px; margin-bottom:16px; position:relative; overflow:hidden; box-shadow:0 14px 34px rgba(12,35,66,.2); }
  .carta-accent { position:absolute; top:0; left:0; width:5px; height:100%; background:linear-gradient(180deg,#10956d,#f0a92e,#ed4da3); }
  .carta::before { content:'\\201C'; position:absolute; top:8px; right:32px; font-family:'Fraunces',serif; font-size:150px; color:rgba(255,255,255,.06); line-height:1; }
  .carta h3 { font-family:'Fraunces',serif; color:#fff; font-size:23px; font-weight:600; margin-bottom:5px; letter-spacing:.2px; }
  .carta .sub-carta { color:rgba(255,255,255,.55); font-size:12px; margin-bottom:22px; }
  .carta-lista { list-style:none; margin:0; padding:0; }
  .carta-lista li { font-family:'Fraunces',serif; color:rgba(255,255,255,.92); font-size:13px; line-height:1.5; padding:9px 0; display:flex; gap:11px; border-bottom:1px solid rgba(255,255,255,.10); }
  .carta-lista li::before { content:'→'; color:#f0a92e; font-family:'Plus Jakarta Sans',sans-serif; font-weight:700; flex-shrink:0; margin-top:1px; }
  .carta-lista li:last-child { border-bottom:none; }
  .carta-assinatura { margin-top:22px; padding-top:18px; border-top:1px solid rgba(255,255,255,.14); display:flex; align-items:center; gap:15px; }
  .carta-assinatura .avatar { width:46px; height:46px; background:#10956d; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:15px; flex-shrink:0; }
  .carta-assinatura strong { display:block; color:#fff; font-size:14px; } .carta-assinatura span { color:rgba(255,255,255,.55); font-size:11.5px; }
  .insight-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:16px; }
  .insight-card { background:linear-gradient(120deg,#f3f7fb 0%,#eef4ef 100%); border:1px solid #dfeae3; border-left:4px solid #10956d; border-radius:12px; padding:15px 17px; }
  .insight-card .ic-num { font-family:'Bricolage Grotesque',sans-serif; font-size:11px; font-weight:800; color:#10956d; letter-spacing:.5px; }
  .insight-card h5 { font-family:'Bricolage Grotesque',sans-serif; font-size:13.5px; font-weight:800; color:#18406e; margin:3px 0 6px; line-height:1.2; }
  .insight-card p { font-size:11.5px; line-height:1.55; color:#2a3a52; }
  body.ppi-editing .carta [data-editable]:not(:focus) { background:rgba(255,255,255,.10); box-shadow:0 0 0 1.5px rgba(255,255,255,.35); }
  body.ppi-editing .carta [data-editable]:focus { background:rgba(255,255,255,.16); box-shadow:0 0 0 2px #f0a92e; }
  @media print { .insight-card, .carta { break-inside:avoid; page-break-inside:avoid; } }

  @page { size:210mm 297mm; margin:0; }
  @media print {
    html, body { width:210mm; background:#fff; }
    .page {
      margin:0; border-radius:0; box-shadow:none;
      width:210mm; height:297mm; overflow:hidden;
      page-break-after:always; break-after:page;
      display:flex; flex-direction:column; animation:none;
    }
    .page:last-child { page-break-after:auto; break-after:auto; }
    .capa { flex:1 0 auto; min-height:0; }
    .section-body { flex:0 0 auto; }
    .section-body.sec-hero { flex:1 1 auto; padding:20px 56px 16px; }
    .page-footer { margin-top:auto; }
    .brand-strip + .page-footer { margin-top:0; }

    /* Compactação: seções densas cabem em uma única folha A4. */
    .sec { padding:18px 56px 15px; }
    .section-body { padding:22px 56px 18px; }
    .section-body.sec-hero { padding:20px 56px 16px; }
    .subsection-title { margin-bottom:10px; }
    .bar-chart { margin-bottom:15px; }
    .bar-row { margin-bottom:8px; }
    .chart-card { margin-bottom:14px; padding:14px 18px 8px; }
    .split-item { margin-bottom:10px; }
    .apont { margin-top:14px; padding:12px 17px; }
    .apont p { line-height:1.5; }
    .chart-card, .bar-row, .split-item, .apont, .note { break-inside:avoid; page-break-inside:avoid; }
  }
`

/* ── gráficos ─────────────────────────────────────────────────────────────
 * Todos os gráficos são SVG/CSS inline: renderizam idênticos em tela e no PDF
 * (o Puppeteer não executa libs de chart no momento da captura). */

/** Barras horizontais simples (label · trilho · % · valor). */
function hBars(rows: { label: string; value: number; pct: number; color?: string }[]): string {
  if (!rows.length) return ''
  const max = Math.max(...rows.map(r => r.pct), 1)
  return `<div class="bar-chart">${rows.map(r =>
    `<div class="bar-row">
      <div class="bar-label">${esc(r.label)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${w(r.pct / max * 100)}%${r.color ? `;background:${r.color}` : ''}"></div></div>
      <div class="bar-pct">${pct(r.pct)}</div>
      <div class="bar-value">${fmt(r.value)}</div>
    </div>`).join('')}</div>`
}

/** Barras verticais (uma série). Valor absoluto + % acima da coluna.
 *  `height` opcional amplia o gráfico (ex.: página com um único chart). */
function vBars(
  rows: { label: string; n: number; pct: number; color?: string }[],
  title: string,
  opts?: { height?: number; barMax?: number },
): string {
  if (!rows.length) return ''
  const W = 666, H = opts?.height ?? 200, PT = 48, PB = 48, PL = 10, PR = 10
  const iW = W - PL - PR, iH = H - PT - PB
  const colW = iW / rows.length
  const barW = Math.min(colW * 0.55, opts?.barMax ?? 74)
  const maxPct = Math.max(...rows.map(r => r.pct), 1)
  const valFs = H >= 300 ? 12 : 10
  const pctFs = H >= 300 ? 13 : 11
  const labFs = H >= 300 ? 12 : 10

  const bars = rows.map((r, i) => {
    const x = PL + colW * i + colW / 2
    const bH = (r.pct / maxPct) * iH
    const by = PT + iH - bH
    const color = r.color ?? C.navy
    return `
      <rect x="${x - barW / 2}" y="${by}" width="${barW}" height="${bH}" rx="6" fill="${color}"/>
      <text x="${x}" y="${by - 8}" text-anchor="middle" font-size="${pctFs}" font-weight="800" fill="${color}">${pct(r.pct)}</text>
      <text x="${x}" y="${by - 24}" text-anchor="middle" font-size="${valFs}" fill="#5d6b7e">${fmt(r.n)}</text>
      <text x="${x}" y="${PT + iH + 20}" text-anchor="middle" font-size="${labFs}" fill="#5d6b7e">${esc(r.label)}</text>`
  }).join('')

  return `<div class="chart-card">
    <p class="chart-title">${esc(title)}</p>
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block;overflow:visible">
      <line x1="${PL}" x2="${W - PR}" y1="${PT + iH}" y2="${PT + iH}" stroke="#e8e3d8" stroke-width="1"/>
      ${bars}
    </svg>
  </div>`
}

/** Barras verticais agrupadas (duas séries lado a lado). */
function groupedVBars(
  rows: { label: string; a: number; b: number }[],
  serieA: { nome: string; color: string },
  serieB: { nome: string; color: string },
  title: string,
): string {
  if (!rows.length) return ''
  const W = 666, H = 210, PT = 32, PB = 40, PL = 34, PR = 10
  const iW = W - PL - PR, iH = H - PT - PB
  const grpW = iW / rows.length
  const barW = Math.min(grpW * 0.3, 34)
  const max = Math.max(...rows.flatMap(r => [r.a, r.b]), 1)

  const yLines = [0, 0.5, 1].map(f => {
    const v = max * f, y = PT + iH - f * iH
    return `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="#e8e3d8" stroke-width="1" stroke-dasharray="${f === 0 ? 'none' : '4,3'}"/>
      <text x="${PL - 6}" y="${y + 4}" text-anchor="end" font-size="9" fill="#8a9ab0">${Math.round(v)}</text>`
  }).join('')

  const groups = rows.map((r, i) => {
    const cx = PL + grpW * i + grpW / 2
    const bar = (v: number, dx: number, color: string) => {
      const bH = (v / max) * iH, by = PT + iH - bH
      return `<rect x="${cx + dx - barW / 2}" y="${by}" width="${barW}" height="${bH}" rx="4" fill="${color}"/>
        <text x="${cx + dx}" y="${by - 5}" text-anchor="middle" font-size="9" font-weight="700" fill="${color}">${fmt(v)}</text>`
    }
    return `${bar(r.a, -barW / 2 - 2, serieA.color)}${bar(r.b, barW / 2 + 2, serieB.color)}
      <text x="${cx}" y="${PT + iH + 15}" text-anchor="middle" font-size="10" font-weight="600" fill="#5d6b7e">${esc(r.label)}</text>`
  }).join('')

  return `<div class="chart-card">
    <p class="chart-title">${esc(title)}</p>
    <div class="chart-legend">
      <span><span class="dot" style="background:${serieA.color}"></span>${esc(serieA.nome)}</span>
      <span><span class="dot" style="background:${serieB.color}"></span>${esc(serieB.nome)}</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block;overflow:visible">
      ${yLines}${groups}
    </svg>
  </div>`
}

/** Linha temporal (percentual por trimestre), com área sob a curva. */
function lineChart(rows: { label: string; value: number; sub?: string }[], color: string, title: string, unidade: string): string {
  if (!rows.length) return ''
  const W = 666, H = 160, PL = 40, PR = 16, PT = 26, PB = 42
  const iW = W - PL - PR, iH = H - PT - PB
  const max = Math.max(...rows.map(r => r.value), 1)
  const xOf = (i: number) => PL + (rows.length === 1 ? iW / 2 : (i / (rows.length - 1)) * iW)
  const yOf = (v: number) => PT + iH - (v / max) * iH

  const pts = rows.map((r, i) => `${xOf(i)},${yOf(r.value)}`).join(' ')
  const area = `${xOf(0)},${PT + iH} ${pts} ${xOf(rows.length - 1)},${PT + iH}`

  const nodes = rows.map((r, i) => {
    const x = xOf(i), y = yOf(r.value)
    const anchor = i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'
    return `<circle cx="${x}" cy="${y}" r="5" fill="${color}" stroke="#fff" stroke-width="1.5"/>
      <text x="${x}" y="${y - 11}" text-anchor="${anchor}" font-size="10" font-weight="800" fill="${color}">${pct(r.value)}</text>
      <text x="${x}" y="${PT + iH + 15}" text-anchor="${anchor}" font-size="9.5" fill="#5d6b7e">${esc(r.label)}</text>
      ${r.sub ? `<text x="${x}" y="${PT + iH + 27}" text-anchor="${anchor}" font-size="8.5" fill="#8a9ab0">${esc(r.sub)}</text>` : ''}`
  }).join('')

  const yLines = [0, 0.5, 1].map(f => {
    const y = yOf(max * f)
    return `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="#e8e3d8" stroke-width="1" stroke-dasharray="${f === 0 || f === 1 ? 'none' : '4,3'}"/>
      <text x="${PL - 5}" y="${y + 4}" text-anchor="end" font-size="9" fill="#8a9ab0">${Math.round(max * f)}%</text>`
  }).join('')

  return `<div class="chart-card">
    <p class="chart-title">${esc(title)}</p>
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block;overflow:visible">
      ${yLines}
      <polygon points="${area}" fill="${color}" opacity="0.09"/>
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${nodes}
    </svg>
    <div style="text-align:center;font-size:10px;color:#8a9ab0;margin:2px 0 8px">${esc(unidade)}</div>
  </div>`
}

/** Rosca com percentual central — cobertura (parte/todo). */
function donut(pctVal: number, color: string, centroLabel: string, legenda: string): string {
  const R = 54, SW = 16, CIRC = 2 * Math.PI * R
  const dash = (w(pctVal) / 100) * CIRC
  return `<div style="display:flex;align-items:center;gap:26px">
    <svg viewBox="0 0 140 140" style="width:140px;height:140px;flex-shrink:0;display:block">
      <circle cx="70" cy="70" r="${R}" fill="none" stroke="#ece8df" stroke-width="${SW}"/>
      <circle cx="70" cy="70" r="${R}" fill="none" stroke="${color}" stroke-width="${SW}" stroke-linecap="round"
        stroke-dasharray="${dash} ${CIRC - dash}" transform="rotate(-90 70 70)"/>
      <text x="70" y="68" text-anchor="middle" font-family="'Bricolage Grotesque',sans-serif" font-size="26" font-weight="800" fill="#14233c">${pct(pctVal)}</text>
      <text x="70" y="86" text-anchor="middle" font-size="9.5" fill="#5d6b7e">${esc(centroLabel)}</text>
    </svg>
    <p style="font-size:11.5px;color:var(--muted);line-height:1.6">${legenda}</p>
  </div>`
}

/** Barra dividida sim/não (100% da largura). */
function splitBars(
  rows: { titulo: string; sim: number; nao: number; pctSim: number; pctNao: number }[],
  labelSim: string, colorSim: string, labelNao: string, colorNao: string,
  title: string,
): string {
  if (!rows.length) return ''
  const items = rows.map(r => `
    <div class="split-item">
      <p class="q">${esc(r.titulo)}</p>
      <div class="split-bar">
        <div style="width:${w(r.pctSim)}%;min-width:${r.pctSim > 0 ? '72px' : '0'};background:${colorSim}">${r.pctSim > 0 ? `${fmt(r.sim)} · ${pct(r.pctSim)}` : ''}</div>
        <div style="width:${w(r.pctNao)}%;min-width:${r.pctNao > 0 ? '72px' : '0'};background:${colorNao}">${r.pctNao > 0 ? `${fmt(r.nao)} · ${pct(r.pctNao)}` : ''}</div>
      </div>
    </div>`).join('')
  return `<div class="chart-card">
    <p class="chart-title">${esc(title)}</p>
    <div class="chart-legend">
      <span><span class="dot" style="background:${colorSim}"></span>${esc(labelSim)}</span>
      <span><span class="dot" style="background:${colorNao}"></span>${esc(labelNao)}</span>
    </div>
    ${items}
  </div>`
}

/* ── render helpers ──────────────────────────────────────────────────────── */
const topbar = (d: { municipio: string; mesAno: string }) => `
  <div class="page-topbar">
    <span class="l">Pacto pelas Crianças · Piauí Primeira Infância</span>
    <span class="r">${esc(d.municipio)} · ${esc(d.mesAno)}</span>
  </div>`

const pageFooter = `
  <div class="page-footer">
    <span>Piauí Primeira Infância · Etipi</span>
    <span class="right">primeirainfancia.pi.gov.br</span>
  </div>`

const sec = (num: string, accent: string, kicker: string, title: string, sub: string) => `
  <div class="sec" style="--ac:${accent}">
    <div class="sec-num">${num}</div>
    <div class="sec-tx"><span class="sec-kicker">${esc(kicker)}</span><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>
  </div>`

/**
 * Bloco de apontamentos — texto analítico editável pelo usuário.
 * `data-apont` identifica a seção no POST de re-renderização; `data-editable`
 * é o gancho de contentEditable já usado pelo modal do relatório.
 */
const apont = (secao: keyof EducacaoApontamentos, texto?: string) => texto?.trim()
  ? `<div class="apont">
      <h4>Apontamentos</h4>
      <p data-editable data-apont="${secao}">${esc(texto.trim())}</p>
    </div>`
  : ''

/* ── build ───────────────────────────────────────────────────────────────── */
export function buildEducacaoReportHtml(d: EducacaoReportData): string {
  const isEst = d.escopo === 'estadual'
  const nomeLocal = isEst ? 'Estado do Piauí' : d.municipio
  const a = d.apontamentos ?? ({} as EducacaoApontamentos)

  /* 1 · Crianças de 0 a 6 anos ------------------------------------------- */
  const tot06 = d.criancas06.total || 0
  const p06 = (n: number) => (tot06 ? (n / tot06) * 100 : 0)
  const faixaChart = vBars([
    { label: '0 a 3 anos', n: d.criancas06.faixa.f03, pct: p06(d.criancas06.faixa.f03), color: C.navy },
    { label: '4 a 5 anos', n: d.criancas06.faixa.f45, pct: p06(d.criancas06.faixa.f45), color: C.yellow },
    { label: '6 anos', n: d.criancas06.faixa.f6, pct: p06(d.criancas06.faixa.f6), color: C.purple },
  ], `Distribuição por faixa etária — ${fmt(tot06)} crianças cadastradas`, { height: 460, barMax: 104 })

  /* 2 · Matrícula --------------------------------------------------------- */
  const m = d.matricula
  const coberturaChart = `<div class="chart-card">
    <p class="chart-title">Cobertura de matrícula — ${fmt(m.total)} crianças de 0 a 6 anos</p>
    ${donut(m.pctMatriculados, C.green, 'matriculadas',
      `<b style="color:var(--green2);font-weight:700">${fmt(m.total - m.semMatricula)}</b> crianças estão matriculadas na rede de ensino.<br>
       <b style="color:var(--orange);font-weight:700">${fmt(m.semMatricula)}</b> (${pct(m.pctSemMatricula)}) permanecem <strong>sem matrícula</strong> registrada.`)}
  </div>`

  const etapaChart = vBars([
    { label: 'Creche', n: m.creche, pct: m.pctCreche, color: C.teal },
    { label: 'Pré-escola', n: m.preEscola, pct: m.pctPreEscola, color: C.green },
  ], 'Matriculadas por etapa de ensino')

  const simNao = (rows: MatriculaBreakdownRow[]) => rows.map(r => ({
    titulo: fmtLabel(r.key), sim: r.sim, nao: r.nao, pctSim: r.pctSim, pctNao: r.pctNao,
  }))
  const zonaChart = splitBars(simNao(m.porZona), 'Matriculada', C.navy, 'Sem matrícula', C.yellow, 'Matrícula por zona de residência')
  const corChart = splitBars(simNao(m.porCor), 'Matriculada', C.navy, 'Sem matrícula', C.yellow, 'Matrícula por cor/raça')
  const etapaDetChart = splitBars(simNao(m.porEtapa), 'Matriculada', C.navy, 'Sem matrícula', C.yellow, 'Matrícula por etapa')

  /* 3 · Frequência -------------------------------------------------------- */
  const f = d.frequencia
  const freqGeralChart = `<div class="chart-card">
    <p class="chart-title">Frequência escolar consolidada</p>
    ${donut(f.geralPct, f.geralPct >= 75 ? C.green : C.orange, 'de frequência',
      `Frequência média do conjunto de crianças com registro de presença no período.
       A meta de referência do Ministério da Educação para a educação infantil é de <strong>60%</strong> de frequência mínima;
       o Pacto pelas Crianças adota <strong>75%</strong> como patamar de acompanhamento.`)}
  </div>`

  const freqTriChart = lineChart(
    f.porTrimestre.map(t => ({ label: `${t.trimestre}/${t.ano}`, value: t.freqPct, sub: `${fmt(t.registros)} reg.` })),
    C.teal, 'Evolução da frequência por trimestre', '% de frequência sobre os registros do trimestre',
  )

  const freqUnidadeChart = f.porUnidade.length
    ? `<p class="subsection-title">Frequência por unidade de ensino</p>
       ${hBars(f.porUnidade.slice(0, 12).map(u => ({
         label: u.unidade,
         value: u.alunosComFreq,
         pct: u.freqPct,
         color: u.freqPct >= 75 ? C.green : u.freqPct >= 60 ? C.yellow : C.orange,
       })))}
       <div class="note">${iic('info')}A barra indica o <strong>percentual de frequência</strong> da unidade de ensino; o número à direita é a quantidade de crianças com registro de presença. Unidades ordenadas por volume de registros${f.porUnidade.length > 12 ? ' — exibidas as 12 primeiras' : ''}.</div>`
    : `<div class="empty">Sem registros de frequência no período.</div>`

  /* 4 · Avaliações (BNCC) ------------------------------------------------- */
  const av = d.avaliacoes
  const idadeChart = groupedVBars(
    av.porIdade.map(r => ({ label: `${r.idade} ano${r.idade === 1 ? '' : 's'}`, a: r.social, b: r.saude })),
    { nome: 'Encaminhamentos — Assistência Social', color: C.purple },
    { nome: 'Encaminhamentos — Saúde', color: C.teal },
    `Encaminhamentos por idade — ${fmt(av.totalBncc)} avaliações BNCC`,
  )

  const espChart = av.porEspecialidade.length
    ? `<p class="subsection-title">Encaminhamentos por especialidade</p>
       ${hBars(av.porEspecialidade.map(e => ({
         label: fmtLabel(e.especialidade),
         value: e.total,
         pct: e.pct,
         color: e.tipo === 'saude' ? C.teal : C.purple,
       })))}
       <div class="note">${iic('info')}O percentual de cada especialidade é calculado sobre o total de crianças <strong>avaliadas pela BNCC</strong> (${fmt(av.totalBncc)}). Uma mesma criança pode receber mais de uma recomendação — a soma pode exceder 100%.</div>`
    : `<div class="empty">Sem encaminhamentos por especialidade registrados.</div>`

  /* 5 · PPAIC ------------------------------------------------------------- */
  const pp = d.ppaic
  const ppaicCobertura = `<div class="chart-card">
    <p class="chart-title">Cobertura da avaliação de leitura</p>
    ${donut(pp.pctAvaliados, C.pink, 'avaliadas',
      `<b style="color:var(--green2);font-weight:700">${fmt(pp.avaliados)}</b> de <b>${fmt(pp.elegiveis)}</b> crianças elegíveis foram avaliadas pelo PPAIC.<br>
       Restam <b style="color:var(--orange);font-weight:700">${fmt(Math.max(0, pp.elegiveis - pp.avaliados))}</b> crianças a avaliar.`)}
  </div>`

  const ppaicRespostas = pp.respostas.length
    ? splitBars(
        pp.respostas.map(r => ({ titulo: `${r.sigla} · ${r.questao}`, sim: r.sim, nao: r.nao, pctSim: r.pctSim, pctNao: r.pctNao })),
        'Sim', C.green, 'Não', C.orange,
        'Respostas por habilidade avaliada',
      )
    : `<div class="empty">Sem respostas do PPAIC registradas no período.</div>`

  /* 6 · Carta de recomendação (página final, editável) ------------------- */
  const carta: EducacaoCarta = d.carta ?? { bullets: [], insights: [] }
  const cartaBullets = carta.bullets
    .map(b => `<li><span data-editable data-carta-bullet>${esc(b)}</span></li>`).join('')
  const cartaInsights = carta.insights.map((ins, i) => `
    <div class="insight-card">
      <div class="ic-num">0${i + 1}</div>
      <h5 data-editable data-carta-insight-titulo>${esc(ins.titulo)}</h5>
      <p data-editable data-carta-insight-texto>${esc(ins.texto)}</p>
    </div>`).join('')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Relatório de Educação — ${esc(d.municipio)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,500&display=swap" rel="stylesheet">
<style>${STYLE}</style></head><body>

<!-- CAPA -->
<div class="page"><div class="capa">
  <div class="capa-grain"></div><div class="capa-rings"></div><div class="capa-grid"></div>
  ${CAPA_CONSTELACAO_SVG}
  <header class="capa-top">
    <div class="capa-id">${CAPA_ICON_SVG}<div class="div"></div>
      <div><strong>PACTO PELAS CRIANÇAS</strong><span>Primeira Infância · Governo do Estado do Piauí</span></div>
    </div>
    <div class="capa-seal"><b>Governo do Estado do Piauí</b><span>Primeira Infância · ${isEst ? 'Estadual' : 'Municipal'}</span></div>
  </header>
  <div class="capa-mid">
    <div class="capa-eyebrow"><span class="ln"></span><span>Relatório de Educação</span></div>
    <div class="capa-h1wrap">${CAPA_ARCO_SVG}
      <h1><span class="pre">Indicadores de Educação da</span><span class="name">Primeira Infância</span></h1>
    </div>
    <p class="capa-lead">Cadastro, matrícula, frequência e avaliação do desenvolvimento das crianças de 0 a 6 anos — ${esc(nomeLocal)}.</p>
    <div class="capa-meta">
      <div class="capa-meta-item"><label>Período de Referência</label><span>${esc(d.mesAno)}</span></div>
      <div class="capa-meta-item"><label>Abrangência</label><span>${esc(nomeLocal)}</span></div>
      <div class="capa-meta-item"><label>Coordenação</label><span>Isabel Fonteles</span></div>
    </div>
  </div>
  <footer class="capa-bottom">
    <div class="capa-wordmark">Pacto pelas Crianças</div>
    <div class="r"><span class="capa-chip">Gerado em ${esc(d.dataGeracao)}</span><span class="capa-url">primeirainfancia.pi.gov.br · @piauiprimeirainfancia</span></div>
  </footer>
</div><div class="brand-strip"></div></div>

<!-- 1 · CRIANÇAS DE 0 A 6 ANOS -->
<div class="page">${topbar(d)}
  ${sec('1', C.green, 'Cadastro', 'Crianças de 0 a 6 Anos', 'Base de crianças cadastradas na plataforma PPI, por faixa etária')}
  <div class="section-body sec-hero">
    ${faixaChart}
    ${apont('criancas', a.criancas)}
  </div>
  ${pageFooter}
</div>

<!-- 2 · MATRÍCULA (página A: cobertura + etapa + zona) -->
<div class="page">${topbar(d)}
  ${sec('2', C.teal, 'Acesso', 'Crianças Matriculadas', 'Cobertura de matrícula, etapa de ensino e zona de residência')}
  <div class="section-body">
    ${coberturaChart}
    ${etapaChart}
    ${zonaChart}
  </div>
  ${pageFooter}
</div>

<!-- 2 · MATRÍCULA (página B: cor/raça + etapa detalhado + apontamentos) -->
<div class="page">${topbar(d)}
  ${sec('2', C.teal, 'Acesso · continuação', 'Crianças Matriculadas', 'Matrícula por cor/raça e etapa — detalhamento')}
  <div class="section-body">
    ${corChart}
    ${etapaDetChart}
    ${apont('matricula', a.matricula)}
  </div>
  ${pageFooter}
</div>

<!-- 3 · FREQUÊNCIA -->
<div class="page">${topbar(d)}
  ${sec('3', C.yellow, 'Permanência', 'Frequência Escolar', 'Frequência consolidada, evolução trimestral e detalhamento por unidade de ensino')}
  <div class="section-body">
    ${freqGeralChart}
    ${freqTriChart}
    ${freqUnidadeChart}
    ${apont('frequencia', a.frequencia)}
  </div>
  ${pageFooter}
</div>

<!-- 4 · AVALIAÇÕES BNCC -->
<div class="page">${topbar(d)}
  ${sec('4', C.purple, 'Desenvolvimento', 'Avaliações BNCC', 'Encaminhamentos gerados pela avaliação do desenvolvimento infantil')}
  <div class="section-body">
    ${idadeChart}
    ${espChart}
    ${apont('avaliacoes', a.avaliacoes)}
  </div>
  ${pageFooter}
</div>

<!-- 5 · PPAIC -->
<div class="page">${topbar(d)}
  ${sec('5', C.pink, 'Alfabetização', 'PPAIC — Avaliação de Leitura', 'Cobertura da avaliação e desempenho por habilidade de leitura')}
  <div class="section-body">
    ${ppaicCobertura}
    ${ppaicRespostas}
    ${apont('ppaic', a.ppaic)}
  </div>
  ${pageFooter}
</div>

<!-- 6 · CARTA DE RECOMENDAÇÃO -->
<div class="page">${topbar(d)}
  ${sec('6', C.gold, 'Recomendações', 'Carta de Recomendação', 'Síntese e orientações para o fortalecimento das políticas públicas de educação da primeira infância')}
  <div class="section-body">
    ${cartaInsights ? `<div class="insight-grid">${cartaInsights}</div>` : ''}
    <div class="carta">
      <div class="carta-accent"></div>
      <h3>Carta de Recomendação</h3>
      <div class="sub-carta">${esc(nomeLocal)} · ${esc(d.mesAno)}</div>
      <ul class="carta-lista">${cartaBullets}</ul>
      <div class="carta-assinatura">
        <div class="avatar">PI</div>
        <div><strong>Pacto pelas Crianças do Piauí</strong><span>Coordenação de Primeira Infância · Governo do Estado do Piauí</span></div>
      </div>
    </div>
  </div>
  <div class="brand-strip" style="margin-top:auto"></div>
  ${pageFooter}
</div>

<script>
(function () {
  // Edição inline dos apontamentos: o modal envia { type:'ppi-edit', on:bool }.
  window.addEventListener('message', function (ev) {
    if (!ev.data || ev.data.type !== 'ppi-edit') return;
    document.body.classList.toggle('ppi-editing', !!ev.data.on);
    document.querySelectorAll('[data-editable]').forEach(function (el) {
      el.contentEditable = ev.data.on ? 'true' : 'false';
      if (ev.data.on) el.spellcheck = false;
    });
    if (ev.data.on) {
      var first = document.querySelector('[data-editable]');
      if (first) first.focus();
    }
  });

  // O modal pede os apontamentos editados com { type:'ppi-collect' } e recebe
  // { type:'ppi-apontamentos', apontamentos:{...} } — payload do POST de re-exportação.
  window.addEventListener('message', function (ev) {
    if (!ev.data || ev.data.type !== 'ppi-collect') return;
    var out = {};
    document.querySelectorAll('[data-apont]').forEach(function (el) {
      out[el.getAttribute('data-apont')] = (el.innerText || '').trim();
    });
    // Carta editada (bullets + insights) — reflete no PDF e no PPTX.
    var bullets = [];
    document.querySelectorAll('[data-carta-bullet]').forEach(function (el) {
      var t = (el.innerText || '').trim(); if (t) bullets.push(t);
    });
    var insights = [];
    document.querySelectorAll('.insight-card').forEach(function (card) {
      var tEl = card.querySelector('[data-carta-insight-titulo]');
      var pEl = card.querySelector('[data-carta-insight-texto]');
      insights.push({
        titulo: tEl ? (tEl.innerText || '').trim() : '',
        texto: pEl ? (pEl.innerText || '').trim() : '',
      });
    });
    var carta = { bullets: bullets, insights: insights };
    (ev.source || window.parent).postMessage({ type: 'ppi-apontamentos', apontamentos: out, carta: carta }, '*');
  });
})();
</script>
</body></html>`
}
