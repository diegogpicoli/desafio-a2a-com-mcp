# servidor-mcp-protocolo Specification

## Purpose

Define o transporte e as regras de protocolo do servidor MCP: Streamable HTTP sem sessão, metadados obrigatórios em cada request e o registro de cada request no stderr.

## Requirements

### Requirement: Streamable HTTP em endpoint único
O servidor MUST atender MCP em Streamable HTTP no endpoint único `/mcp` da porta `7301`, na revisão `2026-07-28`, sem sessão de protocolo. Cada request MUST ser tratado só com o que ele próprio carrega.

#### Scenario: Descoberta das tools
- **WHEN** um cliente envia `tools/list` com o `_meta` completo para `http://localhost:7301/mcp`
- **THEN** a resposta é `200` com as tools `listar_salas`, `consultar_disponibilidade` e `reservar_sala`

### Requirement: Metadados obrigatórios por request
Todo request MUST trazer no `_meta` os campos `io.modelcontextprotocol/protocolVersion` e `io.modelcontextprotocol/clientCapabilities`. Um request sem algum deles MUST ser rejeitado com erro JSON-RPC `-32602` e HTTP `400`, sem inferir valores de requests anteriores.

#### Scenario: Sem protocolVersion
- **WHEN** um `tools/call` chega sem `io.modelcontextprotocol/protocolVersion` no `_meta`
- **THEN** a resposta tem `error.code` `-32602` e status HTTP `400`

#### Scenario: Sem clientCapabilities
- **WHEN** um `tools/call` chega sem `io.modelcontextprotocol/clientCapabilities` no `_meta`
- **THEN** a resposta tem `error.code` `-32602` e status HTTP `400`

### Requirement: Capabilities declaradas
O servidor SHALL declarar as capabilities `tools` e `resources`.

#### Scenario: Capabilities anunciadas
- **WHEN** o servidor responde à descoberta
- **THEN** as capabilities de `tools` e `resources` estão presentes

### Requirement: Tool inexistente recusada
Um `tools/call` de uma tool não registrada MUST ser recusado, por erro de protocolo `-32602` ou por resultado com `isError: true`.

#### Scenario: Tool desconhecida
- **WHEN** um cliente chama `tools/call` com `name` `voar_delorean`
- **THEN** a chamada é recusada com `-32602` ou com `isError: true`

### Requirement: Log de cada request no stderr
Cada request recebido MUST ser registrado no stderr do processo, numa linha com, no mínimo, o método JSON-RPC, o `id` e o valor do `traceparent` quando ele vier no `_meta`. Requests rejeitados também são registrados.

#### Scenario: Request com traceparent
- **WHEN** chega um `tools/call` com `id` 7 e `traceparent` `00-4bf9...-01` no `_meta`
- **THEN** o stderr ganha uma linha com `tools/call`, `7` e o `traceparent` completo

#### Scenario: Request rejeitado
- **WHEN** chega um request sem `protocolVersion` no `_meta`
- **THEN** ele também aparece no stderr com método e `id`
