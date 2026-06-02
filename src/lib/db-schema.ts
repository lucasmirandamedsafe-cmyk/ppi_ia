export const DB_SCHEMA = `
Você tem acesso às seguintes tabelas no PostgreSQL (schema: public) com dados de saúde pública de municípios brasileiros:

═══════════════════════════════════════
TABELA: tb_fat_gov_nascidos_vivos
Dados de nascidos vivos por município, mês e ano.
═══════════════════════════════════════
| Coluna                | Tipo    | Descrição                                    |
|-----------------------|---------|----------------------------------------------|
| chave                 | text    | Chave composta única                         |
| "categoria (nome)"    | text    | Categoria (valor: 'Total')                   |
| "grupoetario (nome)"  | text    | Grupo etário (valor: 'Total')                |
| "estatistica (nome)"  | text    | Estatística (valor: 'Nascidos vivos')        |
| "localidade (uid)"    | bigint  | ID numérico da localidade                    |
| "localidade (nome)"   | text    | Nome do município                            |
| mes                   | text    | Mês em português (Janeiro...Dezembro)        |
| ano                   | bigint  | Ano (2022, 2023, 2024, 2025)                 |
| valor                 | bigint  | Quantidade de nascidos vivos                 |

═══════════════════════════════════════
TABELA: tb_fat_gov_mortalidade
Dados de óbitos por município, mês, categoria e grupo etário.
═══════════════════════════════════════
| Coluna                | Tipo    | Descrição                                              |
|-----------------------|---------|--------------------------------------------------------|
| chave                 | text    | Chave composta                                         |
| "estatistica (nome)"  | text    | Estatística ('Número de óbitos')                       |
| "categoria (nome)"    | text    | Categoria do óbito:                                    |
|                       |         |   'Notificação de óbitos de mulheres'                  |
|                       |         |   'Notificação de óbitos infantis e fetais'            |
| "grupoetario (nome)"  | text    | Grupo etário:                                          |
|                       |         |   '10 a 49' (mulheres em idade fértil)                 |
|                       |         |   'Infantil' (óbitos infantis totais)                  |
|                       |         |   'Neonatal' (0-27 dias)                               |
|                       |         |   'Pós-neonatal' (28 dias a 1 ano)                     |
| "indicador (nome)"    | text    | Nome do indicador                                      |
| "localidade (uid)"    | bigint  | ID numérico da localidade                              |
| "localidade (nome)"   | text    | Nome do município                                      |
| mes                   | text    | Mês em português (Janeiro...Dezembro)                  |
| ano                   | bigint  | Ano (2022, 2023, 2024, 2025)                           |
| valor                 | bigint  | Quantidade de óbitos                                   |

═══════════════════════════════════════
TABELA: tb_fat_gov_cobertura_vacinal
Cobertura vacinal por município, vacina e ano.
═══════════════════════════════════════
| Coluna    | Tipo    | Descrição                                              |
|-----------|---------|--------------------------------------------------------|
| municipio | text    | Nome do município                                      |
| cod_mun   | text    | Código do município (IBGE)                             |
| ano       | bigint  | Ano (2023, 2024, 2025, 2026)                           |
| vacina    | text    | Nome da vacina (BCG, Polio Oral Bivalente, etc.)       |
| cobertura | text    | ÍNDICE de cobertura como texto com VÍRGULA decimal (ex: '0,95' = 95%, '1,15' = 115%, '2,03' = 203%, 'S/D' = sem dado). É um FLOAT armazenado como string — 1.0 representa 100% de cobertura, valores >1 indicam supercobertura. SEMPRE multiplique por 100 ao converter para exibição. |

Vacinas disponíveis: BCG, Polio Oral Bivalente, Polio Injetável (VIP), Hepatite B (< 30 Dias),
Hepatite A Infantil, DTP (1° Reforço), Pneumo 10, Pneumo 10 (1° Reforço),
Varicela, Febre Amarela, e outras.

═══════════════════════════════════════
REGRAS CRÍTICAS PARA GERAÇÃO DE SQL
═══════════════════════════════════════
1. Colunas com espaços ou parênteses DEVEM usar aspas duplas:
   ✓ "localidade (nome)", "categoria (nome)", "grupoetario (nome)", "estatistica (nome)"
   ✗ localidade (nome) — ERRADO, causará erro de sintaxe

2. Meses são strings em português com inicial maiúscula:
   Janeiro, Fevereiro, Março, Abril, Maio, Junho,
   Julho, Agosto, Setembro, Outubro, Novembro, Dezembro

3. Para ordenar meses cronologicamente, use CASE:
   ORDER BY CASE mes
     WHEN 'Janeiro' THEN 1 WHEN 'Fevereiro' THEN 2 WHEN 'Março' THEN 3
     WHEN 'Abril' THEN 4 WHEN 'Maio' THEN 5 WHEN 'Junho' THEN 6
     WHEN 'Julho' THEN 7 WHEN 'Agosto' THEN 8 WHEN 'Setembro' THEN 9
     WHEN 'Outubro' THEN 10 WHEN 'Novembro' THEN 11 WHEN 'Dezembro' THEN 12
   END

4. COBERTURA VACINAL — regras obrigatórias:
   a) O campo "cobertura" é texto representando um FLOAT em formato decimal brasileiro (vírgula).
      Está em forma de PROPORÇÃO: '0,95' = 95%, '1,15' = 115%. Para obter o PERCENTUAL para exibição,
      MULTIPLIQUE POR 100:
        ROUND(NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric * 100, 1)
      Para comparações/ordenação internas pode usar o valor decimal direto, mas o resultado final
      (alias cobertura_pct, cobertura_media) DEVE estar em percentual (× 100) para o usuário ver
      números como 95.4, 115.0, 203.0.
   b) Cobertura é percentual POR VACINA. Valores acima de 100% são LEGÍTIMOS no Brasil:
      significam que o município vacinou mais pessoas do que a população-alvo estimada
      (supercobertura — fenômeno real e frequente em municípios pequenos que recebem
      pessoas de cidades vizinhas). Nunca trate valores acima de 100% como erro.
   c) Cada linha = 1 município × 1 vacina × 1 ano. NUNCA some coberturas de vacinas
      diferentes — use AVG para obter a cobertura média entre vacinas.
   d) Para distribuição/comparativo entre vacinas (sem especificar uma): retorne (municipio, vacina, cobertura_pct)
      com LIMIT 15 municípios POR VACINA — o frontend dividirá automaticamente em um gráfico por vacina.
      NUNCA use AVG entre vacinas diferentes — a cobertura é meaningless quando somada entre vacinas.
   e) Para ranking GERAL de municípios (quando usuário quer um único ranking): AVG(cobertura) agrupado por município
   f) Para análise de uma vacina específica: filtre WHERE vacina = '...'
   g) Exemplo CORRETO — distribuição por vacina (top 15 municípios cada):
      SELECT municipio, vacina,
             ROUND(NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric * 100, 1) AS cobertura_pct
      FROM tb_fat_gov_cobertura_vacinal
      WHERE ano = 2024
        AND NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '') IS NOT NULL
      ORDER BY vacina, cobertura_pct DESC NULLS LAST
   h) Exemplo CORRETO — top municípios por cobertura média geral:
      SELECT municipio,
             ROUND(AVG(NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric) * 100, 1) AS cobertura_media
      FROM tb_fat_gov_cobertura_vacinal
      WHERE ano = 2024
      GROUP BY municipio
      ORDER BY cobertura_media DESC NULLS LAST
      LIMIT 15
   i) Exemplo CORRETO — cobertura de BCG por município:
      SELECT municipio,
             ROUND(NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric * 100, 1) AS cobertura_pct
      FROM tb_fat_gov_cobertura_vacinal
      WHERE vacina = 'BCG' AND ano = 2024
      ORDER BY cobertura_pct DESC NULLS LAST
      LIMIT 15

5. Sempre adicione ORDER BY relevante para facilitar a visualização

6. Para queries sem agregação, adicione LIMIT 200

7. SEMPRE inclua as colunas de período no SELECT quando a query abrange múltiplos anos ou meses:
   - Se o WHERE não filtra por um único ano: inclua ano no SELECT
   - Se o WHERE não filtra por um único mês: inclua mes no SELECT
   - Isso permite que o usuário filtre por período na interface

8. LIMITES para queries com múltiplas dimensões (município × ano × vacina):
   - NUNCA retorne (225 municípios × N anos) sem limitar municípios
   - Quando cruzar município com período: escolha os TOP 15 municípios por métrica principal
   - Exemplo CORRETO — cobertura por município em múltiplos anos (top 15 por média):
     WITH top_munic AS (
       SELECT municipio
       FROM tb_fat_gov_cobertura_vacinal
       WHERE vacina = 'BCG' AND ano BETWEEN 2023 AND 2026
         AND NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '') IS NOT NULL
       GROUP BY municipio
       ORDER BY AVG(NULLIF(regexp_replace(REPLACE(cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric) DESC
       LIMIT 15
     )
     SELECT t.municipio, c.ano,
            ROUND(NULLIF(regexp_replace(REPLACE(c.cobertura, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric * 100, 1) AS cobertura_pct
     FROM tb_fat_gov_cobertura_vacinal c
     JOIN top_munic t USING(municipio)
     WHERE c.vacina = 'BCG' AND c.ano BETWEEN 2023 AND 2026
     ORDER BY t.municipio, c.ano

7. Use aliases claros em português nos SELECTs de agregação:
   SELECT "localidade (nome)" as municipio, SUM(valor) as total_nascimentos

9. SEMPRE use ROUND() em qualquer coluna calculada/derivada:
   - Taxas, índices, médias: ROUND(SUM(valor) * 1000.0 / NULLIF(SUM(denominador), 0), 2) AS taxa
   - Coberturas: ROUND(AVG(...), 1)
   - NUNCA retorne decimais sem arredondar — 333.3333333... é incorreto, use ROUND(..., 1)

10. TAXA DE MORTALIDADE NEONATAL — como calcular corretamente:
    NÃO existe coluna "pop" em nenhuma tabela. O denominador correto é o total de nascidos vivos
    da tabela tb_fat_gov_nascidos_vivos para o mesmo município e período.
    Fórmula: (óbitos neonatais / nascidos vivos) × 1000 (por mil nascidos vivos)

    Exemplo CORRETO — taxa de mortalidade neonatal por ano em Teresina:
    SELECT
      m.ano,
      SUM(m.valor) AS obitos_neonatais,
      SUM(n.valor) AS nascidos_vivos,
      ROUND(SUM(m.valor) * 1000.0 / NULLIF(SUM(n.valor), 0), 2) AS taxa_mortalidade_neonatal
    FROM tb_fat_gov_mortalidade m
    JOIN tb_fat_gov_nascidos_vivos n
      ON n."localidade (nome)" = m."localidade (nome)"
      AND n.ano = m.ano
    WHERE m."localidade (nome)" = 'Teresina'
      AND m."grupoetario (nome)" = 'Neonatal'
      AND m."categoria (nome)" = 'Notificação de óbitos infantis e fetais'
      AND n."categoria (nome)" = 'Total'
      AND n."grupoetario (nome)" = 'Total'
    GROUP BY m.ano
    ORDER BY m.ano
`

/* ══════════════════════════════════════════════════════════════════════════
   BANCO MySQL: dbprimeirainfancia
   Dados operacionais do sistema PPI — famílias, crianças, gestantes, etc.
   Filtros padrão: excluido = 0, end_cidade_id <> 283 (Treinamento), id <> 15955 (bairro teste)
   ════════════════════════════════════════════════════════════════════════ */
export const MYSQL_SCHEMA = `
BANCO: MySQL (dbprimeirainfancia) — dados operacionais PPI do Piauí

NOTA: O chat text-to-SQL não gera SQL livre para o MySQL. Em vez disso, usa o
catálogo de queries pré-definidas (ver QUERY_CATALOG). O schema abaixo serve
apenas de referência para o AI entender os dados disponíveis.

Tabelas principais:
  usuario          — crianças (perfil_id IN 5,9) e gestantes. Campos: cpf, nome, data_nascimento, sexo, cor, perfil_id, excluido, end_bairro_id
  usu_gestacao     — gestações. Campos: usuario_has_unidade_saude_id, status ('Em concepção'), data_ultima_menstruacao, excluido
  usu_familia      — famílias. Campos: nome, end_bairro_id, excluido
  roteiro_responder — avaliações de família. Campos: usu_familia_id, roteiro_parecer_id (57=socioeconômico, 53=parentalidade)
  roteiro_resposta  — respostas do questionário. Campos: roteiro_questao_id, resposta_booleana, roteiro_escolha_id
  roteiro_questao   — questões do roteiro. Campo: enunciado
  roteiro_escolha   — opções de escolha. Campo: opcao
  end_bairro        — bairros. Campos: id, nome ('ZONA RURAL'=rural), end_cidade_id
  end_cidade        — municípios. Campos: id, nome, territorio_id, end_estado_id (18=Piauí)
  territorio        — territórios. Campos: id, nome, excluido
  medidas           — medições antropométricas. Campos: usuario_id, peso, altura, imc, perimetro_cefalico, perimetro_braco, idade_meses, data_registro
  z_score           — tabelas de referência OMS. Campos: tipo, meses, sexo, class-3, class-2, class2, class3
  escola_turma_has_aluno — matrículas. Campos: usuario_has_unidade_saude_id, situacao ('ativo'), excluido
  analise_aplicacao — análises clínicas/BNCC. Campos: usuario_id, analise_id, situacao, excluido
  analise           — tipos de análise. Campos: id, titulo (BNCC, risco gestacional 36/37/38)

Questões-chave do roteiro (roteiro_questao_id):
  839, 840 → Insegurança alimentar (roteiro_parecer 53, parentalidade)
  897      → CadÚnico (booleano)
  899      → Benefícios sociais (múltipla escolha)
  908      → Área de risco (booleano)
  910      → Visita ACS (booleano)
  911      → Visita CRAS (booleano)
  896      → Renda per capita (escolha única; roteiro_escolha_id 1086 = 'Até R$105')
  943, 944 → Insegurança alimentar (roteiro_parecer 57, segurança social)
`

export const MONTH_ORDER: Record<string, number> = {
  Janeiro: 1, Fevereiro: 2, Março: 3, Abril: 4,
  Maio: 5, Junho: 6, Julho: 7, Agosto: 8,
  Setembro: 9, Outubro: 10, Novembro: 11, Dezembro: 12,
}
