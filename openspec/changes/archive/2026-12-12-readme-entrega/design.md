# Design

## Context

- **Código entregue:** `servidor-mcp/` (porta 7301, `npm run mcp`, exige `REQUEST_STATE_SECRET`) e `agente/` (porta 7300, `npm run agente`). Validador com 36/36.
- **Pontos da ponte no código:**
  - `agente/ponte.js`, função `traduzir`, comentário `IDA DA PONTE`: o `input_required` vira `TASK_STATE_INPUT_REQUIRED`, e a entrada é gravada no mapa `pausas`;
  - `agente/ponte.js`, função `continuar`, comentário `VOLTA DA PONTE`: o `requestState` guardado vai em `chamarReserva` (`agente/mcp-cliente.js`), que faz o `tools/call` com id novo.
- **Pontos do `requestState` no servidor:**
  - `servidor-mcp/estado.js`: `createRequestStateCodec`, `ttlSeconds` 600, chave lida de `REQUEST_STATE_SECRET`;
  - `servidor-mcp/mcp.js`: `codec.mint` na pausa e `requestState.verify` no `McpServer`.
- O README atual é o enunciado do starter, que o desafio manda substituir.

## Goals / Non-Goals

**Goals:**
- O README com as quatro seções, seguível por quem só tem o clone limpo.
- A saída colada ser a de uma execução real feita a partir desse clone.

**Non-Goals:**
- Repetir o enunciado, explicar MCP ou A2A em geral, ou documentar o que o desafio não pede.

## Decisions

### D1. Estrutura do README
- Título: `# A Ponte: agente A2A com MCP por dentro`, com uma frase dizendo o que há no repositório.
- As quatro seções seguem os nomes exatos do enunciado: `## Como rodar`, `## Onde a ponte acontece`, `## Decisões técnicas` e `## Saída do validador`.
- Nada além disso: nem badges, nem índice, nem um resumo do enunciado.

### D2. Como rodar
- **Pré-requisitos:** Node.js 20+ e Python 3.10+, só para o validador.
- **Comandos, em bash, como no enunciado:**
  ```bash
  git clone <url do fork> && cd desafio-a2a-com-mcp
  npm ci
  # terminal 1: servidor MCP (o stderr mostra método, id e traceparent de cada request)
  export REQUEST_STATE_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
  npm run mcp
  # terminal 2: agente
  npm run agente
  # terminal 3: validador
  python3 validador/validar.py --agente http://localhost:7300 --mcp http://localhost:7301
  ```
  A URL do fork pode ser a pública do repositório.
- **PowerShell:** uma linha alternativa para exportar o segredo:
  ```powershell
  $env:REQUEST_STATE_SECRET = python -c "import secrets; print(secrets.token_hex(32))"
  ```
- **Notas curtas:**
  - o segredo tem pelo menos 32 bytes e nunca vai para o repositório (o `.env` está no `.gitignore`);
  - só o servidor MCP precisa dele;
  - para o retry funcionar depois de reiniciar o servidor, é preciso reiniciar com o mesmo segredo;
  - portas e URL podem ser trocadas com `MCP_PORT`, `AGENT_PORT` e `MCP_URL`.

### D3. Onde a ponte acontece
Um parágrafo, como pede o enunciado, com links relativos para os arquivos. Ele nomeia as funções e os comentários `IDA DA PONTE` e `VOLTA DA PONTE`, e não usa números de linha, que mudam com qualquer edição. Fecha com uma frase dizendo que o agente nunca abre o `requestState`, só o guarda e o ecoa.

### D4. Decisões técnicas
Itens curtos:
- **Proteção do `requestState`:**
  - HMAC-SHA256 pelo `createRequestStateCodec` do SDK do MCP, com comparação em tempo constante;
  - a chave vem de `REQUEST_STATE_SECRET`: 64 dígitos hex viram 32 bytes, e qualquer outro valor vale como UTF-8 com no mínimo 32 bytes;
  - sem a variável, o processo não sobe;
  - o estado é assinado, não cifrado;
  - adulterado, malformado ou expirado → `-32602`, pelo gancho `requestState.verify` do `McpServer`, antes de a tool rodar.
- **Validade:** 10 minutos (`ttlSeconds: 600`).
- **O que vai selado:** a tool, sala, início, fim, responsável e as alternativas oferecidas. O retry usa os valores selados e ignora argumentos reenviados. Nada fica em memória entre a pausa e o retry, por isso o retry funciona depois de reiniciar o servidor.
- **Estado das Tasks:** em memória no agente.
  - As Tasks ficam no `InMemoryTaskStore` do `@a2a-js/sdk`.
  - A pausa de cada Task (`requestState`, chave, alternativas, argumentos, política e trace-id) fica num `Map` indexado pelo id da Task em `agente/ponte.js`, fora do objeto Task. Por isso ela nunca aparece em resposta A2A.
  - As reservas ficam em memória no servidor MCP.
- **SDKs e ajustes:**
  - versões exatas: `@modelcontextprotocol/server` 2.5.0, `@modelcontextprotocol/client` 2.5.0 em modo manual de MRTR, `@a2a-js/sdk` 1.3.0 e `express` 5.3.0;
  - os três ajustes de configuração registrados em `openspec/changes/archive/2026-12-12-agente-a2a-e-ponte/design.md`: versão fixada em `2026-07-28`, `cacheMode: 'bypass'` e `A2A-Version` padrão `1.0`.
- **OpenSpec:** uma linha dizendo que o desenvolvimento seguiu SDD com OpenSpec, com as specs em `openspec/specs/`.

### D5. Saída do validador
A saída completa, do stdout, da execução feita a partir do clone limpo, com os processos recém-iniciados, colada num bloco de código sem edição. Ela inclui a linha do trace-id e o resumo `36 passaram, 0 falharam`. A saída não contém o segredo, porque o validador não o conhece.

### D6. Verificação a partir do clone limpo
- Clonar `origin/main` numa pasta temporária fora do repositório e seguir só o README.
- Em Windows, usar Git Bash para os comandos bash. Se `python3` não existir, usar `python` e registrar isso no relatório. O README continua com `python3`, como no enunciado.
- Como o README novo só existe no working tree, e não no `origin/main` clonado, o clone verifica os comandos e a saída é colada no README do repositório de trabalho. Os comandos não dependem do conteúdo do README.

## Risks / Trade-offs

- **[A saída colada envelhecer]:** se algum código mudar depois, o validador tem que ser rodado de novo e a saída substituída. Aqui o código está congelado.
- **[Diferença de shell no avaliador]:** o enunciado usa `python3` e bash, e o README segue isso. O PowerShell aparece como alternativa só para a variável.
