# agente-servidor-a2a Specification

## Purpose

Define o agente como servidor A2A v1.0: Agent Card no well-known URI, `SendMessage` e `GetTask` em JSON-RPC, Tasks com estado e artifact, estado terminal definitivo e interpretação do pedido por regra, sem LLM.

## Requirements

### Requirement: Agent Card no well-known
O agente MUST responder `GET /.well-known/agent-card.json` com HTTP 200 e o card na forma da v1.0, conforme `exemplos/wire/07`: identidade, `supportedInterfaces` com `url` do endpoint, `protocolBinding` `JSONRPC` e `protocolVersion` `1.0`, `capabilities` e uma skill de `id` `reservar-sala`.

#### Scenario: Card conferido
- **WHEN** o avaliador executa `curl http://localhost:7300/.well-known/agent-card.json`
- **THEN** a resposta é 200, `supportedInterfaces[0]` tem `url` terminando em `/a2a`, `protocolBinding` `JSONRPC` e `protocolVersion` `1.0`, e `skills` contém `reservar-sala`

### Requirement: Endpoint JSON-RPC
O agente MUST atender `SendMessage` e `GetTask` no binding JSON-RPC 2.0 em `POST /a2a`, na porta `7300` (sobrescrevível por `AGENT_PORT`).

#### Scenario: GetTask de uma Task concluída
- **WHEN** o cliente envia `GetTask` com o `id` de uma Task concluída
- **THEN** o resultado traz `id`, `contextId`, `status.state` igual a `TASK_STATE_COMPLETED` e o artifact

### Requirement: Task nova por SendMessage
Um `SendMessage` sem `taskId` MUST abrir uma Task nova, com `id` e `contextId` próprios, que passa por `TASK_STATE_SUBMITTED` e `TASK_STATE_WORKING` antes do estado final. `GetTask` MUST refletir o estado corrente.

#### Scenario: Sala livre
- **WHEN** o cliente pede `reservar sala=sala-porao inicio=2026-11-03T09:00:00-03:00 fim=2026-11-03T10:00:00-03:00 responsavel=Doc`
- **THEN** a resposta traz a Task em `TASK_STATE_COMPLETED`, com `id` e `contextId`

### Requirement: Artifact da reserva
A Task concluída com sucesso MUST ter um artifact de `name` `reserva`, cujo texto é o JSON da reserva criada (`reserva`, `sala`, `inicio`, `fim`, `responsavel`) mais o campo `politica` com a versão lida do resource.

#### Scenario: Conteúdo do artifact
- **WHEN** a reserva da `sala-porao` é concluída
- **THEN** o texto do artifact `reserva` é um JSON com `sala` `sala-porao` e `politica` `2026-11-01`

### Requirement: Estado terminal definitivo
Uma Task em `TASK_STATE_COMPLETED`, `TASK_STATE_CANCELED` ou `TASK_STATE_FAILED` MUST NOT voltar a `TASK_STATE_WORKING`. Um `SendMessage` que referencia uma Task terminal MUST ser recusado com erro JSON-RPC.

#### Scenario: Continuação de Task concluída
- **WHEN** o cliente envia `escolha=sala-mirante` para uma Task já `COMPLETED`
- **THEN** a resposta tem `error` e a Task continua `COMPLETED`

### Requirement: Pedido por regra, sem LLM
O agente MUST interpretar o texto em formato fixo, `reservar sala=<id> inicio=<iso8601> fim=<iso8601> responsavel=<nome>` para abrir e `escolha=<id>` ou `escolha=recusar` para continuar, sem LLM. Pedido fora do formato numa Task nova MUST terminar em `TASK_STATE_FAILED`.

#### Scenario: Pedido malformado
- **WHEN** o cliente envia `reservar a sala grande amanha`
- **THEN** a Task termina em `TASK_STATE_FAILED` com uma mensagem indicando o formato esperado
