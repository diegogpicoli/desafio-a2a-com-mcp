## ADDED Requirements

### Requirement: Comando de subida do agente
O projeto SHALL oferecer um comando que sobe o agente na porta `7300`, sobrescrevível por variável de ambiente com esse valor padrão, apontando por padrão para o servidor MCP em `http://localhost:7301/mcp`. O agente MUST NOT exigir `REQUEST_STATE_SECRET`.

#### Scenario: Subida do agente
- **WHEN** o avaliador executa `npm run agente` com o servidor MCP no ar
- **THEN** `http://localhost:7300/.well-known/agent-card.json` e `http://localhost:7300/a2a` passam a responder
