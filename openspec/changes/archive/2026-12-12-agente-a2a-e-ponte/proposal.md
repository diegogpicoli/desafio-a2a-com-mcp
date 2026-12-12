# Proposal

## Why

O servidor MCP está completo (verificações 1 a 20). A pasta `agente/` continua vazia, e é nela que está o que o desafio avalia de fato: a ponte. O agente precisa ser **host MCP por dentro**, descobrindo e chamando as tools do servidor por HTTP, e **servidor A2A por fora**, com Agent Card, `SendMessage`, `GetTask` e Tasks com estado. No meio, quando o servidor responde `input_required`, o agente pausa a Task em `TASK_STATE_INPUT_REQUIRED`, guarda o `requestState` ligado à Task sem abri-lo e, quando a continuação chega, repete o `tools/call` com um id de JSON-RPC novo. Esta mudança cobre as verificações 21 a 36 do validador e os passos 3 a 10 do fluxo do avaliador.

## What Changes

- **Novo processo `agente/`**, que sobe na porta `7300` (sobrescrevível por `AGENT_PORT`) e fala com o servidor MCP em `http://localhost:7301/mcp` (sobrescrevível por `MCP_URL`). Novo script `npm run agente`.
- **Host MCP** com o cliente oficial `@modelcontextprotocol/client` 2.5.0, em **modo manual de MRTR** (`inputRequired.autoFulfill: false` e `allowInputRequired: true`). Assim o agente recebe o `input_required` cru, e o cliente não o responde sozinho. Para cada Task nova:
  - `tools/list` antes do `tools/call`, conferindo que `reservar_sala` existe;
  - `resources/read` de `politica://uso`, extraindo a versão da primeira linha;
  - os requests levam o `_meta` obrigatório com `{"elicitation": {"form": {}}}` e os headers `MCP-Protocol-Version`, `Mcp-Method` e `Mcp-Name`, postos pelo transporte do SDK;
  - quando o pedido A2A trouxe o header `traceparent`, o mesmo trace-id vai no `_meta.traceparent` de todos os requests MCP daquela Task, com um span-id novo.
- **Servidor A2A v1.0** com `@a2a-js/sdk` 1.3.0 (binding JSON-RPC) e `express` 5.3.0:
  - `GET /.well-known/agent-card.json` com o card no formato de `exemplos/wire/07` e a skill `reservar-sala`;
  - `POST /a2a` com `SendMessage` e `GetTask`;
  - Tasks em memória, passando por `SUBMITTED` e `WORKING`;
  - recusa, com erro, de `SendMessage` para uma Task em estado terminal.
- **Interpretação por regra, sem LLM:**
  - `reservar sala=<id> inicio=<iso> fim=<iso> responsavel=<nome>` abre a Task;
  - `escolha=<id>` ou `escolha=recusar` continua a Task.
- **A ponte**, mapeando cada resultado MCP para um estado da Task:
  - `complete` com reserva → `COMPLETED`, com o artifact `reserva` (JSON da reserva com `politica` igual à versão lida do resource);
  - `input_required` → `INPUT_REQUIRED`, com a mensagem exata `alternativas: <ids, vírgula e espaço>` na ordem do `enum`;
  - recusa (`decline`) → `CANCELED`;
  - `isError` → `FAILED`, com a mensagem exata da tool no `status.message`.
- **O estado pausado fica num mapa em memória** indexado pelo id da Task, fora do objeto Task: `requestState`, chave do `inputRequests`, nome do campo e alternativas da elicitation, argumentos originais e trace-id. O `requestState` nunca aparece no card, no artifact nem em mensagem A2A.

### Fora de escopo (entra em mudanças futuras)

- O README com as quatro seções exigidas (Como rodar, Onde a ponte acontece, Decisões técnicas e Saída do validador), como gerar e exportar o `REQUEST_STATE_SECRET` e a verificação a partir de um clone limpo: mudança `readme-entrega`.
- Streaming, push notifications, `CancelTask`, `ListTasks`, card estendido, autenticação e persistência das Tasks em disco: fora do desafio.

## Capabilities

### New Capabilities
- `agente-host-mcp`: o agente como cliente MCP (descoberta, leitura da política, `_meta`, headers, propagação do `traceparent` e retry com id novo).
- `agente-servidor-a2a`: o agente como servidor A2A v1.0 (card, `SendMessage`, `GetTask`, máquina de estados da Task e recusa em estado terminal).
- `ponte-task-mrtr`: a tradução entre o ciclo MRTR e a Task (pausa, alternativas, guarda opaca do `requestState`, continuação, recusa, falha da tool e isolamento por Task).

### Modified Capabilities
- `projeto-execucao`: ganha o requisito do comando de subida do agente.

## Impact

- Novos arquivos em `agente/` (servidor A2A, cliente MCP e ponte).
- `package.json` e `package-lock.json`: entram `@modelcontextprotocol/client` 2.5.0, `@a2a-js/sdk` 1.3.0 e `express` 5.3.0, com versões exatas, e o script `agente`.
- O servidor MCP não muda.
