# Design

## Context

O servidor MCP está pronto (mudanças `servidor-mcp-base` e `mrtr-reserva`, arquivadas). Ele responde em `http://localhost:7301/mcp`, exige `_meta` em todo request e pausa `reservar_sala` com `input_required` quando a sala está ocupada. A pausa traz a chave `escolha_de_sala`, uma elicitation em form mode com `requestedSchema.properties.sala.enum` e um `requestState` assinado. A pasta `agente/` está vazia.

Os pacotes candidatos foram baixados e lidos no código-fonte:

- **`@modelcontextprotocol/client` 2.5.0**
  - `Client` com `inputRequired: { autoFulfill: false }` é o modo manual. Nele, `callTool(params, { allowInputRequired: true })` devolve o `InputRequiredResult` cru (`resultType`, `inputRequests`, `requestState`) em vez de responder pela elicitation registrada. Com o modo automático, o cliente responderia sozinho e a Task nunca pausaria, que é justamente o erro contra o qual o enunciado avisa.
  - No modo moderno, o cliente anexa o envelope de `_meta` (`protocolVersion`, `clientInfo`, `clientCapabilities`) a todo request, e chaves de `_meta` passadas pelo chamador têm precedência.
  - O `StreamableHTTPClientTransport` põe `mcp-method` e `mcp-name` a partir do corpo (trecho em `dist/index.mjs`, por volta da linha 1460).
  - Cada request recebe um id novo, então o retry já sai com id diferente.
- **`@a2a-js/sdk` 1.3.0**
  - Fala A2A v1.0: o dispatcher JSON-RPC atende `SendMessage` e `GetTask`, serializa `{ task }` e usa `TASK_STATE_*`, `supportedInterfaces` e `protocolBinding`.
  - Oferece `DefaultRequestHandler`, `InMemoryTaskStore`, o contrato `AgentExecutor` (`execute(requestContext, eventBus)`) e os handlers `agentCardHandler` e `jsonRpcHandler` em `@a2a-js/sdk/server/express`. Os headers HTTP chegam ao contexto da chamada.
  - Já recusa modificar uma Task em estado terminal ("is in a terminal state and cannot be modified").
  - Um `SendMessage` não streaming retorna quando a Task chega a um estado terminal ou interrompido (`INPUT_REQUIRED`).
  - `express` é peer opcional. As outras peers (gRPC, bancos) são opcionais e não entram.

A motivação está em `proposal.md` e o comportamento em `specs/`.

## Goals / Non-Goals

**Goals:**
- Verificações 21 a 36 do validador, mantendo 1 a 20.
- Passos 3 a 10 do fluxo do avaliador: card, validador, `tools/list` antes do `tools/call` e `traceparent` no stderr do MCP, id do retry diferente, pausa da garagem, `escolha=sala-mirante`, `escolha=recusar` e sala inexistente.
- Usar os SDKs oficiais nos dois lados. O código do agente fica na tradução entre os protocolos.

**Non-Goals:**
- Regra de domínio no agente. Conflito, política e alternativas são do servidor MCP.
- Streaming, push, `CancelTask`, `ListTasks`, card estendido, autenticação e persistência em disco.
- README (mudança `readme-entrega`).

## Decisions

### D1. Arquivos
- `agente/agente.js`: entrada. Monta o card, o `DefaultRequestHandler` com `InMemoryTaskStore`, o executor e o app `express`, e escuta em `127.0.0.1` e `::1`, como o servidor MCP, para evitar o atraso de resolução de `localhost` no Windows.
- `agente/mcp-cliente.js`: o `Client` MCP e as três operações (`descobrir`, `lerPolitica`, `chamarReserva`).
- `agente/ponte.js`: o executor A2A, a interpretação do texto e o mapa de pausas.

A divisão é uma sugestão. O que importa é que a ponte fique localizável em um ponto do código, para a seção "Onde a ponte acontece" do README.

### D2. Configuração
- `AGENT_PORT`, padrão `7300`.
- `MCP_URL`, padrão `http://localhost:7301/mcp`.
- A URL da interface no card é `http://localhost:<porta>/a2a`.
- O agente não lê `REQUEST_STATE_SECRET`, porque o estado é opaco para ele.

### D3. Cliente MCP
- Um único `Client` (`{ name: 'agente-central-de-salas', version: '1.0.0' }`) por processo, com:
  - `capabilities: { elicitation: { form: {} } }`;
  - `inputRequired: { autoFulfill: false }`;
  - transporte `StreamableHTTPClientTransport(new URL(MCP_URL))`.
- A conexão é preguiçosa, no primeiro uso, para que a ordem de subida dos dois processos não importe. Se a conexão cair, a Task em curso vai para `FAILED`, e a próxima tenta conectar de novo.
- **Por Task nova:**
  1. `listTools()`: se não houver `reservar_sala`, a Task vai para `FAILED`.
  2. `readResource({ uri: 'politica://uso' })`: a versão é a primeira linha casando `^versao:\s*(\S+)`.
  3. `callTool({ name: 'reservar_sala', arguments }, { allowInputRequired: true })`.

  Os três requests levam o `_meta.traceparent` da Task (D5). Fazer a descoberta por Task, e não uma vez na subida, garante o `tools/list` antes de cada primeiro `tools/call` com o mesmo trace-id e não depende de o servidor MCP já estar no ar quando o agente sobe.
- **Retry:** `callTool({ name, arguments: <originais>, inputResponses: { [chave]: resposta }, requestState: <ecoado byte a byte> }, { allowInputRequired: true })`. O id novo vem do próprio cliente (passo 6 do fluxo).
- **Plano B:** se o modo manual não devolver o `input_required` cru, ou não aceitar `inputResponses`/`requestState` nos params, troca-se o `Client` por um cliente JSON-RPC mínimo com `fetch`. Esse cliente envia o `_meta` completo, os headers `MCP-Protocol-Version`, `Mcp-Method` e `Mcp-Name`, `Accept: application/json, text/event-stream` e ids novos. A troca fica registrada no relatório.

### D4. Servidor A2A
- **Card** igual em forma a `exemplos/wire/07`:
  - `name: "Central de Salas"`, `description`, `provider`, `version`;
  - `supportedInterfaces: [{ url, protocolBinding: "JSONRPC", protocolVersion: "1.0" }]`;
  - `capabilities` com `streaming`, `pushNotifications` e `extendedAgentCard` em `false`;
  - modos `text/plain`;
  - a skill `reservar-sala` com o exemplo de pedido.
- **Rotas:**
  - `GET /.well-known/agent-card.json` pelo `agentCardHandler`;
  - `POST /a2a` pelo `jsonRpcHandler`;
  - fora delas, 404.
- **Tasks** no `InMemoryTaskStore` do SDK.
- **Estados:**
  - Task nova: o executor publica a Task em `SUBMITTED`, depois `WORKING`, depois o estado final.
  - Continuação: `WORKING`, depois o estado final.
- A recusa de `SendMessage` a uma Task terminal fica a cargo do SDK (verificação 31).
- **Plano B:** se o SDK impedir algum requisito (por exemplo, manter `INPUT_REQUIRED` depois de uma escolha inválida, ou a forma do card), troca-se por um dispatcher JSON-RPC escrito à mão sobre `node:http`, com os dois métodos e a mesma serialização da v1.0. A troca fica registrada no relatório.

### D5. Propagação do `traceparent`
- **Na Task nova:** se o header `traceparent` casar com `^00-([0-9a-f]{32})-[0-9a-f]{16}-([0-9a-f]{2})$`, o trace-id e as flags ficam guardados com a Task. Se não casar ou faltar, a Task não propaga nada.
- **Em cada request MCP da Task:** `_meta.traceparent = 00-<trace-id>-<span-id novo, 16 hex aleatórios>-<flags>`.
- **Na continuação:** vale o header dela, se vier válido. Senão, vale o trace-id guardado na Task. Assim o par de `tools/call` da reserva pausada aparece com o mesmo trace-id no stderr do MCP.

### D6. Interpretação do texto (por regra)
- **Pedido:** `^reservar\s+sala=(\S+)\s+inicio=(\S+)\s+fim=(\S+)\s+responsavel=(.+)$`, com espaços nas pontas removidos. O texto é a concatenação das `parts[].text` da mensagem.
- **Continuação:** `^escolha=(\S+)$`.
- **Mensagem sem `taskId`** que não é um pedido válido: a Task termina em `FAILED` com `Pedido invalido: use reservar sala=<id> inicio=<iso8601> fim=<iso8601> responsavel=<nome>`.
- **Continuação** (Task em `INPUT_REQUIRED`) que não casa com `escolha=`: a Task continua em `INPUT_REQUIRED`, com a mesma linha de alternativas e sem chamada MCP.

### D7. A ponte (o coração da mudança)
- **Mapa `pausas`:** `Map<taskId, { requestState, chave, campo, alternativas, argumentos, politica, trace }>`, em memória e fora do objeto Task. É a única coisa que liga a Task ao MRTR. Não é logado nem serializado.
- **Leitura da pausa** (`input_required`):
  - `chave` = a única chave de `inputRequests`;
  - `campo` = a propriedade de `requestedSchema.properties` que tem `enum`;
  - `alternativas` = esse `enum`, na ordem recebida.

  O agente lê só o que o protocolo põe à vista. O `requestState` é guardado e ecoado, nunca decodificado.
- **Resultado do MCP → Task:**

  | Resultado MCP | Task | `status.message` | Artifact |
  |---|---|---|---|
  | `complete`, `structuredContent.reservado === true` | `COMPLETED` | `Reserva <id> confirmada na <sala>.` | `reserva` |
  | `complete`, `reservado === false` (recusa) | `CANCELED` | `Reserva recusada.` | nenhum |
  | `input_required` | `INPUT_REQUIRED` (substitui a entrada em `pausas`) | `alternativas: <alternativas.join(', ')>` | nenhum |
  | `isError: true` | `FAILED` | texto exato do `content` da tool | nenhum |
  | erro JSON-RPC ou de transporte | `FAILED` | `Falha no servidor MCP: <mensagem do erro>` | nenhum |
- **Continuação `escolha=recusar`:** `inputResponses[chave] = { action: 'decline' }`.
- **Continuação `escolha=<id>`:** `inputResponses[chave] = { action: 'accept', content: { [campo]: id } }`.

  O agente **não** confere se o id está no `enum`: quem decide é o servidor, que pausa de novo com uma escolha fora da lista. O agente só troca o `requestState` guardado pelo novo e repete a linha de alternativas (verificação 29).
- **Fim da Task:** ao chegar a qualquer estado terminal, a entrada sai de `pausas`.
- **Artifact `reserva`:** `{ artifactId, name: 'reserva', parts: [{ text: JSON.stringify({ reserva, sala, inicio, fim, responsavel, politica }) }] }`.
  - Os campos vêm do `structuredContent` da tool.
  - `politica` é a versão que o agente leu do resource na abertura da Task. Ela fica guardada em `pausas` para a continuação.

### D8. Determinismo
Não há LLM, aleatoriedade na decisão nem dependência de data. O texto da pausa depende só do `enum`, então dois pedidos iguais produzem a mesma linha (verificação 36). Ids de Task, de mensagem e span-ids são aleatórios, o que não afeta o resultado.

### D9. Dependências
O `package.json` passa a ter versões exatas de `@modelcontextprotocol/client` `2.5.0`, `@a2a-js/sdk` `1.3.0` e `express` `5.3.0`, e o script `"agente": "node agente/agente.js"`. O `package-lock.json` é regenerado com `npm install`. Nenhum SDK de LLM entra.

## Ajustes descobertos na aplicação

Nenhum plano B foi necessário. Os dois SDKs pediram três ajustes de configuração:
- **Cliente MCP:** `versionNegotiation: { mode: { pin: '2026-07-28' } }`. Sem isso, o cliente começa pelo protocolo antigo, e o servidor (com `legacy: 'reject'`) o recusa.
- **Cliente MCP:** `cacheMode: 'bypass'` em `tools/list` e `resources/read`. Com o `tools/list` em cache, o `callTool` valida o `outputSchema` e rejeita o `input_required`, que não tem `structuredContent`.
- **Servidor A2A:** um `contextBuilder` assume `A2A-Version` `1.0` quando o header falta. Sem ele, o SDK assume 0.3 e recusa, e nem o validador nem os exemplos enviam esse header.

## Risks / Trade-offs

- **[Forma da serialização do SDK A2A]:** campos a mais (por exemplo, `metadata` vazio) são aceitos pelo validador. Campos com nomes diferentes não, e nesse caso vale o plano B do D4.
- **[Tasks em memória]:** um restart do agente perde Tasks e pausas. O enunciado permite persistência em memória, e o restart exigido (passo 12) é o do servidor MCP, não o do agente.
- **[Pausa expirada]:** se a continuação chega depois dos 10 minutos do `requestState`, o servidor responde `-32602` e a Task vai para `FAILED` com a mensagem do erro. É o comportamento correto para um estado vencido.
- **[Envelope automático de `_meta`]:** o validador só exige que o agente funcione, mas o critério do avaliador pede a capability em todo request. O relatório da aplicação deve mostrar uma linha do stderr do MCP com os campos de `_meta`, ou um request capturado, para confirmar.
