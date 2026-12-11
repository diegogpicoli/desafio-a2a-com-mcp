# Design

## Context

O starter não tem código. Há só os dados (`dados/`), o validador Python (`validador/validar.py`, 36 verificações) e os exemplos de wire (`exemplos/wire/`), que foram capturados de um servidor feito com o SDK Python. Esta mudança usa Node, e onde os SDKs divergem o enunciado aceita as duas formas. O SDK escolhido foi inspecionado instalado: `@modelcontextprotocol/server` 2.5.0, `@modelcontextprotocol/node` 2.1.2 e `zod` 4.6.7. Os pontos relevantes que ele já oferece:

- **`createMcpHandler(factory, { legacy: 'reject' })`:** handler HTTP sem sessão, com um servidor por request, para a revisão `2026-07-28`. Com `legacy: 'reject'` nada é tratado como tráfego das versões anteriores. Segundo a documentação do `isLegacyRequest`, a escada de validação dele já responde `-32602` para envelope ausente ou malformado quando o header `MCP-Protocol-Version` é moderno, e `-32020` para header que não bate com o corpo.
- **`toNodeHandler(handler)`**, de `@modelcontextprotocol/node`, monta o handler num servidor `node:http` e aceita o corpo já lido como terceiro argumento.
- **`McpServer.registerTool(name, { inputSchema, outputSchema }, cb)`** com schemas `zod`, e **`registerResource(name, uri, metadata, cb)`**.
- **`ResourceNotFoundError`** existe. O código que ele produz precisa ser conferido contra o `-32602` exigido.
- **Para a próxima mudança:** `inputRequired`, `createRequestStateCodec` (HMAC-SHA256 com `ttlSeconds`), `ServerOptions.requestState.verify` e `MissingRequiredClientCapabilityError`. Não são usados aqui, mas a estrutura do servidor precisa deixar espaço para eles.

Motivação em `proposal.md`; comportamento em `specs/`.

## Goals / Non-Goals

**Goals:**
- Verificações 1 a 12 e 20 do validador passando com o servidor recém-iniciado.
- Domínio isolado num módulo próprio, que a mudança de MRTR vai reutilizar (conflitos e alternativas).

**Non-Goals:**
- MRTR, `-32021` e `requestState` (mudança `mrtr-reserva`).
- TypeScript, bundler, ORM, banco ou camada de serviços: o enunciado pede explicitamente para não modelar negócio além do necessário.

## Decisions

### D1. Layout e tooling
```
package.json            "type": "module", engines node >=20, deps com versão exata,
                        scripts: "mcp": "node servidor-mcp/servidor.js"
package-lock.json
servidor-mcp/
  servidor.js           HTTP (node:http), log no stderr, createMcpHandler + toNodeHandler
  mcp.js                fábrica do McpServer: registra tools e resource
  dominio.js            dados/, política, conflitos, alternativas, reservas em memória
```
JavaScript ESM puro, sem etapa de build: o enunciado pede ESM, e TypeScript não acrescenta nada à nota. Um único `package.json` na raiz serve aos dois processos, porque o enunciado permite arquivos de apoio na raiz, e o agente entra depois com o script `agente`.
*Alternativa:* um `package.json` por pasta. Duplicaria dependências e o lockfile sem ganho.

### D2. HTTP e porta
- `node:http` com uma função que lê o corpo, faz o log (D4) e repassa o corpo já lido ao handler do SDK via `toNodeHandler(handler)(req, res, body)`.
- **Porta:** `MCP_PORT`, com padrão `7301`.
- **Endereços:** o servidor escuta em `127.0.0.1` **e** em `::1`, para `localhost` responder rápido tanto a clientes que tentam IPv4 primeiro quanto aos que tentam IPv6 primeiro. O validador usa `urllib` do Python, que pode tentar `::1` antes. Ficar só no loopback segue a orientação do SDK para `node:http`. As guardas `localhostHostValidation`/`localhostOriginValidation` do SDK ficam na frente do handler.
- *Alternativa:* `listen` sem host, que vira `::` dual-stack. Expõe o servidor em todas as interfaces sem necessidade.

### D3. Metadados obrigatórios
O primeiro caminho é o do próprio SDK (`legacy: 'reject'`): request sem `protocolVersion` ou sem `clientCapabilities` → `-32602`. A tarefa de verificação confere o código **e** o status `400` (verificações 4 e 5). Se o SDK devolver `-32602` com outro status HTTP, o wrapper do D2 valida o `_meta` antes do SDK e responde `400` com o mesmo erro. Esse desvio fica registrado.

### D4. Log no stderr
Uma linha por request, escrita antes de repassar ao SDK, para os rejeitados também aparecerem:
```
[mcp] method=tools/call id=7 name=reservar_sala traceparent=00-4bf9...-01
```
`traceparent` vem de `params._meta.traceparent`, e o campo aparece como `-` quando não vier. Com `process.stderr.write`, não `console.log`, porque o enunciado pede stderr. Corpo inválido gera uma linha `[mcp] corpo-invalido` e segue para o SDK responder.

### D5. Domínio (`dominio.js`)
- **Carga:** lê `salas.json`, `reservas.json` e `politica-de-uso.md` de `dados/`, resolvendo o caminho a partir do próprio arquivo (`import.meta.url`), não do diretório atual. Só leitura. As reservas iniciais são copiadas para um array em memória.
- **Versão da política:** a primeira linha `versao: X` → `X`.
- **Tempo:** `Date.parse` do ISO 8601 com offset dá o instante. Para a janela, o instante é convertido para o horário de São Paulo com offset fixo de −3h (o Brasil não tem horário de verão desde 2019), e os minutos do dia são comparados: `inicio >= 08:00` e `fim <= 20:00`. Um intervalo que atravesse a meia-noite falha na janela.
- **`validar(sala, inicio, fim)`:** devolve a mensagem exata ou `null`, na ordem sala → intervalo → janela → duração. Com essa ordem, um intervalo invertido dá a mensagem de intervalo, e não a de duração (verificação 12).
- **Conflito:** intervalo semiaberto, `a.inicio < b.fim && b.inicio < a.fim`.
- **`alternativas(sala, inicio, fim)`:** salas ≠ pedida, livres no intervalo, com `capacidade >=` a da pedida, ordenadas por `(capacidade, id)`, no máximo 3.
- **`criarReserva`:** id `res-NNNN` com contador iniciado no maior número existente mais 1 (`res-0003` no início).
- **Responsável:** texto livre, sem validação além de ser string não vazia, conforme o schema.

### D6. Tools
- **Schemas `zod`:** `listar_salas` com `z.object({})`; `consultar_disponibilidade` com `sala`, `inicio` e `fim` como string; `reservar_sala` com os mesmos campos mais `responsavel`.
- **`listar_salas`:** `outputSchema` `z.object({ salas: z.array(Sala) })`. A spec exige `structuredContent` de objeto, então as salas ficam numa chave `salas`. O bloco de texto é `JSON.stringify(structuredContent)`, e a verificação 3 compara exatamente isso.
- **Formato dos resultados:** sucesso → `{ content: [{ type: 'text', text: JSON.stringify(sc) }], structuredContent: sc }`; erro de execução → `{ isError: true, content: [{ type: 'text', text: <mensagem exata> }] }`.
- **`consultar_disponibilidade`:** `sc = { sala, inicio, fim, livre, conflitos: [{ id, inicio, fim }] }`. Não expõe o responsável dos conflitos, porque o enunciado não pede.
- **`reservar_sala`:**
  1. valida;
  2. se o intervalo estiver livre, cria a reserva e devolve `{ reserva, reservado: true, sala, inicio, fim, responsavel, politica }`;
  3. se houver conflito sem alternativas, devolve o erro `Sem alternativas disponiveis no intervalo`;
  4. se houver conflito **com** alternativas, devolve um erro provisório `MRTR pendente` com um comentário `// substituído pela mudança mrtr-reserva`. Nunca reserva.

### D7. Resource
`registerResource('politica-de-uso', 'politica://uso', { mimeType: 'text/markdown' }, () => ({ contents: [{ uri: 'politica://uso', mimeType: 'text/markdown', text }] }))`, com o arquivo relido a cada leitura, que é barato e evita cache. Para URI inexistente, a tarefa confere o código que o SDK devolve. Se não for `-32602`, um handler de leitura explícito lança o erro com `-32602`.

### D8. Tool inexistente
É o comportamento padrão do SDK. A tarefa confere que a chamada é recusada (por `-32602` ou `isError`), e as duas formas são aceitas.

## Risks / Trade-offs

- **[O SDK responder `-32602` sem HTTP `400` para `_meta` ausente]** → plano B no wrapper (D3), sem reescrever protocolo.
- **[`ResourceNotFoundError` com código diferente de `-32602`]** → lançar o erro com o código certo (D7).
- **[O texto do erro chegar prefixado pelo SDK, como `Error executing tool ...:`]** → o enunciado aceita prefixo, e a mensagem exata continua presente.
- **[O erro provisório de conflito com alternativas ser entregue por engano]** → o marcador no código e a próxima mudança removem o stub. A verificação 13 falha até lá, o que é esperado nesta mudança.
- **[Rodar o validador duas vezes sem reiniciar dá falso negativo]** → o próprio README do validador avisa. As tarefas reiniciam o servidor antes de cada rodada.
