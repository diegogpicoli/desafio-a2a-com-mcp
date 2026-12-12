# Proposal

## Why

O código está completo, com 36/36 no validador, mas o `README.md` ainda é o enunciado do starter. O desafio exige substituí-lo pela documentação da entrega, com quatro seções: Como rodar, Onde a ponte acontece, Decisões técnicas e Saída do validador. O avaliador começa clonando o fork numa pasta limpa e seguindo **apenas** o README (passos 1 e 2 do fluxo). Esta mudança fecha o critério "O README tem as quatro seções exigidas, e os comandos funcionam a partir de um clone limpo" e o passo 4 do fluxo, rodado a partir do README.

## What Changes

- **`README.md` substituído** pela documentação da entrega, em pt-BR, com só as quatro seções exigidas e um título:
  - **Como rodar:**
    - pré-requisitos (Node 20+, Python 3.10+);
    - `npm ci`;
    - como gerar e exportar o `REQUEST_STATE_SECRET` com `python3 -c "import secrets; print(secrets.token_hex(32))"`, sem nenhum valor real;
    - `npm run mcp` num terminal e `npm run agente` em outro;
    - o comando do validador.

    Os comandos ficam no formato bash do enunciado, com a variante PowerShell só para exportar a variável.
  - **Onde a ponte acontece:** um parágrafo apontando `traduzir` em `agente/ponte.js`, onde o `input_required` vira `TASK_STATE_INPUT_REQUIRED` e o `requestState` é guardado, e `continuar` mais `chamarReserva` (`agente/mcp-cliente.js`), onde o `requestState` volta ao servidor num `tools/call` com id novo.
  - **Decisões técnicas:**
    - a proteção do `requestState`: HMAC-SHA256 pelo `createRequestStateCodec` do SDK, chave de `REQUEST_STATE_SECRET` e rejeição com `-32602` antes da tool;
    - a validade de 10 minutos;
    - o que vai selado no estado, e por que ele sobrevive a um restart;
    - onde ficam as Tasks (`InMemoryTaskStore` do `@a2a-js/sdk`) e as pausas (mapa por Task em `agente/ponte.js`);
    - os três ajustes de configuração dos SDKs registrados na mudança anterior.
  - **Saída do validador:** a saída completa da última execução, com os dois processos recém-iniciados, num bloco de código.
- **Verificação a partir de um clone limpo:** o fork é clonado numa pasta temporária, só o README é seguido e o validador é rodado. Essa execução é a que vai colada no README.

### Fora de escopo

- Qualquer mudança de código em `servidor-mcp/` ou `agente/`. Se a verificação do clone limpo revelar um defeito, ele vai num ajuste à parte, não nesta mudança.
- Scripts de subida, `.env.example`, Docker ou outras conveniências que o desafio não pede.
- Esta é a última mudança planejada. Depois dela vem só a conferência final da checklist pela orquestradora.

## Capabilities

### New Capabilities
- `documentacao-entrega`: o conteúdo obrigatório do README da entrega e a garantia de que os comandos funcionam a partir de um clone limpo.

### Modified Capabilities
- (nenhuma)

## Impact

- `README.md` reescrito. Nenhum outro arquivo do projeto muda.
