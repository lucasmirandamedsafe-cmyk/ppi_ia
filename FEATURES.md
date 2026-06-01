# PPi.ai — Funcionalidades Implementadas

Plataforma de análise de saúde pública do Piauí com IA, voltada para análise de dados de nascimentos, mortalidade e cobertura vacinal de 225 municípios (2022–2026).

---

## Arquitetura Geral

- **Stack**: Next.js (App Router), TypeScript, Tailwind CSS, Recharts, OpenAI GPT-4o, PostgreSQL (via postgres.js), Supabase (Auth + Dashboard)
- **Pipeline de análise (3 fases)**:
  1. Pergunta em português → SQL gerado pelo modelo
  2. SQL executado no PostgreSQL com auto-retry em caso de erro
  3. Dados retornados → modelo gera resposta, insights e configuração de gráficos

---

## 1. Autenticação

**Arquivo:** `src/components/AuthPage.tsx`

- Login e cadastro via Supabase Auth
- Alternância entre os modos na mesma tela
- Tratamento de erros com mensagens em português
- Sessão persistida automaticamente
- Logo do Piauí Primeira Infância na tela de login

---

## 2. Chat — Análise por Pergunta

**Arquivos:** `src/app/app-client.tsx`, `src/app/api/analyze/route.ts`, `src/components/AnalysisResult.tsx`

### Entrada
- Campo de texto com suporte a Enter para envio
- Exemplos clicáveis na tela vazia para onboarding

### Processamento (API `/api/analyze`)
- Geração de SQL a partir de linguagem natural em português
- Suporte a múltiplas queries por resposta (máx. 2)
- Auto-correção de SQL: se a query falhar, o modelo tenta corrigir e reexecutar
- Regras específicas para o schema do banco (cobertura vacinal, mortalidade, nascimentos)

### Resultado exibido
- **Resposta direta** com números específicos
- **Gráficos interativos** (ver seção Visualizações)
- **Insights** numerados com contexto epidemiológico
- **SQL gerado** expansível para auditoria
- **Tabela de dados brutos** paginada (50 linhas visíveis)
- **Sugestões de follow-up** clicáveis para continuar a análise

### Histórico
- Perguntas anteriores listadas na sidebar durante a sessão

---

## 3. Visualizações — Gráficos Interativos

**Arquivos:** `src/components/DataChart.tsx`, `src/components/ChartWrapper.tsx`

### Tipos de gráfico suportados
| Tipo | Uso |
|------|-----|
| `bar` | Comparação entre categorias (≤15 itens) |
| `bar_horizontal` | Rankings com nomes longos (≤15 itens) |
| `line` | Série temporal com uma métrica |
| `multiline` | Série temporal com múltiplas métricas |
| `area` | Tendência / acumulado no tempo |
| `pie` | Composição proporcional (≤8 fatias) |
| `scatter` | Correlação entre dois valores numéricos |
| `composed` | Barra + linha para duas métricas distintas em série temporal |

### Comportamentos automáticos
- **Auto-pivot long→wide**: datasets com (ano, mes, total) são pivotados automaticamente criando uma linha por série
- **Auto-split por coluna categórica**: se o dataset contém vacinas, categorias etc., o sistema cria um gráfico separado por grupo — exceto colunas de data (mes, ano)
- **Linha contínua para séries mensais**: queries do tipo `(periodo, total)` geram uma linha com 48+ pontos e ticks rotacionados
- **Muitos pontos**: quando há >14 pontos em line/area/multiline, dots são ocultados e ticks espaçados automaticamente
- **Tooltip** exibe apenas valores numéricos formatados (sem nome da coluna)

### Filtros interativos (painel lateral)
- Filtro por **Período** (ano, mês) — sempre exibido primeiro
- Filtro por **categoria** (município, vacina, grupo etário etc.)
- Contador de registros filtrados vs. total
- Botão "Limpar" para resetar filtros
- Filtros persistem dentro do componente

### Controle de quantidade
- Input numérico livre "top N de X" para bar/bar_horizontal
- Oculto automaticamente para gráficos temporais (line/area/multiline)

### Botão Salvar no Dashboard
- Salva título, configuração e dados filtrados para o Dashboard

---

## 4. Dashboard (BI Pessoal)

**Arquivos:** `src/components/DashboardView.tsx`, `src/components/DashboardCard.tsx`, `src/lib/dashboard.ts`

- Grid responsivo (1 → 2 → 3 colunas)
- Gráficos salvos pelo usuário no chat
- Persistência via Supabase (`dashboard_charts`) com RLS por usuário
- Cada card exibe: título, data, gráfico completo com filtros, insights colapsáveis
- Delete com confirmação dupla
- Estado vazio com link para o Chat
- Carregamento na autenticação, sem re-fetch ao trocar de aba

---

## 5. Relatórios — Builder Multi-Consulta

**Arquivos:** `src/components/ReportBuilder.tsx`, `src/components/ReportItemCard.tsx`, `src/app/api/report-analysis/route.ts`

### Fluxo
1. Usuário descreve uma análise no campo de input
2. Clica em **Adicionar** → query executada via `/api/analyze`
3. Item carregado: exibe resposta, gráfico e insights
4. Usuário repete para adicionar múltiplos itens
5. Com ≥2 itens prontos, botão **Gerar Análise** fica disponível

### Análise Cruzada (`/api/report-analysis`)
- Envia todos os datasets para o modelo analisar em conjunto
- Retorna:
  - **Síntese** — parágrafo conectando todos os dados
  - **Principais Achados** — 3 a 5 achados com números específicos
  - **Recomendações** — 2 a 3 recomendações baseadas nos dados
- Opção de regenerar a análise

### Regras analíticas aplicadas
- Contexto de **porte do município** (pequeno <10k / médio / grande >100k)
- **Comparações temporais válidas** apenas entre o mesmo mês em anos diferentes ou totais anuais — nunca meses aleatórios de anos diferentes
- Padrões regionais (capital vs interior, sul vs norte do Piauí)
- Dados completos enviados ao modelo (top 25 + bottom 15 + estatísticas do dataset inteiro)

---

## 6. Exportação PDF

**Arquivo:** `src/components/ReportPDFModal.tsx`

- Disponível após "Gerar Análise" no módulo de Relatórios
- Modal com checkboxes para selecionar o que incluir:
  - **Análise Geral**: Síntese / Principais Achados / Recomendações (independentes)
  - **Por item**: incluir/excluir cada item, e dentro de cada um: Gráfico e Insights
- Geração client-side com `jsPDF` + `html2canvas`
- Capa com logo do Piauí Primeira Infância, título e data
- Download automático como `relatorio-saude-YYYY-MM-DD.pdf`

---

## 7. Navegação — Sidebar

**Arquivo:** `src/components/Sidebar.tsx`

- Logo do Piauí Primeira Infância no topo
- **3 abas**: Chat · Dashboard · Relatório
- Badge numérico em Dashboard (gráficos salvos) e Relatório (itens prontos)
- Histórico de perguntas da sessão atual (aba Chat)
- Botão "Limpar conversa"
- Informações do banco: contagem de registros por tabela
- Avatar do usuário com iniciais, e-mail e botão de logout

---

## 8. Qualidade dos Dados e Prompts

### SQL gerado
- Regras para colunas com espaços/parênteses (aspas duplas obrigatórias)
- Ordenação cronológica de meses via CASE
- `ROUND()` obrigatório em qualquer métrica calculada
- Limite de municípios com CTE `top_munic` para queries multi-dimensionais
- Coluna `periodo` ("Jan/22") gerada automaticamente para séries mensais multi-anuais
- Agregação por SUM quando usuário pede "todos os municípios" (sem linha por município)

### Insights
- Cobertura vacinal: índice de registros, nunca percentual
- Valores >100 = supercobertura legítima
- Contexto de porte municipal obrigatório
- Comparações temporais válidas (mesmo mês × anos, ou totais anuais)
- Dataset inteiro considerado via estatísticas (min, max, média) + extremos

---

## Banco de Dados

| Tabela | Conteúdo | Registros |
|--------|----------|-----------|
| `tb_fat_gov_nascidos_vivos` | Nascidos vivos por município, mês e ano | ~10.800 |
| `tb_fat_gov_mortalidade` | Óbitos por município, categoria e grupo etário | ~75.600 |
| `tb_fat_gov_cobertura_vacinal` | Cobertura vacinal por município e vacina | ~14.400 |
| `dashboard_charts` | Gráficos salvos pelos usuários (Supabase) | — |

**Cobertura:** 225 municípios do Piauí · 2022–2026
