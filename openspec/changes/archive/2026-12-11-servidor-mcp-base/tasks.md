# Tasks

## 1. Projeto

- [x] 1.1 Criar o `package.json` na raiz (`"type": "module"`, `engines.node >=20`, `private: true`) com `@modelcontextprotocol/server@2.5.0`, `@modelcontextprotocol/node@2.1.2` e `zod@4.6.7` em versão **exata** e o script `mcp`; gerar o `package-lock.json` e verificar que `npm ci` instala sem erro e que o `package.json` não tem `^` nem `~`
- [x] 1.2 Verificar que o `.gitignore` do starter já cobre `node_modules/` e que `git status` não mostra `node_modules`

## 2. Domínio

- [x] 2.1 Implementar `servidor-mcp/dominio.js` (design D5: carga de `dados/` por `import.meta.url`, versão da política, validação na ordem sala → intervalo → janela → duração com as mensagens exatas, conflito semiaberto, alternativas, `criarReserva` com `res-0003` em diante) e verificar com um script descartável: os 4 erros nos casos das verificações 9 a 12, `alternativas('sala-garagem', 14h, 15h)` = `['sala-fusca', 'sala-mirante']`, mirante ocupado sem alternativas, e `2026-11-01` como versão

## 3. Servidor MCP

- [x] 3.1 Implementar `servidor-mcp/mcp.js` com a fábrica do `McpServer`, as três tools (design D6, com o stub marcado para conflito com alternativas) e o resource (design D7), e `servidor-mcp/servidor.js` com `node:http`, guardas de localhost, `createMcpHandler(factory, { legacy: 'reject' })`, `toNodeHandler` e escuta em `127.0.0.1` e `::1` na `MCP_PORT` (padrão 7301); verificar que `npm run mcp` sobe e que `tools/list` responde com as três tools via `curl` usando o corpo de `exemplos/wire/01-tools-list.json`
- [x] 3.2 Implementar o log no stderr (design D4) e verificar que um request com `traceparent` no `_meta` gera a linha com método, id e traceparent, e que um request rejeitado também aparece
- [x] 3.3 Conferir o comportamento do SDK em cada ponto de risco do design: `_meta` sem `protocolVersion` e sem `clientCapabilities` → `-32602` **e** HTTP `400` (se não, aplicar o plano B do D3); `resources/read` de URI inexistente → `-32602` (se não, aplicar o D7); tool inexistente recusada. Registrar no relatório o que o SDK fez sozinho e o que precisou de ajuste
- [x] 3.4 Verificar o tempo de resposta em `localhost` a partir do Python (`urllib`), bem abaixo de 0,5 s

## 4. Verificação pelo validador e pelo fluxo do avaliador

- [x] 4.1 Com o servidor **recém-iniciado** (e sem agente), rodar `python validador/validar.py --agente http://localhost:7300 --mcp http://localhost:7301` e conferir PASS nas verificações **1 a 12 e 20**. As 13 a 19 (MRTR) e 21 a 36 (agente) falham, como esperado nesta mudança. Registrar a saída completa no relatório
- [x] 4.2 **Passo 5 do fluxo do avaliador (parte do servidor):** conferir no stderr do servidor, depois do 4.1, as linhas dos requests do validador com método e id, e o `traceparent` com o trace-id impresso na primeira linha do validador (a verificação 13 envia `traceparent`)
- [x] 4.3 Conferir que `git diff upstream/main -- dados/ validador/ exemplos/` está vazio, que todos os arquivos novos estão com quebra de linha LF, e parar o servidor no fim (porta 7301 livre)

## Workflow follow-up

- Revisão pela orquestradora contra os requisitos; se conforme, arquivar e commitar.
- Próxima mudança: `mrtr-reserva` (verificações 13 a 19, restart com `requestState` válido, `-32021`).
