# Proposal

## Why

`reservar_sala` hoje devolve um erro provisório (`MRTR pendente`) quando a sala pedida está ocupada e existem alternativas. É o ponto central do lado do servidor no desafio. O transporte não tem sessão nem canal de volta, então o servidor não pode perguntar nada ao cliente no meio da execução. Ele termina a resposta com `input_required`, levando a pergunta (uma elicitation em form mode) e um `requestState` assinado com tudo o que precisa para concluir depois. O cliente volta com um request novo. O avaliador cobra esse ciclo nas verificações 13 a 19 do validador e nos passos 11 a 13 do fluxo: adulterar o estado, reiniciar o servidor entre a pausa e o retry, e omitir a capability de elicitation.

## What Changes

- **`reservar_sala` em conflito com alternativas** responde `resultType: input_required`, com:
  - uma única entrada em `inputRequests`, que é uma elicitation `elicitation/create` em `mode: form` e tem `requestedSchema` plano com a propriedade `sala` restrita às alternativas, na ordem da regra;
  - um `requestState`.
- **`requestState` protegido por HMAC-SHA256 com expiração de 10 minutos**, pelo utilitário do próprio SDK (`createRequestStateCodec`). A chave vem da variável de ambiente `REQUEST_STATE_SECRET`, com no mínimo 32 bytes, e o processo não sobe sem ela. O estado sela o pedido original (sala, intervalo, responsável) e as alternativas oferecidas. Nada fica guardado em memória entre a pausa e o retry, então o retry funciona mesmo depois de reiniciar o servidor.
- **Estado adulterado, expirado ou malformado** é rejeitado com `-32602` pelo gancho de verificação do SDK, antes de a tool rodar.
- **Cliente sem a capability de elicitation em form mode** recebe `-32021` com `data.requiredCapabilities` e HTTP `400`, sem nenhuma reserva criada.
- **Retry** (`inputResponses` com a mesma chave e o `requestState` ecoado):
  - `accept` com uma sala das alternativas conclui a reserva **com os valores selados**, ignorando os argumentos reenviados;
  - `decline` ou `cancel` conclui sem reservar, com `reservado: false` e um `motivo`, sem `isError`.
- O stub `MRTR pendente` é removido.

### Fora de escopo (entra em mudanças futuras)

- O agente que pausa a Task A2A, guarda o `requestState` e faz o retry com id novo, e a propagação do `traceparent`: mudança `agente-a2a-e-ponte`.
- Documentar no README como gerar e exportar o `REQUEST_STATE_SECRET`: mudança `readme-entrega`. Nesta mudança, o comando de geração aparece só na mensagem de erro de subida.

## Capabilities

### New Capabilities
- `ciclo-mrtr`: o ciclo multi-round-trip da reserva em conflito (pausa com elicitation, integridade e expiração do estado, checagem da capability, retry, recusa e independência de restart).

### Modified Capabilities
- (nenhuma: os requisitos de `ferramentas-salas` continuam valendo. O caminho com alternativas não tinha requisito próprio, só o stub, e passa a ser coberto por `ciclo-mrtr`.)

## Impact

- `servidor-mcp/mcp.js`: `reservar_sala` ganha o caminho `input_required` e o retry, e o `McpServer` passa a receber o `requestState.verify`.
- Novo `servidor-mcp/estado.js` (ou equivalente): monta o codec a partir de `REQUEST_STATE_SECRET`.
- O comando de subida do servidor passa a exigir `REQUEST_STATE_SECRET` no ambiente.
- Nenhuma dependência nova: tudo vem de `@modelcontextprotocol/server` 2.5.0.
