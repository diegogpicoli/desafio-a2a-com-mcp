# recurso-politica Specification

## Purpose

Expõe a política de uso das salas como resource MCP, para que o agente leia a versão da política sem que ela vire uma tool.

## Requirements

### Requirement: Resource da política
O servidor SHALL expor o resource `politica://uso`, com `mimeType` `text/markdown` e o conteúdo exato de `dados/politica-de-uso.md`, cuja primeira linha declara a versão.

#### Scenario: Leitura da política
- **WHEN** o cliente envia `resources/read` com `uri` `politica://uso`
- **THEN** `contents[0]` tem `uri` `politica://uso`, `mimeType` `text/markdown` e um `text` que contém `versao: 2026-11-01`

### Requirement: URI inexistente
`resources/read` de uma URI que não existe MUST devolver erro JSON-RPC `-32602`, nunca `contents` vazio.

#### Scenario: URI desconhecida
- **WHEN** o cliente lê `politica://inexistente`
- **THEN** a resposta tem `error.code` `-32602`
