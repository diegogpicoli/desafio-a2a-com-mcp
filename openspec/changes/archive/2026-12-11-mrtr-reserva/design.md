# Design

## Context

Estado atual: `servidor-mcp/` (mudança `servidor-mcp-base`, arquivada). `dominio.js` já calcula `conflitos` e `alternativas`, e `reservar_sala` devolve o stub `MRTR pendente` no conflito com alternativas. O SDK instalado (`@modelcontextprotocol/server` 2.5.0) foi lido no código-fonte e oferece o MRTR de primeira classe:

- **`inputRequired({ inputRequests, requestState })`** e **`inputRequired.elicit({ message, requestedSchema })`:** montam o resultado `input_required` e a elicitation em form mode. `requestedSchema` aceita JSON Schema de fio.
- **Checagem automática de capability:** ao receber um resultado `input_required`, o SDK confere se o cliente declarou a capability exigida por cada entrada (`elicitation.form` para a elicitation em form mode). Se faltar, lança `MissingRequiredClientCapabilityError`: `-32021`, `data.requiredCapabilities` e, segundo a documentação, HTTP `400` (trecho em `dist/mcp-*.mjs`, `_inputRequestCapabilityView` / `missingClientCapabilities`).
- **`createRequestStateCodec({ key, ttlSeconds })`:** HMAC-SHA256, fio `v1.<b64url(payload+exp)>.<b64url(mac)>`, `mint(payload)` e `verify(state)`. A chave precisa de pelo menos 32 bytes, senão lança `RangeError` na construção. Por padrão o estado vale 600 s. O codec é assinado, não cifrado: o payload fica legível, o que o enunciado aceita.
- **`ServerOptions.requestState.verify`:** gancho que roda **antes** do handler em toda rodada com `requestState`. Se lançar, o SDK responde `-32602` com a mensagem fixa `Invalid or expired requestState`. O valor resolvido é o payload, entregue ao handler por `ctx.mcpReq.requestState()`.
- **`ctx.mcpReq.inputResponses`:** as respostas do cliente por chave. **`acceptedContent(inputResponses, key, schema)`** lê o `content` de uma resposta `accept` validada.

Motivação em `proposal.md`; comportamento em `specs/`.

## Goals / Non-Goals

**Goals:**
- Verificações 13 a 19 do validador, mantendo 1 a 12 e 20.
- Passos 11, 12 e 13 do fluxo do avaliador: estado adulterado, retry depois de reiniciar o servidor, conflito sem capability.
- Usar o mecanismo do SDK, sem reescrever protocolo.

**Non-Goals:**
- Cifrar o `requestState` (opcional pelo enunciado: o que se testa é a integridade).
- Vincular o estado a um principal autenticado (`bind`), porque autenticação está fora de escopo.

## Decisions

### D1. Codec e segredo (`servidor-mcp/estado.js`)
- Lê `process.env.REQUEST_STATE_SECRET` na subida. Se estiver ausente ou tiver menos de 32 bytes, escreve no stderr como gerar a chave (`python -c "import secrets; print(secrets.token_hex(32))"`) e encerra com código 1. Não há valor padrão nem fallback aleatório.
- **Conversão da chave:** se a string for hexadecimal com 64 ou mais dígitos, é convertida para bytes (`Buffer.from(hex, 'hex')`, 32 bytes de entropia). Caso contrário, vale como UTF-8 com no mínimo 32 bytes. Isso aceita o comando sugerido pelo enunciado (`token_hex(32)`) sem perder entropia.
- `codec = createRequestStateCodec({ key, ttlSeconds: 600 })`: 10 minutos, dentro da faixa de 5 a 30 exigida.
- **Por que o codec do SDK:** o enunciado diz que os dois SDKs oferecem um utilitário pronto, e este faz a comparação em tempo constante e falha fechado.
- *Alternativa descartada:* HMAC à mão com `node:crypto`. Mais código para fazer o que o SDK já faz.

### D2. Ligação ao servidor
`new McpServer(info, { requestState: { verify: codec.verify } })`. Um único codec do processo é compartilhado pela fábrica, e o servidor continua sendo criado por request.
- Estado adulterado, malformado ou expirado → `-32602` pelo próprio SDK, antes do handler (verificação 17 e passo 11).
- Como o `verify` roda antes do handler, um estado válido apresentado a outra tool só seria ignorado por ela, porque só `reservar_sala` lê o estado. O payload também registra a tool (`t: 'reservar_sala'`), e `reservar_sala` só aceita payloads com essa marca.

### D3. Payload selado
```js
{ t: 'reservar_sala', sala, inicio, fim, responsavel, alternativas: [...ids] }
```
É tudo o que o retry precisa, e nada fica em memória entre a pausa e o retry. Por isso o retry funciona depois de reiniciar o servidor, desde que o `REQUEST_STATE_SECRET` seja o mesmo (passo 12). A expiração (`exp`) é posta pelo codec.

### D4. Fluxo de `reservar_sala`
```
estado = ctx.mcpReq.requestState()          // payload já verificado, ou undefined
se estado (é retry):
    usar sala/inicio/fim/responsavel DO ESTADO (ignorar args reenviados)   -> verificação 18
    resposta = ctx.mcpReq.inputResponses?.[CHAVE]
    action decline|cancel  -> complete { reservado:false, motivo:'recusado', ... }   -> verificação 19
    action accept e content.sala ∈ estado.alternativas:
        se a sala escolhida está livre: cria a reserva nela -> complete      -> verificação 16
        senão: recalcula como pedido novo (pausa nova ou "Sem alternativas")
    qualquer outro caso (sem resposta, sala fora do enum): pausa de novo com o mesmo pedido
senão (pedido novo):
    validar -> erro exato; livre -> reserva; conflito sem alternativa -> "Sem alternativas..."
    conflito com alternativas -> pausa
pausa(pedido, alts):
    return inputRequired({
      inputRequests: { [CHAVE]: inputRequired.elicit({ message, requestedSchema }) },
      requestState: await codec.mint({ t:'reservar_sala', ...pedido, alternativas: alts })
    })
```
- **`CHAVE`:** `'escolha_de_sala'`. A chave é do servidor, e o cliente a devolve igual. O enunciado não fixa o texto.
- **`message`:** `A sala pedida esta ocupada nesse intervalo. Escolha uma alternativa.`
- **`requestedSchema`:** JSON Schema de fio, escrito à mão para controlar o `enum`: `{ type:'object', properties:{ sala:{ type:'string', title:'Sala', description:'Sala alternativa escolhida', enum: alts } }, required:['sala'] }`. Com uma só alternativa continua `enum` de um item, o que o enunciado aceita.
- **Leitura do `accept`:** com `acceptedContent(ctx.mcpReq.inputResponses, CHAVE, z.object({ sala: z.string() }))`. `decline` e `cancel` são lidos de `inputResponses[CHAVE].action`.
- **Capability:** nenhum código nosso. O SDK lança o `-32021` ao ver o resultado `input_required` com elicitation para um cliente sem `elicitation.form` (verificação 15 e passo 13). Como `mint` e `inputRequired` não gravam nada, nenhuma reserva é criada.
- **Recusa:** devolve `{ reserva:null, reservado:false, sala:null, inicio:null, fim:null, responsavel:null, politica:null, motivo:'recusado' }`, igual a `exemplos/wire/11`. O `outputSchema` atual já aceita esses campos como `nullable`.
- **Pausa dentro de um retry** (escolha inválida ou alternativa que ficou ocupada): o novo `requestState` é cunhado de novo, com nova expiração.

### D5. Remoção do stub
A linha `return erro('MRTR pendente')` e o comentário provisório saem. Nenhum outro uso do stub existe.

## Risks / Trade-offs

- **[O SDK responder `-32021` sem HTTP `400`]** → a documentação da classe diz `400`, e a tarefa confere. Se não for, o wrapper HTTP mapeia o código `-32021` para `400`, desvio que fica registrado.
- **[`acceptedContent` não ler o formato que o validador envia, `{action, content}` puro]** → `droppedInputResponseKeys` aponta o problema, e a tarefa confere com o corpo literal das verificações 16, 18 e 19.
- **[O avaliador gerar o segredo com `token_hex(32)` e a conversão hex reduzir os bytes]** → 64 dígitos hex viram 32 bytes, exatamente o mínimo. Strings não-hex usam UTF-8, e 32 caracteres ASCII também dão 32 bytes.
- **[Estado legível pelo cliente]** → aceito pelo enunciado ("o conteúdo pode ser legível, o que não pode é ser adulterável"). O payload não carrega segredo.
- **[Verificação 18 com estado legítimo mas argumentos trocados]** → o caminho de retry nunca lê `args`, só o estado selado.
