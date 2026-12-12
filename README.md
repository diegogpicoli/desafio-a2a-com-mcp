# A Ponte: agente A2A com MCP por dentro

Este repositório tem um servidor MCP de reserva de salas (`servidor-mcp/`) e um agente A2A que o consome por dentro (`agente/`), os dois em Node.

## Como rodar

Pré-requisitos: Node.js 20+ e Python 3.10+ (só para o validador).

```bash
git clone https://github.com/diegogpicoli/desafio-a2a-com-mcp && cd desafio-a2a-com-mcp
npm ci

# terminal 1: servidor MCP (o stderr mostra método, id e traceparent de cada request)
export REQUEST_STATE_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
npm run mcp

# terminal 2: agente
npm run agente

# terminal 3: validador
python3 validador/validar.py --agente http://localhost:7300 --mcp http://localhost:7301
```

Os três terminais ficam na pasta do repositório. No PowerShell, exporte o segredo assim, antes do `npm run mcp`:

```powershell
$env:REQUEST_STATE_SECRET = python -c "import secrets; print(secrets.token_hex(32))"
```

- O segredo tem pelo menos 32 bytes e nunca vai para o repositório (o `.env` está no `.gitignore`).
- Só o servidor MCP precisa dele.
- Para um retry funcionar depois de reiniciar o servidor MCP, reinicie com o mesmo segredo.
- Portas e URL podem ser trocadas com `MCP_PORT` (padrão `7301`), `AGENT_PORT` (padrão `7300`) e `MCP_URL` (endereço do servidor MCP usado pelo agente, padrão `http://localhost:7301/mcp`).

## Onde a ponte acontece

A ida está em [`agente/ponte.js`](agente/ponte.js), na função `traduzir`, no comentário `IDA DA PONTE`: quando o servidor MCP responde `input_required`, o agente guarda o `requestState` ligado à Task e a leva a `TASK_STATE_INPUT_REQUIRED`, com as alternativas na mensagem. A volta está no mesmo arquivo, na função `continuar`, no comentário `VOLTA DA PONTE`: a escolha do cliente A2A vira `inputResponses`, e o `requestState` guardado volta ao servidor por `chamarReserva` ([`agente/mcp-cliente.js`](agente/mcp-cliente.js)), num `tools/call` com id de JSON-RPC novo. O agente nunca abre o `requestState`: só o guarda e o ecoa.

## Decisões técnicas

**Proteção do `requestState`**

- HMAC-SHA256 pelo `createRequestStateCodec` do SDK do MCP, com comparação em tempo constante.
- A chave vem de `REQUEST_STATE_SECRET`: um valor hexadecimal com 64 dígitos ou mais vira bytes (64 dígitos são 32 bytes), e qualquer outro valor vale como UTF-8, com no mínimo 32 bytes. Sem a variável, o servidor MCP não sobe.
- O estado é assinado, não cifrado.
- Estado adulterado, malformado ou expirado é rejeitado com `-32602`, pelo gancho `requestState.verify` do `McpServer`, antes de a tool rodar.

**Validade**

- 10 minutos (`ttlSeconds: 600`).

**O que vai selado no estado**

- A tool, a sala, o início, o fim, o responsável e as alternativas oferecidas.
- O retry usa os valores selados e ignora os argumentos reenviados.
- O servidor não guarda nada em memória sobre a pausa, por isso o retry funciona depois de reiniciá-lo com o mesmo segredo.

**Estado das Tasks**

- Tudo em memória. As Tasks ficam no `InMemoryTaskStore` do `@a2a-js/sdk`.
- A pausa de cada Task (`requestState`, chave, alternativas, argumentos, versão da política e trace-id) fica num `Map` indexado pelo id da Task em `agente/ponte.js`, fora do objeto Task. Por isso ela nunca aparece em uma resposta A2A.
- As reservas ficam em memória no servidor MCP.

**SDKs e ajustes**

- Versões exatas: `@modelcontextprotocol/server` 2.5.0, `@modelcontextprotocol/client` 2.5.0 (em modo manual de MRTR), `@a2a-js/sdk` 1.3.0 e `express` 5.3.0.
- Três ajustes de configuração, registrados no [design da mudança do agente](openspec/changes/archive/2026-12-12-agente-a2a-e-ponte/design.md):
  - no cliente MCP, a versão do protocolo fixada em `2026-07-28`;
  - no cliente MCP, `cacheMode: 'bypass'` no `tools/list` e no `resources/read`;
  - no servidor A2A, `A2A-Version` assumida como `1.0` quando o header falta.

O desenvolvimento seguiu SDD com OpenSpec, com as specs em [`openspec/specs/`](openspec/specs/).

## Saída do validador

Execução a partir de um clone limpo, com os dois processos recém-iniciados:

```text
trace-id desta execucao: 7a00f294107554851fa3f00fa876d2e1
procure esse valor no stderr do servidor MCP para conferir a propagacao do traceparent.

PASS 01 tools/list traz as tres tools
PASS 02 toda tool tem inputSchema de objeto
PASS 03 listar_salas devolve structuredContent e o mesmo JSON em texto
PASS 04 _meta sem protocolVersion devolve -32602 e HTTP 400
PASS 05 _meta sem clientCapabilities devolve -32602 e HTTP 400
PASS 06 tool inexistente e recusada, por -32602 ou por isError
PASS 07 resources/read de politica://uso devolve a politica
PASS 08 resources/read de URI inexistente devolve -32602
PASS 09 sala inexistente devolve isError com a mensagem exata
PASS 10 fora da janela devolve isError com a mensagem exata
PASS 11 duracao acima de 2h devolve isError com a mensagem exata
PASS 12 intervalo invertido devolve isError com a mensagem exata
PASS 13 conflito devolve input_required com inputRequests e requestState
PASS 14 a elicitation e form mode e oferece as alternativas na ordem certa
PASS 15 conflito sem a capability elicitation devolve -32021 e HTTP 400
PASS 16 retry com inputResponses e requestState conclui a reserva
PASS 17 requestState adulterado e rejeitado com -32602
PASS 18 argumentos adulterados no retry nao tomam efeito
PASS 19 recusa conclui sem reservar e sem isError
PASS 20 conflito sem alternativa possivel devolve isError com a mensagem exata

PASS 21 agent card responde 200 no well-known com JSON
PASS 22 o card declara a interface JSON-RPC com url e versao 1.0
PASS 23 o card declara a skill reservar-sala
PASS 24 SendMessage com sala livre conclui a Task
PASS 25 o artifact chama reserva e traz a versao da politica
PASS 26 GetTask devolve id, contextId e estado corrente
PASS 27 SendMessage com sala ocupada pausa a Task
PASS 28 a Task pausada lista as alternativas na ordem certa
PASS 29 escolha fora do enum mantem a Task pausada
PASS 30 a continuacao conclui a Task na sala escolhida
PASS 31 SendMessage em Task terminal e recusado
PASS 32 a recusa termina a Task em CANCELED
PASS 33 duas Tasks pausadas ao mesmo tempo concluem cada uma com a sua reserva
PASS 34 nenhuma resposta A2A carrega o requestState
PASS 35 sala inexistente termina a Task em FAILED com a mensagem da tool
PASS 36 o agente e deterministico: o mesmo pedido produz a mesma pausa

resumo: 36 passaram, 0 falharam, de 36 verificacoes
```
