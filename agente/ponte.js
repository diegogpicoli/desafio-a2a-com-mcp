// A ponte: o executor A2A que traduz o ciclo MRTR do MCP nos estados da Task.
// Sem regra de sala aqui: conflito, politica e alternativas sao decisao do servidor MCP.
import { randomUUID } from 'node:crypto';
import { Role, TaskState } from '@a2a-js/sdk';
import { AgentEvent, STATE_HEADERS_KEY } from '@a2a-js/sdk/server';
import { chamarReserva, descobrir, lerPolitica } from './mcp-cliente.js';

const PEDIDO = /^reservar\s+sala=(\S+)\s+inicio=(\S+)\s+fim=(\S+)\s+responsavel=(.+)$/;
const ESCOLHA = /^escolha=(\S+)$/;
const TRACEPARENT = /^00-([0-9a-f]{32})-[0-9a-f]{16}-([0-9a-f]{2})$/;
const PEDIDO_INVALIDO = 'Pedido invalido: use reservar sala=<id> inicio=<iso8601> fim=<iso8601> responsavel=<nome>';

// taskId -> { requestState, chave, campo, alternativas, argumentos, politica, trace }.
// Unico lugar onde o requestState mora: fora da Task, nunca aberto, logado ou serializado.
const pausas = new Map();

const texto = (valor) => ({ content: { $case: 'text', value: valor }, filename: '', mediaType: '' });

const falha = (mensagem) => ({ estado: TaskState.TASK_STATE_FAILED, mensagem });

const pergunta = (alternativas) => ({
  estado: TaskState.TASK_STATE_INPUT_REQUIRED,
  mensagem: `alternativas: ${alternativas.join(', ')}`,
});

function lerTrace(context) {
  const casou = TRACEPARENT.exec(context.state.get(STATE_HEADERS_KEY)?.traceparent ?? '');
  return casou ? { traceId: casou[1], flags: casou[2] } : undefined;
}

// Resultado do tools/call -> desfecho da Task.
function traduzir(taskId, resultado, dados) {
  // IDA DA PONTE: o input_required do MCP vira TASK_STATE_INPUT_REQUIRED.
  if (resultado.resultType === 'input_required') {
    const [[chave, pedido]] = Object.entries(resultado.inputRequests);
    const [campo, { enum: alternativas }] = Object.entries(pedido.params.requestedSchema.properties).find(
      ([, propriedade]) => propriedade.enum,
    );
    pausas.set(taskId, { ...dados, requestState: resultado.requestState, chave, campo, alternativas });
    return pergunta(alternativas);
  }
  if (resultado.isError) return falha(resultado.content.map((c) => c.text).join('\n'));

  const { reservado, reserva, sala, inicio, fim, responsavel } = resultado.structuredContent;
  if (!reservado) return { estado: TaskState.TASK_STATE_CANCELED, mensagem: 'Reserva recusada.' };
  return {
    estado: TaskState.TASK_STATE_COMPLETED,
    mensagem: `Reserva ${reserva} confirmada na ${sala}.`,
    artifact: {
      artifactId: randomUUID(),
      name: 'reserva',
      description: '',
      parts: [texto(JSON.stringify({ reserva, sala, inicio, fim, responsavel, politica: dados.politica }))],
      extensions: [],
    },
  };
}

// Task nova: descobre a tool, le a politica e pede a reserva.
async function abrir(taskId, entrada, trace) {
  const casou = PEDIDO.exec(entrada);
  if (!casou) return falha(PEDIDO_INVALIDO);
  const [, sala, inicio, fim, responsavel] = casou;
  const argumentos = { sala, inicio, fim, responsavel };

  await descobrir(trace);
  const politica = await lerPolitica(trace);
  const resultado = await chamarReserva(argumentos, trace);
  return traduzir(taskId, resultado, { argumentos, politica, trace });
}

// Task pausada: a escolha do cliente A2A vira o retry do mesmo tools/call.
async function continuar(taskId, entrada, traceDoHeader) {
  const pausa = pausas.get(taskId);
  const escolha = ESCOLHA.exec(entrada)?.[1];
  // Fora do formato: nada a mandar ao servidor, a pergunta continua a mesma.
  if (!escolha) return pergunta(pausa.alternativas);

  const resposta =
    escolha === 'recusar' ? { action: 'decline' } : { action: 'accept', content: { [pausa.campo]: escolha } };
  // VOLTA DA PONTE: o requestState guardado e ecoado ao servidor, com id de JSON-RPC novo.
  const resultado = await chamarReserva(pausa.argumentos, traceDoHeader ?? pausa.trace, {
    inputResponses: { [pausa.chave]: resposta },
    requestState: pausa.requestState,
  });
  return traduzir(taskId, resultado, pausa);
}

export const executorDaPonte = {
  async execute({ taskId, contextId, userMessage, task, context }, eventBus) {
    const status = (estado, mensagem) => ({
      state: estado,
      timestamp: new Date().toISOString(),
      message:
        mensagem === undefined
          ? undefined
          : {
              messageId: randomUUID(),
              taskId,
              contextId,
              role: Role.ROLE_AGENT,
              parts: [texto(mensagem)],
              extensions: [],
              referenceTaskIds: [],
            },
    });
    const publicar = (estado, mensagem) =>
      eventBus.publish(AgentEvent.statusUpdate({ taskId, contextId, status: status(estado, mensagem) }));

    if (!task) {
      // O historico fica vazio aqui: o SDK acrescenta a mensagem do usuario.
      const nova = { id: taskId, contextId, status: status(TaskState.TASK_STATE_SUBMITTED), history: [], artifacts: [] };
      eventBus.publish(AgentEvent.task(nova));
    }
    publicar(TaskState.TASK_STATE_WORKING);

    const entrada = userMessage.parts
      .map((p) => (p.content?.$case === 'text' ? p.content.value : ''))
      .join('')
      .trim();
    const trace = lerTrace(context);

    let desfecho;
    try {
      desfecho = task ? await continuar(taskId, entrada, trace) : await abrir(taskId, entrada, trace);
    } catch (e) {
      desfecho = falha(`Falha no servidor MCP: ${e.message}`);
    }

    // Estado terminal encerra a pausa.
    if (desfecho.estado !== TaskState.TASK_STATE_INPUT_REQUIRED) pausas.delete(taskId);
    if (desfecho.artifact) {
      eventBus.publish(
        AgentEvent.artifactUpdate({ taskId, contextId, artifact: desfecho.artifact, append: false, lastChunk: true }),
      );
    }
    publicar(desfecho.estado, desfecho.mensagem);
  },
};
