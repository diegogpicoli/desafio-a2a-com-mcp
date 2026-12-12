# Tasks

## 1. Verificação a partir de um clone limpo

- [x] 1.1 Clonar `origin/main` (https://github.com/diegogpicoli/desafio-a2a-com-mcp.git) numa pasta temporária vazia, **fora** do repositório de trabalho (por exemplo, no scratchpad). No Git Bash, executar exatamente os comandos do design D2:
  - `npm ci`;
  - gerar o segredo de teste **só na variável de ambiente**, nunca em arquivo, log ou relatório;
  - `npm run mcp` com o stderr num arquivo do scratchpad;
  - `npm run agente`.

  Registrar qualquer comando que não funcionou como escrito. Se `python3` não existir no Windows, usar `python` e registrar.
- [x] 1.2 Com os dois processos **recém-iniciados**, rodar o validador a partir do clone e guardar o stdout completo, que é a saída a colar no README. Conferir 36/36 e código de saída 0. Depois, parar **somente os PIDs iniciados por esta tarefa** e apagar a pasta temporária

## 2. README

- [x] 2.1 Substituir o `README.md` do repositório de trabalho pelo README da entrega, conforme o design D1 a D5:
  - título;
  - `Como rodar`, com os comandos do D2 e a variante PowerShell para a variável;
  - `Onde a ponte acontece`, com links relativos para `agente/ponte.js` e `agente/mcp-cliente.js`, as funções `traduzir`, `continuar` e `chamarReserva` e os comentários `IDA DA PONTE` e `VOLTA DA PONTE`;
  - `Decisões técnicas`, com os itens do D4;
  - `Saída do validador`, com a saída da tarefa 1.2 colada sem edição.

  Escrever em pt-BR, sem repetir o enunciado.
- [x] 2.2 Conferir que as funções, arquivos e comentários citados existem (`grep`), que os links relativos apontam para arquivos reais e que nenhum valor de segredo foi escrito (`git grep -nE "REQUEST_STATE_SECRET=[0-9a-fA-F]{16,}"` e busca por hex de 64 dígitos fora do `package-lock.json`)

## 3. Verificação final

- [x] 3.1 Mapear para os critérios:
  - **critério "README com as quatro seções e comandos de um clone limpo":** os quatro títulos presentes, mais a execução da tarefa 1;
  - **passo 1 do fluxo:** clone limpo seguindo só o README;
  - **passo 2:** dois terminais, com o stderr do MCP visível;
  - **passo 4:** validador 36/36;
  - **critério "segredo documentado, nunca o valor":** tarefa 2.2.

  Conferir também `git diff upstream/main -- dados/ validador/ exemplos/` vazio, `README.md` em LF, portas 7300 e 7301 livres e que só o `README.md` mudou no repositório de trabalho (fora de `openspec/`)

## Workflow follow-up

- Revisão pela orquestradora contra os requisitos. Se estiver conforme, arquivar e commitar.
- Depois do push, a orquestradora percorre a checklist de critérios do enunciado item por item.
