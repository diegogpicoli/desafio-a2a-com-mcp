# documentacao-entrega Specification

## Purpose

Definir o README da entrega: título e as quatro seções exigidas pelo desafio (como rodar, onde a ponte acontece, decisões técnicas e saída do validador), com comandos verificados a partir de um clone limpo e sem nenhum valor de segredo.

## Requirements

### Requirement: Quatro seções obrigatórias
O `README.md` MUST substituir o enunciado do starter e MUST conter as seções `Como rodar`, `Onde a ponte acontece`, `Decisões técnicas` e `Saída do validador`.

#### Scenario: Inspeção do README
- **WHEN** o avaliador abre o `README.md` do fork
- **THEN** encontra as quatro seções com esses títulos, e o texto do enunciado não está mais lá

### Requirement: Comandos a partir de um clone limpo
A seção `Como rodar` MUST trazer os comandos exatos para instalar, subir o servidor MCP e o agente em terminais separados e rodar o validador. Seguidos num clone limpo, eles MUST levar o validador a 36/36 com código de saída 0.

#### Scenario: Avaliador segue só o README
- **WHEN** o fork é clonado numa pasta vazia e só os comandos do README são executados
- **THEN** os dois processos sobem nas portas 7301 e 7300, e o validador termina com 36 PASS e código de saída 0

### Requirement: Segredo documentado sem valor
O README MUST explicar como gerar e exportar `REQUEST_STATE_SECRET` com no mínimo 32 bytes. O repositório MUST NOT conter nenhum valor real dessa chave.

#### Scenario: Busca por segredo
- **WHEN** o repositório é inspecionado em busca de um valor atribuído a `REQUEST_STATE_SECRET`
- **THEN** só aparece o comando de geração, nunca um valor literal

### Requirement: Ponte localizada no código
A seção `Onde a ponte acontece` MUST apontar o ponto do código em que o `input_required` do MCP vira `TASK_STATE_INPUT_REQUIRED` e o ponto em que o `requestState` volta ao servidor, com nomes de arquivo e de função que existem.

#### Scenario: Seguir o apontamento
- **WHEN** o avaliador abre os arquivos e funções citados
- **THEN** encontra a conversão para `TASK_STATE_INPUT_REQUIRED` e o retry que ecoa o `requestState`

### Requirement: Decisões técnicas declaradas
A seção `Decisões técnicas` MUST dizer como o `requestState` é protegido, por quanto tempo ele vale e onde fica guardado o estado das Tasks.

#### Scenario: Leitura das decisões
- **WHEN** o avaliador lê a seção
- **THEN** encontra o mecanismo de integridade (HMAC com chave de `REQUEST_STATE_SECRET`), a validade de 10 minutos e o armazenamento em memória das Tasks e das pausas

### Requirement: Saída real do validador
A seção `Saída do validador` MUST trazer, num bloco de código, a saída completa de uma execução real com os dois processos recém-iniciados, terminando em 36 aprovações e nenhuma falha.

#### Scenario: Conferência da saída
- **WHEN** o avaliador lê o bloco
- **THEN** vê a linha do trace-id, as 36 linhas `PASS` e o resumo `36 passaram, 0 falharam, de 36 verificacoes`
