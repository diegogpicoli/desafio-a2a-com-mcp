# agente-host-mcp Specification

## Purpose

Define o agente como host MCP: ele descobre as tools e lê a política do servidor por HTTP, envia o `_meta` e os headers exigidos, propaga o `traceparent` da Task e recebe o `input_required` cru, refazendo o `tools/call` com id novo.

## Requirements

### Requirement: Cliente MCP por HTTP
O agente MUST falar com o servidor MCP como um cliente MCP real, por HTTP no endpoint Streamable HTTP (padrão `http://localhost:7301/mcp`, sobrescrevível por `MCP_URL`), usando o SDK oficial v2. O agente MUST NOT importar código de `servidor-mcp/`.

#### Scenario: Dois processos
- **WHEN** o código de `agente/` é inspecionado
- **THEN** não há `import` de `servidor-mcp/`, e toda chamada de tool passa por HTTP

### Requirement: Descoberta antes da chamada
Para cada Task nova, o agente MUST enviar `tools/list` antes do primeiro `tools/call` e localizar `reservar_sala` no resultado, sem depender de uma lista fixa de tools no código. Se a tool não estiver na lista, a Task MUST terminar em `TASK_STATE_FAILED`.

#### Scenario: Ordem no log do servidor
- **WHEN** o validador termina e o stderr do servidor MCP é lido
- **THEN** há uma linha `method=tools/list` antes da primeira linha `method=tools/call` emitida pelo agente

### Requirement: Versão da política lida do resource
Para cada Task nova, o agente MUST ler o resource `politica://uso` e extrair a versão declarada na primeira linha. Essa é a versão usada no campo `politica` do artifact.

#### Scenario: Versão no artifact
- **WHEN** uma reserva é concluída pelo agente
- **THEN** o artifact traz `politica` igual a `2026-11-01`, o valor da primeira linha do resource

### Requirement: Meta e headers em todo request
Todo request MCP do agente MUST levar no `_meta` a versão de protocolo e as capabilities do cliente com `{"elicitation": {"form": {}}}`, além dos headers `MCP-Protocol-Version`, `Mcp-Method` e, em `tools/call` e `resources/read`, `Mcp-Name`, iguais ao corpo.

#### Scenario: Pausa aceita pelo servidor
- **WHEN** o agente pede uma sala ocupada
- **THEN** o servidor responde `input_required`, e não `-32021` nem `-32020`

### Requirement: Propagação do traceparent
Quando o pedido A2A traz o header `traceparent` válido, o agente MUST pôr no `_meta.traceparent` de todos os requests MCP daquela Task um valor com o mesmo trace-id. O span-id MAY ser novo. Na continuação sem header, vale o trace-id guardado com a Task.

#### Scenario: Trace-id no stderr do MCP
- **WHEN** o validador envia o pedido com `traceparent` e o trace-id que imprimiu na primeira linha
- **THEN** o stderr do servidor MCP mostra esse trace-id nas linhas `tools/list`, `resources/read` e `tools/call` emitidas pelo agente para aquela Task

### Requirement: Retry com id novo
Na continuação de uma Task pausada, o agente MUST repetir o `tools/call` com um id de JSON-RPC diferente do request inicial, com `inputResponses` usando a mesma chave recebida em `inputRequests` e o `requestState` ecoado sem modificação.

#### Scenario: Par de tools/call no log
- **WHEN** uma reserva passa pela pausa e é concluída
- **THEN** o stderr do servidor MCP mostra dois `tools/call` de `reservar_sala` com ids diferentes

### Requirement: Input required cru
O agente MUST receber o resultado `input_required` sem respondê-lo automaticamente. Nenhum callback de elicitation pode fechar o ciclo sem passar pelo cliente A2A.

#### Scenario: Pausa chega ao cliente A2A
- **WHEN** a sala pedida está ocupada
- **THEN** a Task para em `TASK_STATE_INPUT_REQUIRED`, e o servidor MCP só recebe o retry depois do `SendMessage` de continuação
