# ciclo-mrtr Specification

## Purpose

Define o ciclo multi-round-trip (MRTR) da reserva em conflito: o servidor termina a resposta pedindo uma escolha, sela o pedido num `requestState` protegido e conclui no retry, sem guardar estado entre as rodadas.

## Requirements

### Requirement: Pausa com input_required
Quando o intervalo pedido em `reservar_sala` conflita e existem alternativas, o resultado MUST ter `resultType` `input_required`, um `inputRequests` com uma única entrada (uma elicitation `elicitation/create` em `mode` `form`) e um `requestState` presente. Nenhuma reserva é criada.

#### Scenario: Garagem ocupada
- **WHEN** o cliente, declarando `{"elicitation": {"form": {}}}`, pede a `sala-garagem` das 14:00 às 15:00 de 2026-11-03
- **THEN** o resultado tem `resultType` `input_required`, uma única chave em `inputRequests` com `method` `elicitation/create` e `params.mode` `form`, e um `requestState` não vazio

### Requirement: Schema plano com as alternativas
O `requestedSchema` da elicitation MUST ser plano (`type: object`), com uma propriedade `sala` do tipo string restrita, por `enum`, às alternativas calculadas pela regra, na mesma ordem, e com `sala` obrigatória.

#### Scenario: Ordem das alternativas
- **WHEN** a pausa da garagem das 14:00 às 15:00 é inspecionada
- **THEN** `properties.sala.enum` é `["sala-fusca", "sala-mirante"]`

### Requirement: Capability de elicitation exigida
Se o cliente não declarou a capability de elicitation em form mode no `_meta`, um pedido que levaria à pausa MUST ser recusado com erro `-32021`, com `data.requiredCapabilities` listando o que faltou, e HTTP `400`. Nenhuma reserva é criada.

#### Scenario: Cliente sem elicitation
- **WHEN** o mesmo conflito chega com `io.modelcontextprotocol/clientCapabilities` igual a `{}`
- **THEN** a resposta tem `error.code` `-32021`, `error.data.requiredCapabilities` presente e status HTTP `400`

### Requirement: Integridade do requestState
O `requestState` MUST ser protegido por integridade com HMAC (ou AEAD), com uma chave lida da variável de ambiente `REQUEST_STATE_SECRET` com no mínimo 32 bytes, nunca do código. Um estado adulterado, malformado ou expirado MUST ser rejeitado com erro `-32602`, sem executar a tool.

#### Scenario: Estado adulterado
- **WHEN** o cliente faz o retry trocando caracteres do `requestState`
- **THEN** a resposta tem `error.code` `-32602` e nenhuma reserva é criada

#### Scenario: Segredo ausente ou curto
- **WHEN** o servidor é iniciado sem `REQUEST_STATE_SECRET` ou com menos de 32 bytes
- **THEN** o processo não sobe e informa no stderr como gerar a chave

### Requirement: Expiração do requestState
O `requestState` MUST carregar uma expiração entre 5 e 30 minutos a partir da pausa. Depois disso, o retry MUST ser rejeitado com `-32602`.

#### Scenario: Estado expirado
- **GIVEN** um `requestState` emitido há mais tempo que a validade configurada
- **WHEN** o cliente faz o retry com ele
- **THEN** a resposta tem `error.code` `-32602`

### Requirement: Estado carrega o pedido inteiro
O `requestState` MUST selar tudo o que o servidor precisa para concluir (sala, início, fim, responsável e alternativas oferecidas). O servidor MUST NOT guardar nada em memória entre a pausa e o retry, de modo que um retry válido funcione mesmo depois de o processo ser reiniciado com a mesma chave.

#### Scenario: Retry depois de reiniciar o servidor
- **GIVEN** um `requestState` obtido numa pausa e o servidor reiniciado em seguida com o mesmo `REQUEST_STATE_SECRET`
- **WHEN** o cliente faz o retry aceitando uma alternativa
- **THEN** a reserva é concluída com `resultType` `complete`

### Requirement: Retry aceito conclui a reserva com os valores selados
Um retry com `inputResponses` na mesma chave, `action` `accept`, `content.sala` entre as alternativas seladas e `requestState` válido MUST concluir a reserva na sala escolhida, com `resultType` `complete`, sem `isError`. Ele usa o intervalo e o responsável **selados**, e os argumentos reenviados pelo cliente MUST NOT tomar efeito.

#### Scenario: Retry com a alternativa escolhida
- **GIVEN** uma pausa para a `sala-fusca` das 16:00 às 17:00 com alternativas `sala-garagem` e `sala-mirante`
- **WHEN** o retry aceita `sala-garagem`
- **THEN** o resultado é `complete`, sem `isError`, e o `structuredContent` tem `reservado: true` e `sala` `sala-garagem`

#### Scenario: Argumentos adulterados no retry
- **GIVEN** uma pausa para a `sala-garagem` das 09:00 às 10:00 com responsável `Doc`
- **WHEN** o retry reenvia `arguments` com `sala-mirante`, 13:00 a 14:00 e responsável `Biff`, aceitando `sala-fusca`
- **THEN** a reserva criada é da `sala-fusca`, das 09:00 às 10:00, com responsável `Doc`

### Requirement: Escolha fora das alternativas
Um retry com `accept` e uma sala fora das alternativas seladas MUST NOT reservar. O servidor MUST pedir a escolha de novo, com uma nova pausa.

#### Scenario: Sala não oferecida
- **WHEN** o retry aceita uma sala que não estava no `enum`
- **THEN** nenhuma reserva é criada e o resultado é um novo `input_required`

### Requirement: Recusa conclui sem reservar
Um retry com `action` `decline` ou `cancel` MUST concluir com `resultType` `complete`, sem `isError`, com `structuredContent` contendo `reservado: false` e um `motivo`, sem criar reserva.

#### Scenario: Recusa da escolha
- **WHEN** o retry da pausa da garagem traz `{"action": "decline"}`
- **THEN** o resultado é `complete`, `isError` ausente ou `false`, e `structuredContent.reservado` é `false`, com `motivo`

### Requirement: Alternativa ocupada entre a pausa e o retry
Se a sala escolhida deixou de estar livre entre a pausa e o retry, o servidor MUST NOT criar reserva sobreposta. Ele MUST recalcular: com novas alternativas, faz uma nova pausa; sem nenhuma, devolve `Sem alternativas disponiveis no intervalo` com `isError: true`.

#### Scenario: Escolha que ficou ocupada
- **GIVEN** duas pausas para a `sala-garagem` das 14:00 às 15:00, e a primeira concluída com `sala-mirante`
- **WHEN** o retry da segunda também aceita `sala-mirante`
- **THEN** nenhuma reserva sobreposta é criada, e o resultado é uma nova pausa ou o erro de falta de alternativas
