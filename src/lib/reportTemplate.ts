/**
 * Relatório Municipal/Estadual — Pactos pela Primeira Infância · Governo do Piauí.
 * Design institucional editorial: Bricolage Grotesque (display) + Plus Jakarta Sans (UI)
 * + Fraunces (serifada, momentos formais). Dados determinísticos (SQL) + narrativa da IA.
 */

export interface ReportCorRow { label: string; total: number; pct: number; cls: string }
export interface ReportMesParto { mes: string; n: number; pct: number; badge: 'green' | 'yellow' | 'gray'; relevancia: string }
export interface ReportInfRow { grupo: string; obitos: number; evitaveis: number; pctEvit: number }
export interface ReportPesoRow { label: string; n: number; pct: number; badge: string }
export interface ReportBnccRow { indicador: string; avaliadas: number; encam: number; status: 'green' | 'yellow' | 'red'; statusLabel: string }
export interface ReportVacina { label: string; pct: number | null; cls: '' | 'medio' | 'baixo' }
export interface ReportRendaRow { label: string; n: number; pct: number; cls: string }

export interface ReportData {
  municipio: string
  escopo: 'municipal' | 'estadual'
  mesAno: string
  dataGeracao: string
  mesorregiao: string
  populacaoEst: string
  pop06Est: string
  criancasTotal: number
  faixa: { f03: number; f45: number; f6: number }
  zona: { urbana: number; rural: number; pctUrbana: number; pctRural: number }
  cor: ReportCorRow[]
  gestTotal: number
  gestAdolescentes: number
  gestPctAdolescentes: number
  gestAltoRisco: number
  mesesParto: ReportMesParto[]
  matBrasil: number | null
  matPiaui: number | null
  matMun: number | null
  matObitos: number
  matTendencia: 'up' | 'down' | 'neutral'
  matTendLabel: string
  infBrasil: number | null
  infPiaui: number | null
  infMun: number | null
  infTable: ReportInfRow[]
  pesoDist: ReportPesoRow[]
  estaturaComDados: number; estaturaPct: number
  imcN: number; imcPct: number
  cefalicoComDados: number; cefalicoPct: number
  braquialN: number
  matriculados: number; pctMatriculados: number; matUrbana: number; matRural: number
  naoMatriculados: number; pctNaoMatriculados: number; naoUrbana: number; naoRural: number
  bncc: ReportBnccRow[]
  vacinas: ReportVacina[]
  vacAno: number | string
  monoTotal: number
  assistTotal: number
  bolsaFamilia: number
  renda: ReportRendaRow[]
  beneficios: { label: string; n: number; pct: number }[]
  insegQuestoes: { pergunta: string; sim: number; nao: number; pctSim: number; pctNao: number }[]
  insegGrave: number
  insegRural: number | null
  insegPct: number
}

export interface ReportNarrative {
  resumoExecutivo?: string
  notas?: Record<string, string>
  insights: { titulo: string; texto: string }[]
  cartaBullets: string[]
}

/* ── helpers ─────────────────────────────────────────────────────────────── */
const fmt = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const pct = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',') + '%'
const dec = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1).replace('.', ',')
const w = (n: number | null | undefined) => Math.max(0, Math.min(100, n ?? 0))
const esc = (s: string) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const CAPA_ICON_SVG = `<svg class="capa-logo-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 218.67 331.5"><path fill="white" d="M61.62,240.26c-3.9-.34-5.01,3.05-5.69,6.21-.73,3.37-.83,6.86-1.31,10.27-.27,1.95-.75,3.86-1.02,5.81-.74,5.38.27,11.07-.24,16.46-.26,2.74-2.46,3.1-3.49.52-1.46-3.63-2.15-8.12-3.14-11.93-.41-1.59-1.02-3.12-1.35-4.73-.78-3.75-.09-8.63-2.08-12.02-1.94-3.32-5.41-1.46-6.55,1.39-1.37,3.41.51,10.26.94,14.02.16,1.45.19,2.91.39,4.36.68,4.82,2.14,9.09,2.29,14.11.14,4.53-.04,9.48-1.39,13.82-.3.96-.5,2-1.76,1.87-1.95-.2-5.42-4.75-6.82-6.23-3.65-3.86-8.17-6.59-13.7-5.47-2.49.51-4.34,2.34-3.17,4.97.88,1.97,3.11,3.06,4.76,4.29,1.42,1.06,2.53,2.28,3.83,3.44,1.93,1.71,3.93,3.24,5.72,5.12,2.5,2.64,5.16,5.54,7.49,8.31,4.38,5.22,7.15,11,13.7,13.97,4.92,2.23,13.99,3.59,19.15,1.96,5.37-1.7,7.56-6.67,9.37-11.56,2.71-7.34,4.94-15.38,5.92-23.16.23-1.79.22-3.63.71-5.37.83-2.93,2.64-5.56,3.83-8.33.91-2.11,1.56-4.36,2.29-6.54,1.12-3.34,4.24-10.92.27-13.33-3.67-2.23-5.55,2.39-6.38,5.15-.76,2.54-.96,5.15-1.83,7.66-.77,2.22-1.91,4.77-3.03,6.84-.99,1.83-2.84,5.51-5.36,3.55-2.32-1.81-.61-5.17-.17-7.52,1.01-5.35,1.51-10.77,2.33-16.14.53-3.49,2.84-10.36,1.29-13.48-1.08-2.19-4.66-3.08-6.34-1.07-2.89,3.45-2.39,12.01-3.38,16.43-.63,2.85-1.33,5.17-1.73,8.13s-.48,6.59-1.23,9.23c-.22.79-.76,1.29-1.63,1.18-1.09-.14-1.11-1.01-1.09-1.89.08-3.25.69-6.75.97-10.01.26-3.08.28-5.83.22-8.9-.04-2.02-.16-3.96.18-5.98.58-3.39,2.91-10.73,1.36-13.75-.58-1.14-1.97-1.56-3.16-1.66h.03Z"/><path fill="white" d="M166.78,119.14c-6.09-.96-8.2,4.25-9.62,9.12-1.51,5.21-2.05,10.68-3.17,15.98-.64,3.03-1.6,5.99-2.23,9.01-1.75,8.37-.79,17.41-2.17,25.81-.7,4.28-4.19,4.6-5.53.44-1.89-5.86-2.49-12.98-3.62-19.07-.47-2.53-1.25-5.02-1.61-7.58-.82-5.97.8-13.56-1.95-19.1-2.68-5.42-8.33-2.87-10.44,1.47-2.52,5.2-.32,16.16-.06,22.11.1,2.29-.02,4.59.14,6.88.55,7.64,2.36,14.5,2.06,22.4-.28,7.14-1.09,14.87-3.7,21.55-.58,1.48-1,3.09-2.97,2.75-3.04-.53-7.99-8.05-10.03-10.53-5.3-6.45-12.1-11.24-20.92-10.08-3.97.52-7.07,3.2-5.51,7.46,1.16,3.19,4.55,5.15,7.01,7.26,2.11,1.81,3.72,3.86,5.64,5.82,2.84,2.89,5.82,5.51,8.42,8.66,3.64,4.41,7.49,9.25,10.85,13.87,6.31,8.67,10.02,18.06,19.99,23.44,7.48,4.03,21.57,7.16,29.85,5.17,8.62-2.08,12.6-9.65,15.97-17.12,5.06-11.22,9.44-23.61,11.83-35.71.55-2.79.75-5.68,1.71-8.35,1.62-4.51,4.74-8.44,6.93-12.67,1.66-3.21,2.92-6.68,4.3-10.02,2.12-5.12,7.84-16.69,1.89-20.9-5.52-3.9-8.98,3.14-10.57,7.39-1.47,3.9-2.07,7.97-3.72,11.83-1.45,3.4-3.52,7.28-5.51,10.4-1.75,2.76-5.06,8.35-8.8,4.99-3.44-3.09-.39-8.18.56-11.82,2.17-8.29,3.55-16.74,5.43-25.09,1.22-5.42,5.58-15.95,3.5-21.03-1.46-3.55-6.97-5.35-9.84-2.37-4.92,5.09-5.07,18.6-7.1,25.43-1.3,4.4-2.65,7.98-3.61,12.58s-1.48,10.29-2.95,14.35c-.44,1.22-1.33,1.94-2.68,1.67-1.69-.34-1.63-1.71-1.5-3.08.48-5.09,1.82-10.52,2.61-15.62.75-4.8,1.08-9.12,1.32-13.95.16-3.17.18-6.23.94-9.36,1.29-5.26,5.75-16.52,3.64-21.44-.79-1.85-2.92-2.66-4.78-2.95h0Z"/></svg>`

const STYLE = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --navy:#18406e; --navy2:#142d4d; --navy-deep:#0c2342; --navy-soft:#1d4a7e;
    --green:#10956d; --green2:#0b7757; --green-bg:#e6f4ee;
    --yellow:#f0a92e; --yellow-bg:#fdf4df; --gold:#caa24a;
    --purple:#9d4cb3; --purple-bg:#f4ecf8; --pink:#ed4da3; --orange:#e8650a; --orange-bg:#fdeee2; --teal:#1f7a8c;
    --paper:#faf8f3; --ink:#14233c; --muted:#5d6b7e; --line:#e8e3d8; --line2:#efebe2;
  }
  body {
    font-family:'Plus Jakarta Sans',sans-serif; background:#d7dbe2; color:var(--ink);
    font-size:13px; line-height:1.6; -webkit-print-color-adjust:exact; print-color-adjust:exact;
    -webkit-font-smoothing:antialiased;
  }
  .page {
    width:794px; margin:30px auto; background:var(--paper); border-radius:14px; overflow:hidden;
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
  .capa {
    position:relative; overflow:hidden; min-height:1010px; padding:64px 64px 52px;
    display:flex; flex-direction:column; justify-content:space-between;
    background:
      radial-gradient(120% 80% at 82% 6%, rgba(31,122,140,.45) 0%, rgba(24,64,110,0) 46%),
      radial-gradient(90% 70% at 12% 96%, rgba(16,149,109,.34) 0%, rgba(24,64,110,0) 50%),
      linear-gradient(160deg, var(--navy-soft) 0%, var(--navy) 38%, var(--navy-deep) 100%);
    color:#fff;
  }
  .capa-grain { position:absolute; inset:0; opacity:.05; mix-blend-mode:overlay; pointer-events:none;
    background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .capa-rings { position:absolute; inset:0; pointer-events:none; overflow:hidden; }
  .capa-rings::before, .capa-rings::after { content:''; position:absolute; border-radius:50%; }
  .capa-rings::before { top:-180px; right:-150px; width:560px; height:560px; border:1.5px solid rgba(255,255,255,.10);
    box-shadow:0 0 0 60px rgba(255,255,255,.04), 0 0 0 130px rgba(255,255,255,.03); }
  .capa-rings::after { bottom:-220px; left:-160px; width:480px; height:480px;
    background:radial-gradient(circle, rgba(240,169,46,.16) 0%, rgba(240,169,46,0) 70%); }
  .capa-grid { position:absolute; inset:0; opacity:.5; pointer-events:none;
    background-image:radial-gradient(rgba(255,255,255,.06) 1px, transparent 1px); background-size:26px 26px;
    -webkit-mask-image:linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent);
            mask-image:linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent); }

  .capa-top { position:relative; z-index:2; display:flex; justify-content:space-between; align-items:flex-start; }
  .capa-id { display:flex; align-items:center; gap:18px; }
  .capa-logo-svg { width:50px; filter:brightness(0) invert(1); opacity:.95; }
  .capa-id .div { width:1px; height:42px; background:rgba(255,255,255,.22); }
  .capa-id strong { display:block; font-family:'Bricolage Grotesque',sans-serif; font-size:13px; font-weight:700; letter-spacing:.4px; }
  .capa-id span { color:rgba(255,255,255,.55); font-size:11px; }
  .capa-seal { text-align:right; border:1px solid rgba(255,255,255,.2); border-radius:8px; padding:9px 15px;
    background:rgba(255,255,255,.05); }
  .capa-seal b { display:block; font-size:10.5px; letter-spacing:1px; color:rgba(255,255,255,.85); text-transform:uppercase; font-weight:700; }
  .capa-seal span { font-size:10px; color:rgba(255,255,255,.5); }

  .capa-mid { position:relative; z-index:2; }
  .capa-eyebrow { display:inline-flex; align-items:center; gap:10px; margin-bottom:26px; }
  .capa-eyebrow .ln { width:40px; height:2px; background:var(--yellow); border-radius:2px; }
  .capa-eyebrow span { color:var(--yellow); font-size:11.5px; font-weight:700; letter-spacing:3px; text-transform:uppercase; }
  .capa h1 { font-family:'Bricolage Grotesque',sans-serif; font-weight:800; line-height:1.02; letter-spacing:-1px; }
  .capa h1 .pre { display:block; font-size:24px; font-weight:600; color:rgba(255,255,255,.62); letter-spacing:.2px; margin-bottom:2px; }
  .capa h1 .name { display:block; font-size:62px; color:var(--yellow); }
  .capa-lead { font-family:'Fraunces',serif; font-size:18px; font-style:italic; color:rgba(255,255,255,.78);
    max-width:560px; margin:22px 0 40px; line-height:1.5; }
  .capa-meta { display:flex; border:1px solid rgba(255,255,255,.16); border-radius:12px; overflow:hidden; max-width:600px;
    background:rgba(255,255,255,.04); backdrop-filter:blur(2px); }
  .capa-meta-item { flex:1; padding:16px 22px; border-right:1px solid rgba(255,255,255,.12); }
  .capa-meta-item:last-child { border-right:none; }
  .capa-meta-item label { display:block; color:rgba(255,255,255,.5); font-size:9.5px; letter-spacing:1.4px; text-transform:uppercase; font-weight:700; margin-bottom:5px; }
  .capa-meta-item span { font-size:14px; font-weight:600; }

  .capa-bottom { position:relative; z-index:2; display:flex; justify-content:space-between; align-items:flex-end; }
  .capa-wordmark { font-family:'Bricolage Grotesque',sans-serif; font-size:15px; font-weight:700; color:rgba(255,255,255,.5); letter-spacing:.3px; }
  .capa-bottom .r { text-align:right; }
  .capa-chip { display:inline-block; background:var(--green); border-radius:7px; padding:8px 16px; font-size:12px; font-weight:700; margin-bottom:7px;
    box-shadow:0 6px 18px rgba(11,119,87,.4); }
  .capa-url { display:block; color:rgba(255,255,255,.4); font-size:10.5px; }

  /* ─── PAGE CHROME ─── */
  .page-topbar { background:var(--navy-deep); padding:11px 56px; display:flex; justify-content:space-between; align-items:center; }
  .page-topbar .l { display:flex; align-items:center; gap:9px; color:rgba(255,255,255,.62); font-size:10px; font-weight:600; letter-spacing:1.2px; text-transform:uppercase; }
  .page-topbar .l::before { content:''; width:14px; height:14px; border-radius:4px;
    background:linear-gradient(135deg,var(--green),var(--yellow)); }
  .page-topbar .r { color:rgba(255,255,255,.42); font-size:10px; font-weight:600; letter-spacing:1px; text-transform:uppercase; }
  .page-footer { background:var(--navy-deep); padding:15px 56px; display:flex; justify-content:space-between; align-items:center; }
  .page-footer span { color:rgba(255,255,255,.45); font-size:10.5px; letter-spacing:.3px; }
  .page-footer .right { color:rgba(255,255,255,.32); font-size:10.5px; }

  /* ─── SECTION HEADER (navy autoritário + cor-acento) ─── */
  .sec { position:relative; background:linear-gradient(100deg, var(--navy) 0%, var(--navy2) 100%);
    padding:24px 56px 22px; display:flex; align-items:center; gap:20px; border-top:3px solid var(--ac); overflow:hidden; }
  .sec::after { content:''; position:absolute; right:-40px; top:-40px; width:150px; height:150px; border-radius:50%;
    background:var(--ac); opacity:.10; }
  .sec-num { position:relative; z-index:1; flex-shrink:0; width:46px; height:46px; border-radius:50%;
    display:flex; align-items:center; justify-content:center; border:1.5px solid var(--ac);
    font-family:'Bricolage Grotesque',sans-serif; font-size:18px; font-weight:800; color:var(--ac); background:rgba(255,255,255,.04); }
  .sec-tx { position:relative; z-index:1; }
  .sec-kicker { display:block; color:var(--ac); font-size:10px; font-weight:800; letter-spacing:2.4px; text-transform:uppercase; margin-bottom:3px; }
  .sec h2 { font-family:'Bricolage Grotesque',sans-serif; color:#fff; font-size:19px; font-weight:700; line-height:1.2; letter-spacing:-.2px; }
  .sec p { color:rgba(255,255,255,.62); font-size:11.5px; margin-top:2px; }

  .section-body { padding:32px 56px; }

  /* ─── PANORAMA / LEAD ─── */
  .lead { font-family:'Fraunces',serif; font-size:16.5px; line-height:1.62; color:#2a3a52; margin-bottom:24px; }
  .lead::first-letter { font-weight:600; font-size:52px; line-height:.82; float:left; margin:6px 12px 0 0; color:var(--green2); font-family:'Fraunces',serif; }
  .destaque-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:13px; }
  .destaque { background:#fff; border:1px solid var(--line); border-radius:13px; padding:18px 18px 16px; position:relative; overflow:hidden;
    box-shadow:0 2px 10px rgba(20,35,60,.04); }
  .destaque::before { content:''; position:absolute; top:0; left:0; right:0; height:3px; background:var(--ac,var(--green)); }
  .destaque .k { font-size:9.5px; font-weight:700; letter-spacing:1.1px; text-transform:uppercase; color:var(--muted); margin-bottom:9px; min-height:24px; }
  .destaque .v { font-family:'Bricolage Grotesque',sans-serif; font-size:32px; font-weight:800; color:var(--ink); line-height:1; }
  .destaque .c { font-size:10.5px; color:var(--muted); margin-top:5px; }

  /* ─── MUNICÍPIO / SUBSECTION ─── */
  .subsection-title { font-family:'Bricolage Grotesque',sans-serif; font-size:13.5px; font-weight:700; color:var(--navy);
    margin-bottom:14px; display:flex; align-items:center; gap:10px; letter-spacing:-.1px; }
  .subsection-title::before { content:''; width:14px; height:3px; border-radius:2px; background:var(--green); }
  .subsection-title::after { content:''; flex:1; height:1px; background:var(--line); }

  /* ─── STAT CARDS ─── */
  .stat-grid { display:grid; gap:13px; margin-bottom:24px; }
  .stat-grid.cols-4 { grid-template-columns:repeat(4,1fr); }
  .stat-grid.cols-3 { grid-template-columns:repeat(3,1fr); }
  .stat-grid.cols-2 { grid-template-columns:repeat(2,1fr); }
  .stat-card { background:#fff; border:1px solid var(--line); border-radius:13px; padding:17px 19px 16px; position:relative; overflow:hidden;
    box-shadow:0 2px 10px rgba(20,35,60,.04); }
  .stat-card::after { content:''; position:absolute; top:14px; bottom:14px; left:0; width:4px; background:var(--green); border-radius:0 3px 3px 0; }
  .stat-card.c-navy::after { background:var(--navy); }
  .stat-card.c-yellow::after { background:var(--yellow); }
  .stat-card.c-purple::after { background:var(--purple); }
  .stat-card.c-orange::after { background:var(--orange); }
  .stat-card.c-pink::after { background:var(--pink); }
  .stat-card label { display:block; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.9px; color:var(--muted); margin-bottom:8px; padding-left:12px; }
  .stat-card .value { font-family:'Bricolage Grotesque',sans-serif; font-size:33px; font-weight:800; color:var(--ink); line-height:1; padding-left:12px; }
  .stat-card .sub { font-size:11.5px; color:var(--muted); margin-top:5px; padding-left:12px; }
  .stat-card .trend { display:inline-flex; align-items:center; gap:4px; font-size:10.5px; font-weight:700; margin-top:9px; margin-left:12px; padding:3px 9px; border-radius:100px; }
  .trend.up { background:#dcf3e8; color:#0a6640; } .trend.down { background:#fbe2e2; color:#9a1b1b; } .trend.neutral { background:var(--yellow-bg); color:#8a5a00; }

  /* ─── TABLES ─── */
  .table-wrap { border-radius:13px; overflow:hidden; border:1px solid var(--line); margin-bottom:22px; box-shadow:0 2px 10px rgba(20,35,60,.04); }
  table { width:100%; border-collapse:collapse; background:#fff; }
  table thead tr { background:var(--navy); }
  table thead th { color:#fff; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.9px; padding:12px 18px; text-align:left; }
  table tbody tr:nth-child(even) { background:#f7f5ef; }
  table tbody td { padding:11px 18px; font-size:12.5px; color:var(--ink); border-bottom:1px solid var(--line2); }
  table tbody tr:last-child td { border-bottom:none; }
  table tbody td.num { font-family:'Bricolage Grotesque',sans-serif; font-weight:700; color:var(--navy); font-size:14px; }
  .badge { display:inline-block; padding:3px 11px; border-radius:100px; font-size:10.5px; font-weight:700; }
  .badge-green { background:#dcf3e8; color:#0a6640; } .badge-red { background:#fbe2e2; color:#9a1b1b; }
  .badge-yellow { background:var(--yellow-bg); color:#8a5a00; } .badge-gray { background:#e9e5db; color:#5a5448; } .badge-purple { background:var(--purple-bg); color:#6d2e8a; }

  /* ─── BAR CHART ─── */
  .bar-chart { margin-bottom:24px; }
  .bar-row { display:flex; align-items:center; gap:14px; margin-bottom:10px; }
  .bar-label { width:140px; font-size:11.5px; font-weight:600; color:var(--muted); text-align:right; flex-shrink:0; }
  .bar-track { flex:1; height:28px; background:#ece8df; border-radius:7px; overflow:hidden; }
  .bar-fill { height:100%; border-radius:7px; background:var(--green); display:flex; align-items:center; padding:0 11px; min-width:42px;
    box-shadow:inset 0 -2px 0 rgba(0,0,0,.08); }
  .bar-fill.c-navy { background:var(--navy); } .bar-fill.c-yellow { background:var(--yellow); }
  .bar-fill.c-purple { background:var(--purple); } .bar-fill.c-orange { background:var(--orange); } .bar-fill.c-pink { background:var(--pink); }
  .bar-fill span { color:#fff; font-size:10.5px; font-weight:700; white-space:nowrap; }
  .bar-value { width:56px; font-family:'Bricolage Grotesque',sans-serif; font-size:13.5px; font-weight:700; color:var(--ink); flex-shrink:0; }

  /* ─── COMPARATIVO ─── */
  .comparativo { display:grid; grid-template-columns:1fr 1fr 1fr; gap:13px; margin-bottom:22px; }
  .comp-card { border-radius:13px; padding:20px 16px; text-align:center; border:1px solid; position:relative; overflow:hidden; }
  .comp-card.brasil { background:#eef3fb; border-color:#cdd9f0; } .comp-card.piaui { background:var(--green-bg); border-color:#aeddcd; } .comp-card.mun { background:var(--yellow-bg); border-color:#f1d695; }
  .comp-card .local { font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:1px; margin-bottom:8px; color:var(--muted); }
  .comp-card .taxa { font-family:'Bricolage Grotesque',sans-serif; font-size:38px; font-weight:800; line-height:1; margin-bottom:4px; }
  .comp-card.brasil .taxa { color:var(--navy); } .comp-card.piaui .taxa { color:var(--green2); } .comp-card.mun .taxa { color:#9a6a00; }
  .comp-card .unidade { font-size:10px; color:var(--muted); }

  /* ─── ALERTS ─── */
  .alerta { border-radius:13px; padding:16px 20px; margin-bottom:18px; display:flex; gap:15px; align-items:flex-start; border:1px solid; border-left-width:4px; }
  .alerta.vermelho { background:#fbe9e9; border-color:#e7b7b7; border-left-color:#d83a3a; }
  .alerta.amarelo { background:var(--yellow-bg); border-color:#f0dca6; border-left-color:var(--yellow); }
  .alerta.verde { background:var(--green-bg); border-color:#bfe2d4; border-left-color:var(--green); }
  .alerta .alerta-icon { font-size:21px; flex-shrink:0; margin-top:1px; }
  .alerta h4 { font-size:12.5px; font-weight:700; margin-bottom:3px; }
  .alerta.vermelho h4 { color:#9a1b1b; } .alerta.amarelo h4 { color:#8a5a00; } .alerta.verde h4 { color:var(--green2); }
  .alerta p { font-size:11.5px; color:var(--muted); line-height:1.55; }

  /* ─── VACCINE CARDS ─── */
  .vacina-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:22px; }
  .vacina-card { background:#fff; border-radius:13px; padding:16px; border:1px solid var(--line); box-shadow:0 2px 10px rgba(20,35,60,.04); }
  .vacina-card label { display:block; font-size:10.5px; font-weight:700; color:var(--muted); margin-bottom:11px; text-transform:uppercase; letter-spacing:.5px; }
  .vacina-progress { height:8px; background:#ece8df; border-radius:100px; overflow:hidden; margin-bottom:9px; }
  .vacina-progress .fill { height:100%; border-radius:100px; background:var(--green); }
  .vacina-progress .fill.baixo { background:#d83a3a; } .vacina-progress .fill.medio { background:var(--yellow); }
  .vacina-pct { font-family:'Bricolage Grotesque',sans-serif; font-size:21px; font-weight:800; color:var(--ink); }
  .vacina-pct small { font-size:11px; font-weight:400; color:var(--muted); }

  /* ─── INSIGHTS ─── */
  .insight-card { border-radius:14px; padding:18px 22px; margin-bottom:13px; display:flex; gap:16px; align-items:flex-start;
    background:linear-gradient(100deg,var(--navy) 0%,var(--navy2) 100%); position:relative; overflow:hidden; }
  .insight-card::before { content:''; position:absolute; right:-24px; top:-24px; width:96px; height:96px; border-radius:50%; background:rgba(240,169,46,.12); }
  .insight-num { width:34px; height:34px; background:var(--green); border-radius:9px; display:flex; align-items:center; justify-content:center;
    font-family:'Bricolage Grotesque',sans-serif; font-size:16px; font-weight:800; color:#fff; flex-shrink:0; box-shadow:0 6px 16px rgba(16,149,109,.4); }
  .insight-card h4 { color:#fff; font-size:13.5px; font-weight:700; margin-bottom:5px; }
  .insight-card p { color:rgba(255,255,255,.74); font-size:11.5px; line-height:1.58; }

  /* ─── CARTA (formal, serifada) ─── */
  .carta { background:linear-gradient(150deg,var(--navy) 0%,var(--navy-deep) 100%); border-radius:14px; padding:26px 32px; margin-bottom:16px; position:relative; overflow:hidden; }
  .carta-accent { position:absolute; top:0; left:0; width:5px; height:100%; background:linear-gradient(180deg,var(--green),var(--yellow),var(--pink)); }
  .carta::before { content:'\\201C'; position:absolute; top:6px; right:30px; font-family:'Fraunces',serif; font-size:140px; color:rgba(255,255,255,.06); line-height:1; }
  .carta h3 { font-family:'Fraunces',serif; color:#fff; font-size:21px; font-weight:600; margin-bottom:4px; letter-spacing:.2px; }
  .carta .sub-carta { color:rgba(255,255,255,.55); font-size:12px; margin-bottom:22px; }
  .carta-lista { list-style:none; }
  .carta-lista li { font-family:'Fraunces',serif; color:rgba(255,255,255,.9); font-size:13px; line-height:1.45; padding:8px 0;
    border-bottom:1px solid rgba(255,255,255,.09); display:flex; gap:12px; align-items:flex-start; }
  .carta-lista li::before { content:'→'; color:var(--yellow); font-family:'Plus Jakarta Sans',sans-serif; font-weight:700; flex-shrink:0; margin-top:2px; }
  .carta-lista li:last-child { border-bottom:none; }
  .carta-assinatura { margin-top:22px; padding-top:18px; border-top:1px solid rgba(255,255,255,.14); display:flex; align-items:center; gap:15px; }
  .carta-assinatura .avatar { width:46px; height:46px; background:var(--green); border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:16px; flex-shrink:0; }
  .carta-assinatura strong { display:block; color:#fff; font-size:14px; } .carta-assinatura span { color:rgba(255,255,255,.55); font-size:11.5px; }

  /* ─── FONTES ─── */
  .fontes-box { background:#fff; border-radius:13px; padding:14px 20px; margin-top:12px; border:1px solid var(--line); }
  .fontes-box h4 { font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:1.2px; color:var(--muted); margin-bottom:9px; }
  .fontes-box ul { list-style:none; }
  .fontes-box ul li { font-size:11px; color:var(--muted); padding:4px 0; border-bottom:1px dashed var(--line); display:flex; gap:10px; }
  .fontes-box ul li:last-child { border-bottom:none; }
  .fontes-box ul li strong { color:var(--ink); min-width:170px; }

  .note { font-size:11px; color:var(--muted); background:#f4f1ea; border-radius:8px; padding:10px 14px; margin-top:10px; font-style:italic; border-left:3px solid var(--line); }

  /* ─── APONTAMENTO DA IA ─── */
  .ia-note { display:flex; gap:13px; align-items:flex-start; margin-top:20px;
    background:linear-gradient(100deg, #f3f7fb 0%, #eef4ef 100%);
    border:1px solid #dbe6dd; border-left:3px solid var(--gold); border-radius:12px; padding:14px 17px; }
  .ia-note .tag { flex-shrink:0; display:inline-flex; align-items:center; gap:5px; background:var(--navy); color:#fff;
    font-size:9px; font-weight:800; letter-spacing:1px; text-transform:uppercase; padding:5px 9px; border-radius:7px; }
  .ia-note .tag svg { width:11px; height:11px; }
  .ia-note p { font-size:11.5px; line-height:1.55; color:#2a3a52; }
  .ia-note p b { color:var(--green2); font-weight:700; }

  /* ─── ALERTA CRÍTICO ─── */
  .alerta-critico { background:linear-gradient(135deg,#7c1d1d,#9a1f1f); border-radius:14px; padding:24px 28px; margin-top:10px; position:relative; overflow:hidden; box-shadow:0 12px 30px rgba(122,29,29,.28); }
  .alerta-critico::after { content:''; position:absolute; right:-30px; bottom:-30px; width:140px; height:140px; border-radius:50%; background:rgba(255,255,255,.06); }
  .alerta-critico-header { display:flex; align-items:center; gap:13px; margin-bottom:18px; position:relative; z-index:1; }
  .alerta-critico-header .icon { font-size:26px; }
  .alerta-critico h3 { font-family:'Bricolage Grotesque',sans-serif; color:#fff; font-size:16px; font-weight:800; }
  .alerta-critico .sub { color:rgba(255,255,255,.65); font-size:11px; }
  .alerta-critico-grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:13px; position:relative; z-index:1; }
  .alerta-num-box { background:rgba(255,255,255,.12); border-radius:10px; padding:16px 12px; text-align:center; }
  .alerta-num-box .big { font-family:'Bricolage Grotesque',sans-serif; font-size:31px; font-weight:800; color:#fff; line-height:1; }
  .alerta-num-box .lbl { color:rgba(255,255,255,.7); font-size:10.5px; margin-top:6px; line-height:1.4; }

  @page { size:210mm 297mm; margin:0; }
  @media print {
    html, body { width:210mm; background:#fff; }
    .page {
      margin:0; border-radius:0; box-shadow:none;
      width:210mm; min-height:297mm;
      page-break-after:always; break-after:page;
      display:flex; flex-direction:column; animation:none;
    }
    .page:last-child { page-break-after:auto; break-after:auto; }
    .capa { flex:1 0 auto; min-height:0; }
    .section-body { flex:0 0 auto; }
    .page-footer { margin-top:auto; }
  }
`

/* ── render helpers ──────────────────────────────────────────────────────── */
const topbar = (d: ReportData) => `
  <div class="page-topbar">
    <span class="l">Pactos pelas Crianças · Piauí Primeira Infância</span>
    <span class="r">${esc(d.municipio)} · ${esc(d.mesAno)}</span>
  </div>`

const pageFooter = `
  <div class="page-footer">
    <span>Piauí Primeira Infância · SESAPI · SEDUC · SASC · Etipi</span>
    <span class="right">primeirainfancia.pi.gov.br</span>
  </div>`

const sec = (num: string, accent: string, kicker: string, title: string, sub: string) => `
  <div class="sec" style="--ac:${accent}">
    <div class="sec-num">${num}</div>
    <div class="sec-tx"><span class="sec-kicker">${esc(kicker)}</span><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>
  </div>`

const C = { green: '#10956d', purple: '#9d4cb3', yellow: '#f0a92e', orange: '#e8650a', teal: '#1f7a8c', gold: '#caa24a' }

const SPARK = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5 9.8 12.2 3.5 10l6.3-1.7z"/></svg>`
const iaNote = (texto?: string) => texto
  ? `<div class="ia-note"><span class="tag">${SPARK}IA</span><p><b>Apontamento:</b> ${esc(texto)}</p></div>`
  : ''

/* ── build ───────────────────────────────────────────────────────────────── */
export function buildReportHtml(d: ReportData, n: ReportNarrative): string {
  const isEst = d.escopo === 'estadual'
  const nomeLocal = isEst ? 'Piauí' : d.municipio
  const localComparativo = isEst ? 'Piauí' : 'Município'

  const corBars = d.cor.map(c =>
    `<div class="bar-row"><div class="bar-label">${esc(c.label)}</div><div class="bar-track"><div class="bar-fill ${c.cls}" style="width:${w(c.pct)}%"><span>${pct(c.pct)}</span></div></div><div class="bar-value">${fmt(c.total)}</div></div>`
  ).join('')

  const mesesRows = d.mesesParto.length
    ? d.mesesParto.map(m => `<tr><td>${esc(m.mes)}</td><td class="num">${fmt(m.n)}</td><td>${pct(m.pct)}</td><td><span class="badge badge-${m.badge}">${esc(m.relevancia)}</span></td></tr>`).join('')
    : `<tr><td colspan="4" style="text-align:center;color:var(--muted)">Sem dados de data provável de parto</td></tr>`

  const infRows = d.infTable.length
    ? d.infTable.map(r => `<tr><td>${esc(r.grupo)}</td><td class="num">${fmt(r.obitos)}</td><td class="num">${fmt(r.evitaveis)}</td><td>${pct(r.pctEvit)}</td></tr>`).join('')
    : `<tr><td colspan="4" style="text-align:center;color:var(--muted)">Sem óbitos registrados no período</td></tr>`

  const pesoRows = d.pesoDist.map(r => `<tr><td><span class="badge ${r.badge}">${esc(r.label)}</span></td><td class="num">${fmt(r.n)}</td><td>${pct(r.pct)}</td></tr>`).join('')

  const bnccRows = d.bncc.length
    ? d.bncc.map(r => `<tr><td>${esc(r.indicador)}</td><td class="num">${fmt(r.avaliadas)}</td><td class="num">${fmt(r.encam)}</td><td><span class="badge badge-${r.status}">${esc(r.statusLabel)}</span></td></tr>`).join('')
    : `<tr><td colspan="4" style="text-align:center;color:var(--muted)">Sem avaliações registradas</td></tr>`

  const vacCards = d.vacinas.map(v =>
    `<div class="vacina-card"><label>${esc(v.label)}</label><div class="vacina-progress"><div class="fill ${v.cls}" style="width:${w(v.pct)}%"></div></div><div class="vacina-pct">${v.pct === null ? '—' : pct(v.pct)} <small>cobertura ${esc(String(d.vacAno))}</small></div></div>`
  ).join('')

  const rendaBars = d.renda.map(r =>
    `<div class="bar-row"><div class="bar-label">${esc(r.label)}</div><div class="bar-track"><div class="bar-fill ${r.cls}" style="width:${w(r.pct)}%"><span>${pct(r.pct)}</span></div></div><div class="bar-value">${fmt(r.n)}</div></div>`
  ).join('')

  const benefBars = d.beneficios.map(b =>
    `<div class="bar-row"><div class="bar-label">${esc(b.label)}</div><div class="bar-track"><div class="bar-fill c-yellow" style="width:${w(b.pct)}%"><span>${pct(b.pct)}</span></div></div><div class="bar-value">${fmt(b.n)}</div></div>`
  ).join('')

  const insegBlock = d.insegQuestoes.map(q => `
    <div style="margin-bottom:16px">
      <p style="font-size:12.5px;color:var(--ink);font-weight:600;margin-bottom:8px;line-height:1.4">${esc(q.pergunta)}</p>
      <div style="display:flex;height:34px;border-radius:9px;overflow:hidden;box-shadow:inset 0 -2px 0 rgba(0,0,0,.08)">
        <div style="width:${w(q.pctNao)}%;min-width:64px;background:#f0a92e;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11.5px;font-weight:700">Não · ${fmt(q.nao)} (${pct(q.pctNao)})</div>
        <div style="width:${w(q.pctSim)}%;min-width:64px;background:var(--navy);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11.5px;font-weight:700">Sim · ${fmt(q.sim)} (${pct(q.pctSim)})</div>
      </div>
    </div>`).join('')
  const isq = d.insegQuestoes
  const insegLegend = `<div style="display:flex;justify-content:center;gap:18px;margin-bottom:16px">
    <span style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--muted);font-weight:600"><span style="width:11px;height:11px;border-radius:50%;background:#f0a92e"></span>Não</span>
    <span style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--muted);font-weight:600"><span style="width:11px;height:11px;border-radius:50%;background:var(--navy)"></span>Sim (insegurança)</span>
  </div>`

  const comp = (br: number | null, pi: number | null, mun: number | null, unidade: string) => `
    <div class="comparativo">
      <div class="comp-card brasil"><div class="local">🇧🇷 Brasil</div><div class="taxa">${dec(br)}</div><div class="unidade">${unidade}</div></div>
      <div class="comp-card piaui"><div class="local">📍 Piauí</div><div class="taxa">${dec(pi)}</div><div class="unidade">${unidade}</div></div>
      <div class="comp-card mun"><div class="local">🏙️ ${esc(nomeLocal)}</div><div class="taxa">${dec(mun)}</div><div class="unidade">${unidade}</div></div>
    </div>`

  const insightCards = n.insights.slice(0, 3).map((ins, i) =>
    `<div class="insight-card"><div class="insight-num">${i + 1}</div><div><h4>${esc(ins.titulo)}</h4><p>${esc(ins.texto)}</p></div></div>`
  ).join('')

  const cartaLis = [
    ...n.cartaBullets.map(b => `<li>${esc(b)}</li>`),
    `<li>Incentivamos o preenchimento regular e correto do PPI por todas as equipes de saúde, educação e assistência social, reforçando o compromisso com a qualidade dos dados que fundamentam as decisões.</li>`,
    `<li>O Estado do Piauí reafirma seu apoio ao município por meio do Pactos pelas Crianças e convida gestores a participarem dos próximos eventos de capacitação e alinhamento estratégico.</li>`,
  ].join('')

  const resumo = n.resumoExecutivo
    ? esc(n.resumoExecutivo)
    : `Este relatório consolida os indicadores da primeira infância de ${esc(d.municipio)}, integrando os cadastros da plataforma PPI, a mortalidade materna e infantil (SIM/DATASUS) e a cobertura vacinal, orientando a priorização de ações intersetoriais.`

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Relatório — ${esc(d.municipio)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,500&display=swap" rel="stylesheet">
<style>${STYLE}</style></head><body>

<!-- CAPA -->
<div class="page"><div class="capa">
  <div class="capa-grain"></div><div class="capa-rings"></div><div class="capa-grid"></div>
  <header class="capa-top">
    <div class="capa-id">${CAPA_ICON_SVG}<div class="div"></div>
      <div><strong>PIAUÍ PRIMEIRA INFÂNCIA</strong><span>Pactos pelas Crianças · Governo do Estado</span></div>
    </div>
    <div class="capa-seal"><b>Governo do Estado do Piauí</b><span>Primeira Infância · ${isEst ? 'Estadual' : 'Municipal'}</span></div>
  </header>
  <div class="capa-mid">
    <div class="capa-eyebrow"><span class="ln"></span><span>Relatório ${isEst ? 'Estadual' : 'Municipal'}</span></div>
    <h1><span class="pre">${isEst ? 'Relatório Integrado do' : 'Município de'}</span><span class="name">${esc(isEst ? 'Estado do Piauí' : d.municipio)}</span></h1>
    <p class="capa-lead">Análise integrada de indicadores da primeira infância — saúde, educação e assistência social, sob o padrão Nurturing Care.</p>
    <div class="capa-meta">
      <div class="capa-meta-item"><label>Período de Referência</label><span>${esc(d.mesAno)}</span></div>
      <div class="capa-meta-item"><label>${isEst ? 'Abrangência' : 'Território'}</label><span>${esc(d.mesorregiao)}</span></div>
      <div class="capa-meta-item"><label>Coordenação</label><span>Isabel Fonteles</span></div>
    </div>
  </div>
  <footer class="capa-bottom">
    <div class="capa-wordmark">Pactos pelas Crianças</div>
    <div class="r"><span class="capa-chip">Gerado em ${esc(d.dataGeracao)}</span><span class="capa-url">primeirainfancia.pi.gov.br · @piauiprimeirainfancia</span></div>
  </footer>
</div><div class="brand-strip"></div></div>

<!-- PANORAMA GERAL -->
<div class="page">${topbar(d)}
  ${sec('✦', C.gold, 'Síntese', 'Panorama Geral', 'Leitura integrada dos indicadores e principais pontos de atenção')}
  <div class="section-body">
    <p class="lead">${resumo}</p>
    <div class="destaque-grid">
      <div class="destaque" style="--ac:${C.green}"><div class="k">Crianças de 0 a 6 anos</div><div class="v">${fmt(d.criancasTotal)}</div><div class="c">cadastradas no PPI</div></div>
      <div class="destaque" style="--ac:${C.purple}"><div class="k">Gestantes ativas</div><div class="v">${fmt(d.gestTotal)}</div><div class="c">${fmt(d.gestAltoRisco)} em alto risco</div></div>
      <div class="destaque" style="--ac:${C.teal}"><div class="k">Matrícula (rede pública)</div><div class="v">${pct(d.pctMatriculados)}</div><div class="c">${fmt(d.matriculados)} matriculadas</div></div>
      <div class="destaque" style="--ac:${C.orange}"><div class="k">Mortalidade infantil</div><div class="v">${dec(d.infMun)}</div><div class="c">óbitos / 1.000 NV</div></div>
    </div>
    <div class="note">Síntese gerada por inteligência artificial a partir dos dados consolidados. Os números são extraídos diretamente das bases oficiais; a análise textual destaca prioridades.</div>
  </div>
  ${pageFooter}
</div>

<!-- CRIANÇAS + GESTANTES -->
<div class="page">${topbar(d)}
  ${sec('2', C.green, 'Cadastros', 'Crianças Cadastradas no PPI', 'Por faixa etária, zona de residência e cor/raça')}
  <div class="section-body">
    <div class="stat-grid cols-4">
      <div class="stat-card"><label>Total cadastrado</label><div class="value">${fmt(d.criancasTotal)}</div><div class="sub">crianças de 0 a 6 anos</div></div>
      <div class="stat-card c-navy"><label>0 a 3 anos</label><div class="value">${fmt(d.faixa.f03)}</div><div class="sub">${pct(d.criancasTotal ? d.faixa.f03 / d.criancasTotal * 100 : 0)} do total</div></div>
      <div class="stat-card c-yellow"><label>4 a 5 anos</label><div class="value">${fmt(d.faixa.f45)}</div><div class="sub">${pct(d.criancasTotal ? d.faixa.f45 / d.criancasTotal * 100 : 0)} do total</div></div>
      <div class="stat-card c-purple"><label>6 anos</label><div class="value">${fmt(d.faixa.f6)}</div><div class="sub">${pct(d.criancasTotal ? d.faixa.f6 / d.criancasTotal * 100 : 0)} do total</div></div>
    </div>
    <p class="subsection-title">Por zona de residência</p>
    <div class="bar-chart">
      <div class="bar-row"><div class="bar-label">Zona Urbana</div><div class="bar-track"><div class="bar-fill" style="width:${w(d.zona.pctUrbana)}%"><span>${pct(d.zona.pctUrbana)}</span></div></div><div class="bar-value">${fmt(d.zona.urbana)}</div></div>
      <div class="bar-row"><div class="bar-label">Zona Rural</div><div class="bar-track"><div class="bar-fill c-navy" style="width:${w(d.zona.pctRural)}%"><span>${pct(d.zona.pctRural)}</span></div></div><div class="bar-value">${fmt(d.zona.rural)}</div></div>
    </div>
    <p class="subsection-title">Por cor/raça</p>
    <div class="bar-chart">${corBars}</div>
    ${iaNote(n.notas?.criancas)}
  </div>
  ${pageFooter}
</div>

<div class="page">${topbar(d)}
  ${sec('3', C.purple, 'Pré-natal', 'Gestantes Cadastradas na Plataforma', 'Dados gerais, adolescentes, estratificação de risco e meses prováveis de parto')}
  <div class="section-body">
    <div class="stat-grid cols-3">
      <div class="stat-card"><label>Total de gestantes</label><div class="value">${fmt(d.gestTotal)}</div></div>
      <div class="stat-card c-pink"><label>Gestantes adolescentes</label><div class="value">${fmt(d.gestAdolescentes)}</div><div class="sub">${pct(d.gestPctAdolescentes)} do total · até 19 anos</div></div>
      <div class="stat-card c-yellow"><label>Alto risco identificado</label><div class="value">${fmt(d.gestAltoRisco)}</div><div class="sub">Estratificação exclusiva do PPI</div></div>
    </div>
    <div class="alerta amarelo"><div class="alerta-icon">⚠️</div><div><h4>Estratificação de risco — funcionalidade exclusiva do PPI</h4><p>A estratificação de risco gestacional é uma funcionalidade nova e exclusiva da plataforma PPI, não disponível no sistema PEC. Permite ao município identificar proativamente gestantes que necessitam de atenção reforçada, antecipando complicações e garantindo um pré-natal mais seguro.</p></div></div>
    <p class="subsection-title">Meses prováveis de parto</p>
    <div class="table-wrap"><table><thead><tr><th>Mês</th><th>Nº de gestantes</th><th>% do total</th><th>Relevância</th></tr></thead><tbody>${mesesRows}</tbody></table></div>
    <div class="note">💡 O mês provável de parto é fundamental para organizar a rede de saúde: garantia de leitos, escalas de equipes obstétricas e provisão de insumos.</div>
    ${iaNote(n.notas?.gestantes)}
  </div>
  ${pageFooter}
</div>

<!-- MORTALIDADE -->
<div class="page">${topbar(d)}
  ${sec('4', C.yellow, 'Vigilância', 'Mortalidade Materna', `Comparativo Brasil × Piauí × ${localComparativo} · taxa por 100 mil NV`)}
  <div class="section-body">
    ${comp(d.matBrasil, d.matPiaui, d.matMun, 'óbitos / 100 mil NV')}
    <div class="stat-grid cols-2">
      <div class="stat-card c-orange"><label>Óbitos maternos totais</label><div class="value">${fmt(d.matObitos)}</div><div class="sub">No período de referência</div></div>
      <div class="stat-card"><label>Tendência histórica</label><div class="value">${d.matTendencia === 'up' ? '↑' : d.matTendencia === 'down' ? '↓' : '→'}</div><span class="trend ${d.matTendencia === 'down' ? 'up' : d.matTendencia === 'up' ? 'down' : 'neutral'}">${esc(d.matTendLabel)}</span></div>
    </div>
    <div class="fontes-box"><h4>Fonte dos dados</h4><ul><li><strong>Mortalidade materna</strong> Sistema de Informação sobre Mortalidade — SIM (DATASUS / Ministério da Saúde)</li></ul></div>
    ${iaNote(n.notas?.mortMaterna)}
  </div>
  ${pageFooter}
</div>

<div class="page">${topbar(d)}
  ${sec('5', C.yellow, 'Vigilância', 'Mortalidade Infantil', `Comparativo Brasil × Piauí × ${localComparativo} · óbitos por grupo etário e causas evitáveis`)}
  <div class="section-body">
    ${comp(d.infBrasil, d.infPiaui, d.infMun, 'óbitos / 1.000 NV')}
    <p class="subsection-title">Óbitos por grupo etário e causas evitáveis</p>
    <div class="table-wrap"><table><thead><tr><th>Grupo etário</th><th>Óbitos totais</th><th>Causas evitáveis</th><th>% evitáveis</th></tr></thead><tbody>${infRows}</tbody></table></div>
    <div class="fontes-box"><h4>Fonte dos dados</h4><ul><li><strong>Mortalidade infantil</strong> Sistema de Informação sobre Mortalidade — SIM (DATASUS / Ministério da Saúde)</li></ul></div>
    ${iaNote(n.notas?.mortInfantil)}
  </div>
  ${pageFooter}
</div>

<!-- NUTRIÇÃO -->
<div class="page">${topbar(d)}
  ${sec('6', C.purple, 'Nutrição', 'Estado Nutricional das Crianças', 'Peso · Estatura · IMC · Perímetro Cefálico · Perímetro Braquial')}
  <div class="section-body">
    <p class="subsection-title">Peso (valores absolutos e %)</p>
    <div class="table-wrap"><table><thead><tr><th>Classificação</th><th>Nº de crianças</th><th>Percentual</th></tr></thead><tbody>${pesoRows}</tbody></table></div>
    <div class="note">ℹ️ Crianças classificadas como "Sem dados" estão cadastradas no PPI, mas ainda não possuem nenhuma medida registrada.</div>
    <div class="stat-grid cols-3" style="margin-top:20px">
      <div class="stat-card c-purple"><label>Estatura</label><div class="value">${fmt(d.estaturaComDados)}</div><div class="sub">${pct(d.estaturaPct)} com dados registrados</div></div>
      <div class="stat-card c-purple"><label>IMC registrado</label><div class="value">${fmt(d.imcN)}</div><div class="sub">${pct(d.imcPct)} do total avaliado</div></div>
      <div class="stat-card c-purple"><label>Perímetro Cefálico</label><div class="value">${fmt(d.cefalicoComDados)}</div><div class="sub">${pct(d.cefalicoPct)} com dados registrados</div></div>
    </div>
    <div class="alerta amarelo"><div class="alerta-icon">📏</div><div><h4>Atenção ao Perímetro Cefálico</h4><p>Discrepâncias nos dados de perímetro cefálico podem refletir diferenças de preenchimento entre o PPI e o PEC. Reforçamos a importância do registro correto e padronizado diretamente no PPI.</p></div></div>
    <div class="alerta verde" style="border-left-color:var(--orange);background:var(--orange-bg);border-color:#f3cba0">
      <div class="alerta-icon">📊</div>
      <div><h4 style="color:var(--orange)">Perímetro Braquial — ${fmt(d.braquialN)} registros</h4>
      <p>⚠️ O PEC <strong>não possui este campo</strong>. O PPI é o único sistema capaz de capturar o perímetro braquial, dado essencial para identificação precoce de desnutrição aguda.</p></div>
    </div>
    ${iaNote(n.notas?.nutricao)}
  </div>
  ${pageFooter}
</div>

<!-- EDUCAÇÃO + VACINAÇÃO -->
<div class="page">${topbar(d)}
  ${sec('7', C.green, 'Educação', 'Educação e Matrícula Escolar', 'Crianças de 0 a 6 anos · rede pública apenas')}
  <div class="section-body">
    <div class="alerta amarelo"><div class="alerta-icon">🏫</div><div><h4>Limitação dos dados de matrícula</h4><p>A plataforma PPI integra apenas dados de matrícula da rede pública de ensino. Crianças matriculadas em instituições privadas não são contabilizadas, o que pode subestimar as taxas reais de cobertura.</p></div></div>
    <div class="stat-grid cols-2" style="margin-top:14px">
      <div class="stat-card"><label>Crianças matriculadas (rede pública)</label><div class="value">${fmt(d.matriculados)}</div><div class="sub">${pct(d.pctMatriculados)} do total · Urbana: ${fmt(d.matUrbana)} · Rural: ${fmt(d.matRural)}</div><span class="trend up">✓ Cobertura</span></div>
      <div class="stat-card c-orange"><label>Crianças NÃO matriculadas</label><div class="value">${fmt(d.naoMatriculados)}</div><div class="sub">${pct(d.pctNaoMatriculados)} do total · Urbana: ${fmt(d.naoUrbana)} · Rural: ${fmt(d.naoRural)}</div><span class="trend down">⚠ Atenção</span></div>
    </div>
    <p class="subsection-title" style="margin-top:20px">Avaliações pela equipe de educação</p>
    <div class="table-wrap"><table><thead><tr><th>Indicador BNCC</th><th>Crianças avaliadas</th><th>Com encaminhamento</th><th>Status</th></tr></thead><tbody>${bnccRows}</tbody></table></div>
    <div class="note">📚 As avaliações seguem os descritores da Base Nacional Comum Curricular (BNCC), com encaminhamentos recomendados pelos professores responsáveis.</div>
    ${iaNote(n.notas?.educacao)}
  </div>
  ${pageFooter}
</div>

<div class="page">${topbar(d)}
  ${sec('9', C.teal, 'Imunização', 'Cobertura Vacinal', 'Crianças de 0 a 6 anos · calendário básico nacional')}
  <div class="section-body">
    <div class="vacina-grid">${vacCards}</div>
    <div class="note">📊 A cobertura vacinal é um índice (pode exceder 100% por captação de doses de não residentes).<br><strong>Fonte:</strong> Rede Nacional de Dados em Saúde — RNDS / SI-PNI</div>
    ${iaNote(n.notas?.vacinal)}
  </div>
  ${pageFooter}
</div>

<!-- SOCIOECONÔMICO -->
<div class="page">${topbar(d)}
  ${sec('10', C.orange, 'Assistência Social', 'Dados Socioeconômicos das Famílias', 'Estrutura familiar, renda, benefícios sociais e vulnerabilidade')}
  <div class="section-body">
    <div class="stat-grid cols-3">
      <div class="stat-card"><label>Crianças em famílias monoparentais</label><div class="value">${fmt(d.monoTotal)}</div></div>
      <div class="stat-card c-navy"><label>Famílias avaliadas (Assist. Social)</label><div class="value">${fmt(d.assistTotal)}</div></div>
      <div class="stat-card"><label>Famílias com benefício social</label><div class="value">${fmt(d.bolsaFamilia)}</div></div>
    </div>
    ${d.renda.length ? `<p class="subsection-title">Famílias por faixa de renda per capita</p><div class="bar-chart">${rendaBars}</div>` : ''}
    ${d.beneficios.length ? `<p class="subsection-title">Principais benefícios sociais acessados</p><div class="bar-chart">${benefBars}</div>` : ''}
    ${iaNote(n.notas?.socioeconomico)}
  </div>
  ${pageFooter}
</div>

<!-- SEGURANÇA ALIMENTAR (EBIA) -->
<div class="page">${topbar(d)}
  ${sec('11', '#c0392b', 'Prioridade Máxima', 'Segurança Alimentar', 'Escala EBIA · percepção das famílias nos últimos 3 meses')}
  <div class="section-body">
    ${insegLegend}
    ${insegBlock || '<div class="note">Sem respostas registradas para as perguntas de segurança alimentar.</div>'}
    <div class="alerta-critico" style="margin-top:8px">
      <div class="alerta-critico-header"><div class="icon">🚨</div><div><h3>ALERTA: Insegurança Alimentar</h3><p class="sub">Indicador de altíssima prioridade para política pública</p></div></div>
      <div class="alerta-critico-grid">
        <div class="alerta-num-box"><div class="big">${fmt(isq[0]?.sim)}</div><div class="lbl">Famílias ficaram sem<br>dinheiro para comida</div></div>
        <div class="alerta-num-box"><div class="big">${fmt(isq[1]?.sim)}</div><div class="lbl">Reduziram a variedade<br>de alimentos</div></div>
        <div class="alerta-num-box"><div class="big">${pct(isq[0]?.pctSim)}</div><div class="lbl">Das famílias relatam<br>insegurança alimentar</div></div>
      </div>
    </div>
    ${iaNote(n.notas?.insegurancaAlimentar)}
  </div>
  ${pageFooter}
</div>

<!-- INSIGHTS + CARTA -->
<div class="page">${topbar(d)}
  ${sec('13', C.gold, 'Inteligência', 'Orientações e Insights (Gerados por IA)', `Recomendações estratégicas com base nos dados ${isEst ? 'do estado' : 'do município'}`)}
  <div class="section-body">${insightCards}</div>
  ${pageFooter}
</div>

<div class="page">${topbar(d)}
  ${sec('14', C.green, 'Compromisso', `Carta do Pactos ${isEst ? 'ao Estado' : 'ao Município'}`, 'Reconhecimento e recomendações para gestores locais')}
  <div class="section-body">
    <div class="carta"><div class="carta-accent"></div>
      <h3>Carta de Recomendações — ${esc(isEst ? 'Estado do Piauí' : 'Município de ' + d.municipio)}</h3>
      <p class="sub-carta">Do Pactos pelas Crianças · Governo do Estado do Piauí</p>
      <ul class="carta-lista">${cartaLis}</ul>
      <div class="carta-assinatura"><div class="avatar">IF</div><div><strong>Isabel Fonteles</strong><span>Primeira-Dama do Estado do Piauí · Coordenadora do Pactos pelas Crianças</span></div></div>
    </div>
    <div class="fontes-box"><h4>Fontes Consolidadas do Relatório</h4><ul>
      <li><strong>Cadastros de crianças e gestantes</strong> Plataforma PPI — Piauí Primeira Infância</li>
      <li><strong>Mortalidade materna e infantil</strong> Sistema de Informação sobre Mortalidade — SIM (DATASUS / MS)</li>
      <li><strong>Cobertura vacinal</strong> Rede Nacional de Dados em Saúde — RNDS / SI-PNI</li>
      <li><strong>Matrícula escolar (rede pública)</strong> Plataforma PPI / SEDUC</li>
      <li><strong>Dados socioeconômicos</strong> CadÚnico / MDS / IBGE</li>
    </ul></div>
  </div>
  <div class="brand-strip"></div>
  ${pageFooter}
</div>

</body></html>`
}
