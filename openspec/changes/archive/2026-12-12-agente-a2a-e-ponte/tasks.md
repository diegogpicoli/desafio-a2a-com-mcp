# Tasks

## 1. Dependências

- [x] 1.1 Instalar com versão exata `@modelcontextprotocol/client@2.5.0`, `@a2a-js/sdk@1.3.0` e `express@5.3.0` (`npm install --save-exact`), adicionar o script `"agente": "node agente/agente.js"` e conferir que o `package.json` não tem `^` nem `~` e não tem SDK de LLM (design D9)

## 2. Host MCP (`agente/mcp-cliente.js`)

- [x] 2.1 Criar o `Client` em modo manual (design D3): capability `{ elicitation: { form: {} } }`, `inputRequired: { autoFulfill: false }`, `StreamableHTTPClientTransport` em `MCP_URL`, conexão preguiçosa e reconexão depois de uma falha
- [x] 2.2 Implementar `descobrir(trace)` (`listTools`, conferindo `reservar_sala`), `lerPolitica(trace)` (`readResource` de `politica://uso` e extração da versão) e `chamarReserva(args, trace, retomada?)` (`callTool` com `allowInputRequired: true` e, na retomada, `inputResponses` e `requestState` ecoado), cada um passando `_meta.traceparent` quando houver trace (design D5)
- [x] 2.3 Com um script descartável **fora do repositório**, com o servidor MCP no ar: pedir a garagem das 14:00 às 15:00 e conferir que volta o `input_required` cru (chave, `enum` `["sala-fusca", "sala-mirante"]` e `requestState`), depois retomar com `accept` `sala-fusca` e conferir `complete`. No stderr do MCP, conferir o `tools/list` antes do `tools/call`, os dois ids diferentes e o trace-id. Se algo disso falhar, aplicar o plano B do D3 e registrar

## 3. Servidor A2A (`agente/agente.js`)

- [x] 3.1 Montar o card (design D4) e servi-lo em `/.well-known/agent-card.json`, montar o `DefaultRequestHandler` com `InMemoryTaskStore` e o executor, expor `/a2a` pelo `jsonRpcHandler` e escutar em `127.0.0.1` e `::1` na `AGENT_PORT` (padrão 7300). Conferir com `curl` o card contra `exemplos/wire/07`

## 4. A ponte (`agente/ponte.js`)

- [x] 4.1 Implementar a interpretação do texto (design D6) e o executor:
  - Task nova: `SUBMITTED` → `WORKING` → descobrir, ler a política, chamar a reserva;
  - continuação: `WORKING` → retry;
  - o trace-id vem do header e fica guardado com a Task (D5).
- [x] 4.2 Implementar o mapa `pausas` e o mapeamento de resultados da tabela do D7:
  - `COMPLETED` com o artifact `reserva`;
  - `INPUT_REQUIRED` com `alternativas: ...`;
  - `CANCELED` na recusa;
  - `FAILED` com o texto exato da tool ou o erro MCP.

  A entrada sai de `pausas` ao chegar a um estado terminal. O `requestState` nunca vai para log, mensagem ou artifact.
- [x] 4.3 Com `curl`, conferir os corpos de `exemplos/wire/08` (garagem pausa com `alternativas: sala-fusca, sala-mirante`), `09` (`GetTask` em `INPUT_REQUIRED`) e `10` (`escolha=sala-mirante` conclui com o artifact `reserva`, `sala-mirante` e `politica`)

## 5. Verificação pelo validador e pelo fluxo do avaliador

- [x] 5.1 Gerar um segredo de teste **só no ambiente do terminal** (nunca em arquivo, log ou relatório). Subir o servidor MCP e o agente **recém-iniciados**, com o stderr do MCP redirecionado para um arquivo no scratchpad. Rodar `python validador/validar.py --agente http://localhost:7300 --mcp http://localhost:7301` e conferir **36/36 PASS** e código de saída 0. Registrar a saída completa no relatório, mapeando:
  - 21 a 23: card;
  - 24 a 26: sala livre, artifact e `GetTask`;
  - 27 a 30: pausa, ordem, escolha inválida e continuação;
  - 31: Task terminal;
  - 32: recusa;
  - 33: duas pausas;
  - 34: sem vazamento;
  - 35: sala inexistente;
  - 36: determinismo.
- [x] 5.2 **Passos 3, 5 e 6 do fluxo:**
  - `curl` no card;
  - no stderr do MCP, o `tools/list` antes do primeiro `tools/call` do agente;
  - o trace-id impresso pelo validador nas linhas do agente;
  - um par de `tools/call` de uma reserva pausada com ids diferentes.

  Citar as linhas no relatório.
- [x] 5.3 **Passos 7 a 10 do fluxo**, com processos recém-iniciados e `curl`:
  - corpo de `exemplos/wire/08` → `INPUT_REQUIRED` com `alternativas: sala-fusca, sala-mirante`;
  - `escolha=sala-mirante` e `GetTask` → `COMPLETED` com o artifact `reserva` na `sala-mirante` com `politica`;
  - repetir a pausa e enviar `escolha=recusar` → `CANCELED`;
  - `sala=sala-inexistente` → `FAILED` com `Sala inexistente: sala-inexistente` no histórico.
- [x] 5.4 Conferir:
  - `git diff upstream/main -- dados/ validador/ exemplos/` vazio;
  - arquivos novos em LF;
  - nenhum segredo nem `requestState` em arquivo versionado;
  - `agente/` sem `import` de `servidor-mcp/`;
  - no fim, parar **somente os processos que esta tarefa iniciou, pelo PID**, e conferir as portas 7300 e 7301 livres.

## Workflow follow-up

- Revisão pela orquestradora contra os requisitos. Se estiver conforme, arquivar e commitar.
- Próxima mudança: `readme-entrega`, com as quatro seções do README, a saída do validador e a verificação a partir de um clone limpo.
