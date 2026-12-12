# ponte-task-mrtr Specification

## Purpose

Define a ponte entre o ciclo MRTR do MCP e a Task do A2A: a pausa vira `TASK_STATE_INPUT_REQUIRED`, o `requestState` fica guardado por Task e opaco, e a continuação, a recusa e o erro da tool levam a Task ao estado certo.

## Requirements

### Requirement: Input required vira pausa da Task
Ao receber `input_required` do servidor MCP, o agente MUST pôr a Task em `TASK_STATE_INPUT_REQUIRED` com a mensagem de texto exatamente `alternativas: <ids separados por vírgula e espaço>`, na ordem do `enum` da elicitation, sem prefixo nem saudação.

#### Scenario: Garagem ocupada
- **WHEN** o cliente pede `sala=sala-garagem` das 14:00 às 15:00 de 2026-11-03
- **THEN** a Task fica em `TASK_STATE_INPUT_REQUIRED` com a mensagem `alternativas: sala-fusca, sala-mirante`

#### Scenario: Mesmo pedido, mesma pausa
- **WHEN** o mesmo pedido em conflito é enviado duas vezes, em Tasks diferentes
- **THEN** as duas mensagens de pausa são idênticas byte a byte

### Requirement: requestState guardado e opaco
O `requestState` recebido MUST ficar guardado no agente, associado à Task, e ser ecoado sem modificação no retry. O agente MUST NOT decodificá-lo nem reconstruí-lo, nem expô-lo no card, no artifact, no histórico ou em qualquer resposta A2A.

#### Scenario: Nenhum vazamento
- **WHEN** o validador procura os 40 primeiros caracteres de um `requestState` em todas as respostas do agente
- **THEN** não os encontra

### Requirement: Continuação com escolha
Um `SendMessage` com `taskId` de uma Task pausada e o texto `escolha=<id>` MUST virar o retry com `action` `accept` e a sala escolhida. Se o servidor concluir, a Task MUST terminar em `TASK_STATE_COMPLETED`, com o artifact da reserva na sala escolhida.

#### Scenario: Escolha da mirante
- **WHEN** a Task da garagem pausada recebe `escolha=sala-mirante`
- **THEN** a Task termina `COMPLETED`, e o artifact `reserva` tem `sala` `sala-mirante` e o campo `politica`

### Requirement: Escolha fora do enum
Uma escolha que não está entre as alternativas MUST manter a Task em `TASK_STATE_INPUT_REQUIRED` e repetir a linha de alternativas. Um texto de continuação fora do formato `escolha=` MUST ter o mesmo efeito.

#### Scenario: Aquario não é alternativa
- **WHEN** a Task pausada recebe `escolha=sala-aquario`
- **THEN** a Task continua em `TASK_STATE_INPUT_REQUIRED` com a mensagem `alternativas: sala-fusca, sala-mirante`

### Requirement: Recusa cancela a Task
`escolha=recusar` MUST virar `action` `decline` no retry, e a Task MUST terminar em `TASK_STATE_CANCELED`, sem artifact.

#### Scenario: Recusa
- **WHEN** a Task pausada recebe `escolha=recusar`
- **THEN** a Task termina em `TASK_STATE_CANCELED`

### Requirement: Erro da tool falha a Task
Um resultado com `isError: true` MUST terminar a Task em `TASK_STATE_FAILED`, com a mensagem exata da tool em `status.message` e no histórico da Task.

#### Scenario: Sala inexistente
- **WHEN** o cliente pede `sala=sala-inexistente`
- **THEN** a Task termina em `TASK_STATE_FAILED` com `Sala inexistente: sala-inexistente` na mensagem

### Requirement: Pausa isolada por Task
O estado pausado MUST ser por Task. Duas Tasks pausadas ao mesmo tempo MUST concluir cada uma com a sua própria reserva, sem trocar de `requestState`.

#### Scenario: Duas pausas simultâneas
- **WHEN** a Task A (fusca das 16:00 às 17:00) e a Task B (garagem das 14:00 às 15:00) estão pausadas e as duas recebem `escolha=sala-mirante`
- **THEN** as duas terminam `COMPLETED`, com reservas de ids diferentes e com os intervalos de cada pedido
