# ferramentas-salas Specification

## Purpose

Define as tools de domínio do servidor MCP (listar salas, consultar disponibilidade e reservar), as regras da política de uso com as mensagens exatas do enunciado e a regra de salas alternativas.

## Requirements

### Requirement: Schemas de entrada
Toda tool MUST declarar `inputSchema` como objeto JSON Schema válido (`type: object`).

#### Scenario: tools/list
- **WHEN** o cliente lista as tools
- **THEN** as três têm `inputSchema` com `type` `object`

### Requirement: Listar salas
`listar_salas`, sem parâmetros, SHALL declarar um `outputSchema` e devolver as salas de `dados/salas.json` em `structuredContent` conforme esse schema e, num bloco de texto, o mesmo JSON serializado.

#### Scenario: Conteúdo estruturado e texto iguais
- **WHEN** o cliente chama `listar_salas`
- **THEN** o JSON do bloco de texto, depois de desserializado, é igual ao `structuredContent`, e o `structuredContent` traz as cinco salas com `id`, `nome`, `capacidade` e `recursos`

### Requirement: Validações da política com mensagens exatas
`consultar_disponibilidade` e `reservar_sala` MUST validar sala, intervalo, janela (08:00 a 20:00, horário de São Paulo) e duração (até 2 horas), nesta ordem, e devolver resultado `complete` com `isError: true` e a mensagem exata do enunciado para a primeira regra violada.

#### Scenario: Sala inexistente
- **WHEN** `reservar_sala` recebe `sala` `sala-delorean`
- **THEN** o resultado tem `isError: true` e o texto contém `Sala inexistente: sala-delorean`

#### Scenario: Fora da janela
- **WHEN** `consultar_disponibilidade` recebe 07:00 a 08:00 de 2026-11-03 (-03:00)
- **THEN** o resultado tem `isError: true` e o texto contém `Fora da janela de uso: a politica permite reservas entre 08:00 e 20:00`

#### Scenario: Duração acima do limite
- **WHEN** `consultar_disponibilidade` recebe 09:00 a 12:00
- **THEN** o resultado tem `isError: true` e o texto contém `Duracao acima do limite: a politica permite no maximo 2 horas`

#### Scenario: Intervalo invertido
- **WHEN** `consultar_disponibilidade` recebe 10:00 a 09:00
- **THEN** o resultado tem `isError: true` e o texto contém `Intervalo invalido: fim deve ser posterior a inicio` (e não a mensagem de duração)

### Requirement: Consultar disponibilidade
`consultar_disponibilidade`, com `sala`, `inicio` e `fim`, SHALL devolver em `structuredContent` (e em texto) se o intervalo está livre e, se não estiver, as reservas em conflito. Intervalos que só se encostam (o fim de um igual ao início do outro) não conflitam.

#### Scenario: Intervalo ocupado
- **WHEN** a consulta é da `sala-garagem` das 14:00 às 15:00 de 2026-11-03
- **THEN** o resultado indica que não está livre e lista a `res-0001` como conflito

### Requirement: Reservar sala livre
`reservar_sala`, com `sala`, `inicio`, `fim` e `responsavel`, SHALL criar a reserva quando o intervalo é válido e livre, e devolver `structuredContent` com `reserva` (id novo), `reservado: true`, `sala`, `inicio`, `fim`, `responsavel` e `politica` (a versão da primeira linha de `dados/politica-de-uso.md`), além do mesmo JSON em texto.

#### Scenario: Reserva no caminho feliz
- **WHEN** o cliente reserva a `sala-aquario` das 09:00 às 10:00 de 2026-11-03 para `Doc`
- **THEN** o resultado é `complete`, sem `isError`, com `reservado: true`, um `reserva` novo como `res-0003` e `politica` `2026-11-01`

#### Scenario: Reserva visível nas consultas seguintes
- **GIVEN** a reserva acima foi criada
- **WHEN** a disponibilidade da `sala-aquario` das 09:00 às 10:00 é consultada no mesmo processo
- **THEN** o intervalo aparece ocupado

### Requirement: Regra de salas alternativas
Num conflito, as alternativas MUST ser as salas, diferentes da pedida, livres no intervalo e com capacidade maior ou igual à da sala pedida, no máximo três, ordenadas por capacidade crescente e, em empate, por `id`.

#### Scenario: Garagem ocupada
- **WHEN** a `sala-garagem` (capacidade 12) é pedida das 14:00 às 15:00 de 2026-11-03
- **THEN** as alternativas são `sala-fusca`, `sala-mirante`, nessa ordem

### Requirement: Conflito sem alternativas
Quando o intervalo pedido em `reservar_sala` conflita e nenhuma sala atende à regra de alternativas, o resultado MUST ter `isError: true` com o texto `Sem alternativas disponiveis no intervalo`.

#### Scenario: Mirante ocupado
- **GIVEN** a `sala-mirante` (maior capacidade) está reservada das 11:00 às 12:00
- **WHEN** outro pedido reserva a `sala-mirante` das 11:00 às 12:00
- **THEN** o resultado tem `isError: true` e o texto contém `Sem alternativas disponiveis no intervalo`

### Requirement: Persistência em memória
As reservas iniciais vêm de `dados/reservas.json`, e as reservas criadas MUST ser visíveis para as consultas seguintes do mesmo processo. Elas não precisam sobreviver a um restart.

#### Scenario: Processo recém-iniciado
- **WHEN** o servidor sobe
- **THEN** só existem as reservas `res-0001` e `res-0002`
