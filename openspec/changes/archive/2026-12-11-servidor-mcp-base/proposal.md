# Proposal

## Why

O starter chega com `servidor-mcp/` e `agente/` vazios. O agente e o ciclo de MRTR dependem de um servidor MCP que já responda no contrato do desafio: Streamable HTTP na porta `7301`, `_meta` obrigatório em cada request, as três tools com as regras da política e as mensagens de erro exatas, e o resource da política. Começar pelo servidor segue a ordem sugerida no enunciado (passos 2 a 4) e deixa as verificações 1 a 12 e 20 do validador conferíveis sem agente nenhum.

## What Changes

- Projeto Node.js 20+ em ESM, com `package.json` e `package-lock.json` na raiz. As versões ficam travadas e exatas (`@modelcontextprotocol/server`, `@modelcontextprotocol/node` e `zod`), e há um script `npm run mcp` para subir o servidor.
- Servidor MCP em `servidor-mcp/`, em Streamable HTTP sem sessão, no endpoint único `/mcp` da porta `7301` (configurável por variável de ambiente, com esse valor padrão). Ele usa o handler do SDK v2 para a revisão `2026-07-28` e recusa o tráfego de versões anteriores.
- Rejeição com `-32602` e HTTP `400` de qualquer request sem `io.modelcontextprotocol/protocolVersion` ou sem `io.modelcontextprotocol/clientCapabilities` no `_meta`.
- Capabilities de `tools` e `resources` declaradas.
- Tools:
  - `listar_salas`, com `outputSchema`, devolvendo o mesmo JSON no `structuredContent` e num bloco de texto;
  - `consultar_disponibilidade`, devolvendo `livre` e os conflitos;
  - `reservar_sala` no caminho feliz e no caso sem alternativa;
  - todas com `inputSchema` de objeto, `structuredContent` e os erros de execução com as mensagens exatas do enunciado.
- Módulo de domínio em memória:
  - lê `dados/` só para leitura e cria reservas com ids sequenciais;
  - valida a política na ordem sala, intervalo, janela e duração;
  - detecta conflitos e calcula as salas alternativas pela regra fechada no enunciado.
- Resource `politica://uso`, com `mimeType` `text/markdown` e o conteúdo de `dados/politica-de-uso.md`. Uma URI inexistente devolve `-32602`.
- Log no stderr de cada request recebido, com método, id e `traceparent` quando ele vier no `_meta`, inclusive os requests rejeitados.

### Fora de escopo (entra em mudanças futuras)

- Ciclo de MRTR: `input_required` com elicitation, `requestState` com HMAC (`REQUEST_STATE_SECRET`), `-32021`, retry e recusa. Entra na mudança `mrtr-reserva`. Nesta mudança, um conflito **com** alternativas devolve um erro provisório, marcado no código, que será substituído lá.
- O agente (host MCP e servidor A2A), a ponte e a propagação do `traceparent`: mudança `agente-a2a-e-ponte`.
- README de entrega: mudança `readme-entrega`.

## Capabilities

### New Capabilities
- `projeto-execucao`: instalação e execução do projeto Node (versões travadas, comando de subida, pastas do starter intocadas).
- `servidor-mcp-protocolo`: transporte Streamable HTTP sem sessão, validação do `_meta` por request, capabilities e log de cada request no stderr.
- `ferramentas-salas`: as três tools, as regras da política com as mensagens exatas, a regra de alternativas e a persistência em memória.
- `recurso-politica`: o resource `politica://uso` e o erro para URI inexistente.

### Modified Capabilities
- (nenhuma: ainda não existem specs no projeto)

## Impact

- Novos arquivos: `package.json`, `package-lock.json` e `servidor-mcp/*.js`.
- `dados/`, `validador/` e `exemplos/` são só lidos.
- Dependências novas: `@modelcontextprotocol/server`, `@modelcontextprotocol/node` e `zod`.
