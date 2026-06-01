# Contexto do Projeto — PPi.ai (Painel da Primeira Infância)

## O que é

Dashboard Next.js conectado ao banco MySQL `dbprimeirainfancia` (127.0.0.1:3307, user: dev, pass: dev1234).
O painel replica o modelo semântico Power BI localizado em:
`/Users/warneycode/Documents/GitHub/PPi-ai/Medsafe - Primeira Infância (Modelo Semântico) IA/`

**Sempre consulte os arquivos `.tmdl` desse modelo** antes de escrever qualquer SQL — eles contêm os filtros exatos, nomes de colunas, relacionamentos e lógica DAX que devem ser traduzidos para SQL.

---

## Stack

- **Framework**: Next.js App Router (`/src/app/`)
- **Banco**: MySQL via MCP server (`queryMySQL` de `@/lib/mysql`)
- **UI**: Tailwind CSS + Recharts
- **Linguagem**: TypeScript

---

## Estrutura de arquivos relevantes

```
src/
  app/
    api/
      dashboard-metrics/route.ts   ← total crianças 0-6, gestantes, zona, cor/raça
      saude-metrics/route.ts        ← KPIs gestantes (zona, trimestre, risco, consultas...)
      nutricao-metrics/route.ts     ← z-score crianças (peso, estatura, IMC, cefálico, braquial)
      educacao-metrics/route.ts     ← matrícula, frequência, creche, pré-escola, encam. intersetorial
      parentalidade-metrics/route.ts← inseg. alimentar, famílias, monoparental, matrícula
      seguranca-metrics/route.ts    ← CadÚnico, benefício social, ACS, CRAS, área risco, pobreza
  components/
    RelatorioDashboard.tsx          ← componente principal, gerencia abas e estado global
    SaudeView.tsx                   ← aba Saúde (gestantes)
    NutricaoView.tsx                ← aba Nutrição (crianças)
    EducacaoView.tsx                ← aba Educação (crianças)
    ParentalidadeView.tsx           ← aba Parentalidade (crianças + famílias)
    SegurancaView.tsx               ← aba Segurança (famílias)
```

---

## Abas implementadas

| Aba | Status | Componente | API |
|-----|--------|------------|-----|
| **Demografia** | ✅ Completo | `RelatorioDashboard.tsx` | `dashboard-metrics` |
| **Saúde** | ✅ Completo | `SaudeView.tsx` | `saude-metrics` |
| **Nutrição** | ✅ Completo | `NutricaoView.tsx` | `nutricao-metrics` |
| **Educação** | ✅ Completo | `EducacaoView.tsx` | `educacao-metrics` |
| **Parentalidade** | ✅ Completo | `ParentalidadeView.tsx` | `parentalidade-metrics` |
| **Segurança** | ✅ Completo | `SegurancaView.tsx` | `seguranca-metrics` |

---

## Como as abas são renderizadas

Em `RelatorioDashboard.tsx`, todas as views são **sempre montadas** (para preservar cache após o primeiro fetch) e exibidas/ocultadas com `display: none`:

```tsx
<div style={{ display: activeTab === 'saude' ? 'flex' : 'none' }}><SaudeView /></div>
<div style={{ display: activeTab === 'nutricao' ? 'flex' : 'none' }}><NutricaoView totalCriancas={...} /></div>
// ... etc
```

**Nunca use `{activeTab === 'x' && <View />}`** — isso desmonta e remonta o componente a cada troca de aba, refazendo o fetch.

---

## Regras de SQL — filtros base do BI

### Crianças 0-6 (`_USUARIOS_0_6`)
```sql
FROM usuario u
JOIN end_bairro b ON b.id = u.end_bairro_id
WHERE u.excluido = 0
  AND u.perfil_id IN (5, 9)          -- Infância + Membro familiar
  AND b.end_cidade_id <> 283          -- exclui cidade Treinamento
  AND u.nome IS NOT NULL AND u.nome <> ''
  AND UPPER(u.nome) NOT LIKE '%TESTE%'
  AND UPPER(u.nome) NOT LIKE '%CRIANÇA%'
  AND UPPER(u.nome) NOT LIKE '%BRINCADEIRA%'
  AND u.data_nascimento IS NOT NULL
  AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) < 7
```
**Contar com**: `COUNT(DISTINCT u.cpf)`

### Gestantes (`_GESTANTES`)
```sql
FROM usu_gestacao ug
JOIN usuario_has_unidade_saude uhu ON ug.usuario_has_unidade_saude_id = uhu.id
JOIN usuario u ON uhu.usuario_id = u.id
JOIN end_bairro b ON b.id = u.end_bairro_id
WHERE ug.excluido = 0
  AND u.excluido = 0
  AND b.end_cidade_id <> 283
  AND u.nome IS NOT NULL AND u.nome <> ''
  AND u.data_nascimento IS NOT NULL
  AND TIMESTAMPDIFF(YEAR, u.data_nascimento, CURDATE()) > 10
  AND ug.status = 'Em concepção'
  AND FLOOR(DATEDIFF(CURDATE(), ug.data_ultima_menstruacao) / 7) BETWEEN 0 AND 42
```
**Contar com**: `COUNT(DISTINCT ug.usuario_has_unidade_saude_id)`

### Famílias (`_FAMILIAS`)
```sql
FROM usu_familia uf
WHERE uf.excluido = 0
  AND uf.end_bairro_id <> 15955       -- exclui bairro Treinamento
  AND LOWER(uf.nome) NOT LIKE '%teste%'
  AND LOWER(uf.nome) NOT LIKE '%gestant%'
  AND LOWER(uf.nome) NOT LIKE '%criançs%'
```
**Contar com**: `COUNT(DISTINCT uf.nome)`

### Zona Rural
Usar **match exato**: `b.nome = 'ZONA RURAL'` (não LIKE)

### Cor/Raça
```sql
IF(u.cor IS NULL OR u.cor = '' OR UPPER(u.cor) = 'UNDEFINED', 'PARDA', UPPER(u.cor)) AS cor
```

---

## Padrões de performance — IMPORTANTE

### ❌ Nunca usar EXISTS/subquery correlated em SUM(CASE WHEN ...)
```sql
-- LENTO — roda subquery para cada linha da tabela principal
SUM(CASE WHEN EXISTS (SELECT 1 FROM outra_tabela WHERE ...) THEN 1 ELSE 0 END)
```

### ✅ Sempre usar JOIN direto
```sql
-- RÁPIDO — join materializado
JOIN outra_tabela t ON t.usuario_id = u.id AND t.excluido = 0
```

### ✅ Para múltiplos KPIs da mesma fonte, agregar em uma query
```sql
-- Agregar por família/usuário primeiro, depois contar no nível certo
SELECT SUM(has_cadunico), SUM(has_acs), COUNT(*) FROM (
  SELECT fam_id,
    MAX(CASE WHEN questao_id = 897 AND boolv = 1 THEN 1 ELSE 0 END) AS has_cadunico,
    MAX(CASE WHEN questao_id = 910 AND boolv = 1 THEN 1 ELSE 0 END) AS has_acs
  FROM ... GROUP BY fam_id
) agg
```

### ✅ Para "última medida por usuário"
```sql
LEFT JOIN medidas mp ON mp.id = (
  SELECT id FROM medidas WHERE usuario_id = u.id AND peso IS NOT NULL AND excluido = 0
  ORDER BY data_registro DESC LIMIT 1
)
```

### ✅ Sempre usar Promise.all para queries independentes
```ts
const [rowsA, rowsB] = await Promise.all([queryMySQL(SQL_A), queryMySQL(SQL_B)])
```

---

## Estrutura de um View Component

Todos os componentes de aba seguem o mesmo padrão:

```tsx
'use client'
export default function XxxView({ totalCriancas }: { totalCriancas: number }) {
  const [data, setData] = useState<XxxMetrics | null>(null)
  const [loading, setLoading] = useState(true)

  async function fetchData() {
    setLoading(true)
    try {
      const res = await fetch('/api/xxx-metrics')
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])   // fetch só na montagem (única vez)

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 pt-3 gap-4">
      {/* KPI strip — 7 cards + botão refresh */}
      {/* Detail panels — 2 colunas */}
    </div>
  )
}
```

**O botão refresh** chama `fetchData()` manualmente. O componente nunca busca dados sozinho ao trocar de aba pois está sempre montado.

---

## Integrar nova aba em RelatorioDashboard.tsx

1. Criar `/src/app/api/nova-aba-metrics/route.ts`
2. Criar `/src/components/NovaAbaView.tsx`
3. Em `RelatorioDashboard.tsx`:
   - Importar o componente
   - Adicionar `<div style={{ display: activeTab === 'nova-aba' ? 'flex' : 'none' }}><NovaAbaView /></div>` junto com as outras views
   - Adicionar `'nova-aba'` nos arrays que ocultam o KPI row e o main content de demografia:
     ```tsx
     {!['saude','nutricao','educacao','parentalidade','seguranca','nova-aba'].includes(activeTab) && ...}
     ```

---

## Modelo semântico BI — como consultar

Localização: `Medsafe - Primeira Infância (Modelo Semântico) IA/Medsafe - Primeira Infância (Modelo Semântico) IA.SemanticModel/definition/`

- **Medidas DAX**: `tables/_medidas.tmdl` — todas as métricas do painel
- **Partições/filtros de tabela**: `tables/dbprimeirainfancia <tabela>.tmdl` — filtros aplicados no Power Query (M)
- **Relacionamentos**: `relationships.tmdl`
- **Pastas de medidas**: buscar `displayFolder: EDUCACAO`, `displayFolder: GESTANTES`, `displayFolder: ASSISTENCIA_SOCIAL_ROTEIROS`, etc.

**Workflow**: DAX → entender a lógica → traduzir para SQL → testar via MCP MySQL → implementar na API.

---

## Formatação de números

- Valores absolutos: `n.toLocaleString('pt-BR')` — ex: `85.064`
- Percentuais: `n.toFixed(2).replace('.', ',') + '%'` — ex: `29,21%`
- **Nunca abreviar** (sem "Mil", "K", etc.)

---

## Referência de cores dos KPI cards

| Cor | Hex | Uso |
|-----|-----|-----|
| Verde | `#059669` | Total/cadastrados |
| Navy | `#1B3A6B` | Zona rural / segundo card |
| Amarelo | `#D97706` | Terceiro card |
| Roxo | `#7C3AED` | Quarto card |
| Laranja | `#EA580C` | Quinto card (Creche) |
| Rosa | `#DB2777` | Sexto card (Pré-escola) |
| Teal | `#0F766E` | Sétimo card |
