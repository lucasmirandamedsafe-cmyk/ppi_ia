/**
 * Agregação do RELATÓRIO DE EDUCAÇÃO (primeira infância — rede pública PPI).
 *
 * Reúne as 5 seções do relatório num único objeto `EducacaoReportData`,
 * consumido tanto pelo /api/gerar-relatorio-educacao (PDF/HTML) quanto pelo
 * /api/gerar-pptx-educacao (PPTX). Segue o mesmo padrão de reportData.ts:
 * coleta paralela dos endpoints internos + apontamentos gerados por IA.
 *
 * SEÇÕES:
 *   1. criancas06   → /api/educacao-metrics (total + faixa etária via MySQL)
 *   2. matricula    → /api/educacao-metrics (matrícula, creche, pré, zona/cor/etapa)
 *   3. frequencia   → /api/educacao-frequencia-metrics (NOVO — por série + por trimestre)
 *   4. avaliacoes   → /api/avaliacoes-bncc-metrics (BNCC por idade + especialidade)
 *   5. ppaic        → /api/ppaic-leitura-metrics (avaliação de leitura)
 *
 * Os APONTAMENTOS são textos analíticos editáveis com sugestões de melhoria de
 * políticas públicas. NUNCA rotular como gerado por IA em nenhum ponto visível.
 */

import OpenAI from 'openai'
import { queryMySQL } from '@/lib/mysql'
import { parseLocation, cityFilter, type LocationFilter } from '@/lib/locationFilter'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyObj = Record<string, any>
const num = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v))

/* ═══════════════════════════════════════════════════════════════════════════
   CONTRATO DE DADOS — fonte da verdade (importado por PDF/PPTX)
   ═══════════════════════════════════════════════════════════════════════════ */

export interface MatriculaBreakdownRow {
  key: string
  sim: number
  nao: number
  total: number
  pctSim: number
  pctNao: number
}

export interface FrequenciaPorSerie {
  unidade: string
  serie: string
  matriculadas: number
  alunosComFreq: number
  registros: number
  freqPct: number
}

export interface FrequenciaPorUnidade {
  unidade: string
  matriculadas: number
  alunosComFreq: number
  registros: number
  freqPct: number
}

export interface FrequenciaPorTrimestre {
  trimestre: string
  ano: number
  freqPct: number
  registros: number
}

export interface AvaliacaoPorIdade {
  idade: number
  social: number
  pctSocial: number
  saude: number
  pctSaude: number
}

export interface AvaliacaoPorEspecialidade {
  especialidade: string
  total: number
  pct: number
  tipo: 'social' | 'saude'
}

export interface PpaicResposta {
  sigla: string
  questao: string
  sim: number
  nao: number
  pctSim: number
  pctNao: number
}

export interface EducacaoApontamentos {
  criancas: string
  matricula: string
  frequencia: string
  avaliacoes: string
  ppaic: string
}

export interface EducacaoInsight {
  titulo: string
  texto: string
}

/** Carta de recomendação final (mesmo espírito da carta do relatório IA). */
export interface EducacaoCarta {
  bullets: string[]
  insights: EducacaoInsight[]
}

export interface EducacaoReportData {
  municipio: string
  escopo: 'municipal' | 'estadual'
  mesAno: string
  dataGeracao: string

  criancas06: {
    total: number
    faixa: { f03: number; f45: number; f6: number }
  }

  matricula: {
    total: number
    pctMatriculados: number
    semMatricula: number
    pctSemMatricula: number
    creche: number
    pctCreche: number
    preEscola: number
    pctPreEscola: number
    porZona: MatriculaBreakdownRow[]
    porCor: MatriculaBreakdownRow[]
    porEtapa: MatriculaBreakdownRow[]
  }

  frequencia: {
    geralPct: number
    porSerie: FrequenciaPorSerie[]
    porUnidade: FrequenciaPorUnidade[]
    porTrimestre: FrequenciaPorTrimestre[]
  }

  avaliacoes: {
    totalBncc: number
    porIdade: AvaliacaoPorIdade[]
    porEspecialidade: AvaliacaoPorEspecialidade[]
  }

  ppaic: {
    elegiveis: number
    avaliados: number
    pctAvaliados: number
    respostas: PpaicResposta[]
  }

  apontamentos: EducacaoApontamentos
  carta: EducacaoCarta
}

/* ── faixa etária 0-3 / 4-5 / 6 (DISTINCT cpf) — igual ao reportData ───────── */
const sqlFaixa = (loc: LocationFilter) => `
  SELECT
    SUM(CASE WHEN idade < 4 THEN 1 ELSE 0 END)              AS f03,
    SUM(CASE WHEN idade BETWEEN 4 AND 5 THEN 1 ELSE 0 END)  AS f45,
    SUM(CASE WHEN idade = 6 THEN 1 ELSE 0 END)              AS f6
  FROM (
    SELECT u.cpf, MAX(TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE())) AS idade
    FROM usuario u
    JOIN end_bairro b ON b.id = u.end_bairro_id
    WHERE u.excluido = 0 AND u.perfil_id IN (5,9) AND b.end_cidade_id <> 283
      ${cityFilter(loc, 'b.end_cidade_id')}
      AND u.nome IS NOT NULL AND u.nome <> '' AND u.data_nascimento IS NOT NULL
      AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
    GROUP BY u.cpf
  ) t
`

const mapBreakdown = (arr: AnyObj[]): MatriculaBreakdownRow[] =>
  (arr ?? []).map(r => ({
    key: String(r.key),
    sim: num(r.sim), nao: num(r.nao), total: num(r.total),
    pctSim: num(r.pctSim), pctNao: num(r.pctNao),
  }))

/** Reúne as 5 seções do relatório de educação + apontamentos. */
export async function aggregateEducacaoReport(req: Request): Promise<EducacaoReportData> {
  const loc = parseLocation(req)
  const origin = new URL(req.url).origin
  const qs = new URL(req.url).searchParams.toString()
  const q = qs ? `?${qs}` : ''

  const j = async (path: string): Promise<AnyObj> => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await fetch(`${origin}${path}`, { cache: 'no-store' })
        if (r.ok) return await r.json()
        console.error(`[reportEducacaoData] ${path} → HTTP ${r.status} (tentativa ${attempt})`)
      } catch (e) {
        console.error(`[reportEducacaoData] ${path} falhou (tentativa ${attempt}):`, e)
      }
    }
    return {}
  }

  /* nome da cidade + território (mesmo padrão de reportData) */
  const filtros = await j('/api/filtros')
  const cidadeObj = loc.cidade ? (filtros.cidades ?? []).find((c: AnyObj) => c.id === loc.cidade) : undefined
  const cidadeNome: string | undefined = cidadeObj?.nome
  const escopo: 'municipal' | 'estadual' = cidadeNome ? 'municipal' : 'estadual'
  const municipio = cidadeNome ?? 'Piauí (Estado)'

  /* coleta paralela das 5 seções */
  const [edu, freq, aval, ppaic, faixaRows] = await Promise.all([
    j(`/api/educacao-metrics${q}`),
    j(`/api/educacao-frequencia-metrics${q}`),
    j(`/api/avaliacoes-bncc-metrics${q}`),
    j(`/api/ppaic-leitura-metrics${q}`),
    queryMySQL<{ f03: number; f45: number; f6: number }>(sqlFaixa(loc)),
  ])

  const f = faixaRows[0] ?? { f03: 0, f45: 0, f6: 0 }

  const now = new Date()
  const mesAno = `${cap(MESES[now.getMonth()])}/${now.getFullYear()}`
  const dataGeracao = now.toLocaleDateString('pt-BR')

  const data: Omit<EducacaoReportData, 'apontamentos' | 'carta'> = {
    municipio, escopo, mesAno, dataGeracao,

    criancas06: {
      total: num(edu.total),
      faixa: { f03: num(f.f03), f45: num(f.f45), f6: num(f.f6) },
    },

    matricula: {
      total: num(edu.matriculados),
      pctMatriculados: num(edu.pctMatriculados),
      semMatricula: num(edu.semMatricula),
      pctSemMatricula: num(edu.pctSemMatricula),
      creche: num(edu.creche),
      pctCreche: num(edu.pctCreche),
      preEscola: num(edu.preEscola),
      pctPreEscola: num(edu.pctPreEscola),
      porZona: mapBreakdown(edu.matriculaZona),
      porCor: mapBreakdown(edu.matriculaCor),
      porEtapa: mapBreakdown(edu.matriculaEtapa),
    },

    frequencia: {
      geralPct: num(freq.geralPct),
      porSerie: (freq.porSerie ?? []).map((r: AnyObj) => ({
        unidade: String(r.unidade ?? ''),
        serie: String(r.serie ?? ''),
        matriculadas: num(r.matriculadas),
        alunosComFreq: num(r.alunosComFreq),
        registros: num(r.registros),
        freqPct: num(r.freqPct),
      })),
      porUnidade: (freq.porUnidade ?? []).map((r: AnyObj) => ({
        unidade: String(r.unidade ?? ''),
        matriculadas: num(r.matriculadas),
        alunosComFreq: num(r.alunosComFreq),
        registros: num(r.registros),
        freqPct: num(r.freqPct),
      })),
      porTrimestre: (freq.porTrimestre ?? []).map((r: AnyObj) => ({
        trimestre: String(r.trimestre ?? ''),
        ano: num(r.ano),
        freqPct: num(r.freqPct),
        registros: num(r.registros),
      })),
    },

    avaliacoes: {
      totalBncc: num(aval.totalBncc),
      porIdade: (aval.porIdade ?? []).map((r: AnyObj) => ({
        idade: num(r.idade),
        social: num(r.social), pctSocial: num(r.pctSocial),
        saude: num(r.saude), pctSaude: num(r.pctSaude),
      })),
      porEspecialidade: (aval.porEspecialidade ?? []).map((r: AnyObj) => ({
        especialidade: String(r.especialidade ?? ''),
        total: num(r.total),
        pct: num(r.pct),
        tipo: (r.tipo === 'social' ? 'social' : 'saude') as 'social' | 'saude',
      })),
    },

    ppaic: {
      elegiveis: num(ppaic.elegiveis),
      avaliados: num(ppaic.avaliados),
      pctAvaliados: num(ppaic.pctAvaliados),
      respostas: (ppaic.respostas ?? []).map((r: AnyObj) => ({
        sigla: String(r.sigla ?? ''),
        questao: String(r.questao ?? ''),
        sim: num(r.sim), nao: num(r.nao),
        pctSim: num(r.pctSim), pctNao: num(r.pctNao),
      })),
    },
  }

  const [apontamentos, carta] = await Promise.all([
    gerarApontamentos(data),
    gerarCarta(data),
  ])
  return { ...data, apontamentos, carta }
}

/* ═══════════════════════════════════════════════════════════════════════════
   APONTAMENTOS — análise textual editável por seção (mesmo padrão de gerarNarrativa)
   Nunca rotular como gerado por IA.
   ═══════════════════════════════════════════════════════════════════════════ */

export async function gerarApontamentos(
  d: Omit<EducacaoReportData, 'apontamentos' | 'carta'>,
): Promise<EducacaoApontamentos> {
  const estadual = d.escopo === 'estadual'
  const ENT = estadual ? 'estado do Piauí' : 'município'
  const ENT_ART = estadual ? 'do estado' : 'do município'

  const resumo = {
    escopo: d.escopo,
    local: d.municipio,
    criancas_0_6: { total: d.criancas06.total, faixa: d.criancas06.faixa },
    matricula: {
      matriculados: d.matricula.total, pct_matriculados: d.matricula.pctMatriculados,
      sem_matricula: d.matricula.semMatricula, pct_sem_matricula: d.matricula.pctSemMatricula,
      creche: d.matricula.creche, pct_creche: d.matricula.pctCreche,
      pre_escola: d.matricula.preEscola, pct_pre_escola: d.matricula.pctPreEscola,
      por_zona: d.matricula.porZona.map(r => ({ zona: r.key, sim: r.sim, nao: r.nao, pct_sim: r.pctSim })),
      por_etapa: d.matricula.porEtapa.map(r => ({ etapa: r.key, sim: r.sim, nao: r.nao, pct_sim: r.pctSim })),
    },
    frequencia: {
      geral_pct: d.frequencia.geralPct,
      por_trimestre: d.frequencia.porTrimestre.map(r => ({ trimestre: r.trimestre, ano: r.ano, freq_pct: r.freqPct, registros: r.registros })),
      series_menor_frequencia: [...d.frequencia.porSerie].sort((a, b) => a.freqPct - b.freqPct).slice(0, 5)
        .map(r => ({ unidade: r.unidade, serie: r.serie, freq_pct: r.freqPct, matriculadas: r.matriculadas })),
    },
    avaliacoes_bncc: {
      total_avaliados: d.avaliacoes.totalBncc,
      por_idade: d.avaliacoes.porIdade.map(r => ({ idade: r.idade, social: r.social, pct_social: r.pctSocial, saude: r.saude, pct_saude: r.pctSaude })),
      por_especialidade: d.avaliacoes.porEspecialidade.map(r => ({ especialidade: r.especialidade, total: r.total, pct: r.pct, tipo: r.tipo })),
    },
    ppaic_leitura: {
      elegiveis: d.ppaic.elegiveis, avaliados: d.ppaic.avaliados, pct_avaliados: d.ppaic.pctAvaliados,
      respostas: d.ppaic.respostas.map(r => ({ sigla: r.sigla, questao: r.questao, pct_sim: r.pctSim, pct_nao: r.pctNao })),
    },
  }

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de educação e primeira infância do programa "Pacto pelas Crianças" do Governo do Piauí.
Receberá os DADOS REAIS de educação de ${estadual ? 'todo o estado do Piauí (consolidado dos municípios)' : 'um município'} (cadastros PPI da rede pública).
Sua tarefa é produzir APONTAMENTOS analíticos por seção — texto corrido, com leitura dos números e SUGESTÕES CONCRETAS de melhoria de políticas públicas de educação.

ESCOPO — REGRA OBRIGATÓRIA:
- Este relatório é ${estadual ? 'ESTADUAL: refere-se ao ESTADO DO PIAUÍ. SEMPRE escreva "o estado" ou "o Piauí". NUNCA use a palavra "município".' : 'MUNICIPAL: refere-se a um único município. Use "o município".'}
- Ao nomear o recorte, use "${ENT}".

TOM E ESTILO:
- Escreva em tom técnico, construtivo e propositivo, reconhecendo o esforço ${ENT_ART} e oferecendo caminhos de melhoria.
- Prefira "oportunidade de melhoria" a "problema"; "fortalecer" a "corrigir". Sem alarmismo.
- Cada apontamento deve ter de 2 a 4 frases: (1) leitura objetiva dos dados da seção; (2) sugestão(ões) prática(s) de política pública.
- Dados de matrícula/frequência refletem apenas a rede pública integrada ao PPI; crianças sem registro podem estar em rede privada ou plataformas não integradas — não conclua que estão fora da escola.

REGRAS DOS DADOS:
- NUNCA invente números; use SOMENTE os dados fornecidos. Se um dado for ausente/zero, não force conclusões.
- Considere o PORTE do local: número pequeno pode representar % alto e vice-versa.

Retorne SOMENTE JSON no formato (cada valor uma string de 2 a 4 frases):
{
  "criancas": "Análise das crianças de 0-6 anos cadastradas (total e faixas etárias) + sugestão de política pública.",
  "matricula": "Análise da matrícula (creche, pré-escola, zona, etapa, não matriculados) + sugestão de política pública.",
  "frequencia": "Análise da frequência escolar (geral, por trimestre, séries com menor frequência) + sugestão de política pública.",
  "avaliacoes": "Análise das avaliações BNCC (encaminhamentos de saúde e assistência por idade/especialidade) + sugestão de política pública.",
  "ppaic": "Análise do PPAIC / avaliação de leitura (cobertura de avaliados e desempenho nas habilidades) + sugestão de política pública."
}`,
        },
        { role: 'user', content: `DADOS:\n${JSON.stringify(resumo)}` },
      ],
    })
    const r = JSON.parse(resp.choices[0].message.content!) as Record<string, unknown>
    const pick = (k: keyof EducacaoApontamentos) => (typeof r[k] === 'string' ? (r[k] as string).trim() : '')
    const out: EducacaoApontamentos = {
      criancas: pick('criancas'),
      matricula: pick('matricula'),
      frequencia: pick('frequencia'),
      avaliacoes: pick('avaliacoes'),
      ppaic: pick('ppaic'),
    }
    if (Object.values(out).some(v => v)) return { ...fallbackApontamentos(d), ...pruneEmpty(out) }
  } catch (err) {
    console.error('[reportEducacaoData] apontamentos falharam:', err)
  }
  return fallbackApontamentos(d)
}

function pruneEmpty(o: EducacaoApontamentos): Partial<EducacaoApontamentos> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Partial<EducacaoApontamentos>
}

/* Fallback determinístico se a IA estiver indisponível — mesmo tom, sem números inventados. */
function fallbackApontamentos(d: Omit<EducacaoReportData, 'apontamentos' | 'carta'>): EducacaoApontamentos {
  const ENT_ART = d.escopo === 'estadual' ? 'do estado' : 'do município'
  return {
    criancas: `O cadastro das crianças de 0 a 6 anos ${ENT_ART} na plataforma PPI é a base para o planejamento da primeira infância. Recomenda-se manter a busca ativa junto às equipes de saúde e assistência para ampliar a cobertura e garantir que nenhuma criança fique sem acompanhamento.`,
    matricula: `Os dados de matrícula refletem a rede pública integrada ao PPI, com destaque para a distribuição entre creche e pré-escola. Sugere-se articular com a secretaria de educação a ampliação de vagas em creche e a verificação da situação das crianças sem registro, considerando também a rede privada.`,
    frequencia: `A frequência escolar registrada indica o grau de participação das crianças nas atividades. Recomenda-se monitorar as unidades de ensino com menor frequência e fortalecer estratégias de busca ativa escolar e apoio às famílias.`,
    avaliacoes: `As avaliações da BNCC apontam encaminhamentos para as áreas de saúde e assistência social. Sugere-se fortalecer a articulação intersetorial para garantir que os encaminhamentos se convertam em atendimentos efetivos.`,
    ppaic: `A avaliação de leitura (PPAIC) oferece um panorama do desenvolvimento das habilidades de alfabetização. Recomenda-se ampliar a cobertura de avaliações e direcionar formação continuada dos professores para as habilidades com maior dificuldade.`,
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   CARTA DE RECOMENDAÇÃO — página final (mesmo espírito da carta do relatório IA)
   Texto editável, com bullets de orientação e insights. Nunca rotular como IA.
   ═══════════════════════════════════════════════════════════════════════════ */
export async function gerarCarta(
  d: Omit<EducacaoReportData, 'apontamentos' | 'carta'>,
): Promise<EducacaoCarta> {
  const estadual = d.escopo === 'estadual'
  const ENT = estadual ? 'estado do Piauí' : 'município'
  const ENT_ART = estadual ? 'do estado' : 'do município'

  const resumo = {
    escopo: d.escopo,
    local: d.municipio,
    criancas_0_6: d.criancas06.total,
    matricula: { matriculados: d.matricula.total, pct: d.matricula.pctMatriculados, sem_matricula: d.matricula.semMatricula, creche_pct: d.matricula.pctCreche, pre_pct: d.matricula.pctPreEscola },
    frequencia_geral_pct: d.frequencia.geralPct,
    unidades_menor_frequencia: [...d.frequencia.porUnidade].sort((a, b) => a.freqPct - b.freqPct).slice(0, 5).map(u => ({ unidade: u.unidade, freq_pct: u.freqPct })),
    avaliacoes_bncc: d.avaliacoes.totalBncc,
    ppaic: { avaliados: d.ppaic.avaliados, elegiveis: d.ppaic.elegiveis, pct: d.ppaic.pctAvaliados },
  }

  try {
    const resp = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Você é um analista sênior de educação e primeira infância do programa "Pacto pelas Crianças" do Governo do Piauí.
Receberá os DADOS REAIS de educação de ${estadual ? 'todo o estado do Piauí (consolidado dos municípios)' : 'um município'}.
Sua tarefa é redigir uma CARTA DE RECOMENDAÇÃO final, em tom acolhedor, técnico e propositivo — reconhecendo o esforço ${ENT_ART} e orientando caminhos concretos de fortalecimento das políticas públicas de educação da primeira infância.

ESCOPO — REGRA OBRIGATÓRIA:
- ${estadual ? 'ESTADUAL: refere-se ao ESTADO DO PIAUÍ. SEMPRE escreva "o estado" ou "o Piauí". NUNCA use a palavra "município".' : 'MUNICIPAL: refere-se a um único município. Use "o município".'}
- Ao nomear o recorte, use "${ENT}".

TOM E ESTILO:
- Comece reconhecendo o que já foi construído; depois oriente com gentileza. Sem alarmismo, sem julgamento.
- Baseie-se SOMENTE nos dados fornecidos; nunca invente números. Considere o porte do local.
- Dados de matrícula/frequência refletem apenas a rede pública integrada ao PPI.

Retorne SOMENTE JSON no formato:
{
  "bullets": [
    "1 frase reconhecendo com calor o esforço ${ENT_ART} na educação da primeira infância (cite algo real dos dados).",
    "1 frase de orientação sobre matrícula/creche/pré-escola.",
    "1 frase de orientação sobre frequência escolar (busca ativa nas unidades com menor frequência).",
    "1 frase de orientação sobre avaliações (BNCC) e leitura (PPAIC)."
  ],
  "insights": [
    {"titulo": "título curto e positivo", "texto": "2-3 frases com orientação concreta de política pública"},
    {"titulo": "...", "texto": "..."},
    {"titulo": "...", "texto": "..."}
  ]
}`,
        },
        { role: 'user', content: `DADOS:\n${JSON.stringify(resumo)}` },
      ],
    })
    const r = JSON.parse(resp.choices[0].message.content!) as AnyObj
    const bullets = Array.isArray(r.bullets) ? r.bullets.map(String).filter(Boolean).slice(0, 4) : []
    const insights = Array.isArray(r.insights)
      ? r.insights.map((i: AnyObj) => ({ titulo: String(i?.titulo ?? '').trim(), texto: String(i?.texto ?? '').trim() })).filter((i: EducacaoInsight) => i.titulo || i.texto).slice(0, 3)
      : []
    if (bullets.length && insights.length) return { bullets, insights }
  } catch (err) {
    console.error('[reportEducacaoData] carta falhou:', err)
  }
  return fallbackCarta(d)
}

/* Fallback determinístico da carta — mesmo tom, sem números inventados. */
function fallbackCarta(d: Omit<EducacaoReportData, 'apontamentos' | 'carta'>): EducacaoCarta {
  const estadual = d.escopo === 'estadual'
  const ENT_ART = estadual ? 'do estado' : 'do município'
  return {
    bullets: [
      `Reconhecemos e valorizamos o esforço ${ENT_ART} no cadastro e acompanhamento das crianças da primeira infância na rede pública integrada ao PPI.`,
      `Na matrícula, seguimos juntos na ampliação de vagas em creche e pré-escola e na verificação das crianças ainda sem registro, considerando também a rede privada.`,
      `Na frequência, recomendamos fortalecer a busca ativa escolar nas unidades de ensino com menor participação e o apoio às famílias.`,
      `Nas avaliações da BNCC e na alfabetização (PPAIC), incentivamos ampliar a cobertura das avaliações e a formação continuada dos professores.`,
    ],
    insights: [
      { titulo: 'Fortalecer o registro no PPI', texto: 'Manter a plataforma atualizada pelas equipes de educação amplia a precisão dos dados e garante que nenhuma criança fique fora do acompanhamento da primeira infância.' },
      { titulo: 'Busca ativa escolar', texto: 'Priorizar as unidades de ensino com menor frequência com estratégias de busca ativa e apoio às famílias contribui para a permanência e o desenvolvimento das crianças.' },
      { titulo: 'Rede intersetorial integrada', texto: 'A articulação entre educação, saúde e assistência social assegura que os encaminhamentos das avaliações se convertam em atendimentos efetivos.' },
    ],
  }
}
