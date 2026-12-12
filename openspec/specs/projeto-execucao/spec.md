# projeto-execucao Specification

## Purpose

Define como o projeto Node é instalado e executado a partir de um clone limpo, com versões travadas e sem alterar as pastas do starter que o avaliador usa.

## Requirements

### Requirement: Versões travadas
O projeto MUST declarar todas as dependências com versão exata (sem `^` nem `~`) no `package.json` e versionar o `package-lock.json`. O SDK do MCP MUST ser a linha v2 (`@modelcontextprotocol/server`), alinhada à revisão `2026-07-28`.

#### Scenario: Instalação em clone limpo
- **WHEN** o avaliador roda `npm ci` num clone limpo, com Node.js 20 ou superior
- **THEN** as dependências são instaladas sem erro, exatamente nas versões do `package-lock.json`

### Requirement: Comando de subida do servidor MCP
O projeto SHALL oferecer um comando que sobe o servidor MCP na porta `7301`, sobrescrevível por variável de ambiente com esse valor padrão.

#### Scenario: Subida do servidor MCP
- **WHEN** o avaliador executa o comando de subida do servidor MCP
- **THEN** o endpoint `http://localhost:7301/mcp` passa a responder

### Requirement: Pastas do starter intocadas
O projeto MUST apenas ler `dados/`, e MUST NOT alterar nenhum arquivo de `dados/`, `validador/` ou `exemplos/`.

#### Scenario: Uso completo não altera o starter
- **WHEN** o servidor é usado e reservas são criadas
- **THEN** `git diff upstream/main -- dados/ validador/ exemplos/` fica vazio

### Requirement: Sem LLM
O projeto MUST NOT depender de SDK de provedor de LLM nem chamar modelo de linguagem no caminho de execução.

#### Scenario: Inspeção das dependências
- **WHEN** o `package.json` é inspecionado
- **THEN** não há dependência de SDK de provedor de LLM

### Requirement: Comando de subida do agente
O projeto SHALL oferecer um comando que sobe o agente na porta `7300`, sobrescrevível por variável de ambiente com esse valor padrão, apontando por padrão para o servidor MCP em `http://localhost:7301/mcp`. O agente MUST NOT exigir `REQUEST_STATE_SECRET`.

#### Scenario: Subida do agente
- **WHEN** o avaliador executa `npm run agente` com o servidor MCP no ar
- **THEN** `http://localhost:7300/.well-known/agent-card.json` e `http://localhost:7300/a2a` passam a responder
