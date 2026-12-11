# Tasks

## 1. Segredo e codec

- [x] 1.1 Criar `servidor-mcp/estado.js` (design D1): ler `REQUEST_STATE_SECRET`, converter hex de 64+ dígitos para bytes, exigir no mínimo 32 bytes, criar `createRequestStateCodec({ key, ttlSeconds: 600 })`; sem o segredo, o processo escreve no stderr como gerar a chave e sai com código 1. Verificar subindo sem a variável (sai com a mensagem), com uma chave curta (sai) e com `token_hex(32)` (sobe)
- [x] 1.2 Ligar `codec.verify` em `new McpServer(info, { requestState: { verify } })` (design D2) e verificar que não há nenhum segredo literal no código (`git grep -n` por valores hex longos e por `REQUEST_STATE_SECRET=` com valor)

## 2. Ciclo MRTR em `reservar_sala`

- [x] 2.1 Implementar a pausa (design D4): `inputRequired` com uma única entrada `escolha_de_sala`, `inputRequired.elicit` com a mensagem e o `requestedSchema` plano com `enum` das alternativas, e `requestState` cunhado com o payload do D3; remover o stub `MRTR pendente` (D5). Verificar com `curl` usando o corpo de `exemplos/wire/03` que a resposta é `input_required` com `enum` `["sala-fusca", "sala-mirante"]` e um `requestState` no formato `v1.`
- [x] 2.2 Implementar o retry (design D4): estado verificado vindo de `ctx.mcpReq.requestState()`, uso dos valores selados, `accept` com sala nas alternativas → reserva; `decline`/`cancel` → `reservado: false` com `motivo`; escolha fora do enum ou sem resposta → nova pausa; alternativa que ficou ocupada → recálculo. Verificar com `curl` os corpos de `exemplos/wire/04` (accept) e `11` (decline), substituindo a chave e o `requestState` pelos que o servidor devolveu
- [x] 2.3 Verificar o `-32021`: o corpo de `exemplos/wire/06` (sem elicitation) devolve `-32021`, `data.requiredCapabilities` e HTTP `400`, e nenhuma reserva é criada. Se o HTTP não for `400`, aplicar o plano B do design e registrar

## 3. Verificação pelo validador e pelo fluxo do avaliador

- [x] 3.1 Com o servidor **recém-iniciado** (com `REQUEST_STATE_SECRET` exportado), rodar o validador e conferir PASS nas verificações **1 a 20**. As de 21 a 36 (agente) falham, como esperado. Registrar a saída completa no relatório
- [x] 3.2 **Passo 11 do fluxo:** pegar o `requestState` do servidor com o corpo de `exemplos/wire/03`, trocar um caractere no meio e reenviar como retry → `-32602`
- [x] 3.3 **Passo 12 do fluxo:** pegar um `requestState` válido, **reiniciar o processo do servidor** com o mesmo `REQUEST_STATE_SECRET` e enviar o retry aceitando `sala-fusca` → reserva concluída com `resultType` `complete`
- [x] 3.4 **Passo 13 do fluxo:** repetir o conflito sem declarar `elicitation` → `-32021` com HTTP `400`
- [x] 3.5 Verificar a expiração: com um script descartável que crie um codec com o mesmo segredo e `ttlSeconds: 1`, cunhe um payload, espere 2 s e envie como retry → `-32602`. Não mudar o TTL do código
- [x] 3.6 Conferir que `git diff upstream/main -- dados/ validador/ exemplos/` está vazio, que os arquivos estão em LF e parar o servidor no fim (porta 7301 livre)

## Workflow follow-up

- Revisão pela orquestradora contra os requisitos; se conforme, arquivar e commitar.
- Próxima mudança: `agente-a2a-e-ponte` (verificações 21 a 36, `traceparent`, retry com id novo).
