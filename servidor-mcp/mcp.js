// Fábrica do McpServer: registra as três tools e o resource da política.
import { McpServer, ResourceNotFoundError, acceptedContent, inputRequired, inputResponse } from '@modelcontextprotocol/server';
import * as z from 'zod';
import {
  ERRO_SEM_ALTERNATIVAS,
  URI_POLITICA,
  alternativas,
  conflitos,
  criarReserva,
  lerPolitica,
  listarSalas,
  validar,
  versaoPolitica,
} from './dominio.js';
import { codec } from './estado.js';

const Sala = z.object({
  id: z.string(),
  nome: z.string(),
  capacidade: z.number().int(),
  recursos: z.array(z.string()),
});

const Entrada = { sala: z.string(), inicio: z.string(), fim: z.string() };

const ok = (sc) => ({ content: [{ type: 'text', text: JSON.stringify(sc) }], structuredContent: sc });
const erro = (mensagem) => ({ isError: true, content: [{ type: 'text', text: mensagem }] });

const CHAVE_ESCOLHA = 'escolha_de_sala';
const ESCOLHA = z.object({ sala: z.string() });

// Pausa do MRTR: termina a resposta com a pergunta e sela o pedido inteiro no requestState.
async function pausar(pedido, alts) {
  return inputRequired({
    inputRequests: {
      [CHAVE_ESCOLHA]: inputRequired.elicit({
        message: 'A sala pedida esta ocupada nesse intervalo. Escolha uma alternativa.',
        requestedSchema: {
          type: 'object',
          properties: { sala: { type: 'string', title: 'Sala', description: 'Sala alternativa escolhida', enum: alts } },
          required: ['sala'],
        },
      }),
    },
    requestState: await codec.mint({ t: 'reservar_sala', ...pedido, alternativas: alts }),
  });
}

function reservar(sala, inicio, fim, responsavel) {
  const r = criarReserva(sala, inicio, fim, responsavel);
  return ok({ reserva: r.id, reservado: true, sala, inicio, fim, responsavel, politica: versaoPolitica(), motivo: null });
}

// Pedido novo ou recalculado: reserva se livre, erro se sem alternativas, pausa se há alternativas.
async function tratar(sala, inicio, fim, responsavel) {
  const invalido = validar(sala, inicio, fim);
  if (invalido) return erro(invalido);
  if (conflitos(sala, inicio, fim).length === 0) return reservar(sala, inicio, fim, responsavel);
  const alts = alternativas(sala, inicio, fim);
  if (alts.length === 0) return erro(ERRO_SEM_ALTERNATIVAS);
  return pausar({ sala, inicio, fim, responsavel }, alts);
}

export function criarServidorMcp() {
  const server = new McpServer({ name: 'central-de-salas', version: '1.0.0' }, { requestState: { verify: codec.verify } });

  server.registerTool(
    'listar_salas',
    {
      description: 'Lista todas as salas com capacidade e recursos.',
      inputSchema: z.object({}),
      outputSchema: z.object({ salas: z.array(Sala) }),
    },
    async () => ok({ salas: listarSalas() }),
  );

  server.registerTool(
    'consultar_disponibilidade',
    {
      description: 'Diz se uma sala esta livre no intervalo, e quais reservas conflitam.',
      inputSchema: z.object(Entrada),
      outputSchema: z.object({
        sala: z.string(),
        inicio: z.string(),
        fim: z.string(),
        livre: z.boolean(),
        conflitos: z.array(z.object({ id: z.string(), inicio: z.string(), fim: z.string() })),
      }),
    },
    async ({ sala, inicio, fim }) => {
      const invalido = validar(sala, inicio, fim);
      if (invalido) return erro(invalido);
      const c = conflitos(sala, inicio, fim);
      return ok({ sala, inicio, fim, livre: c.length === 0, conflitos: c });
    },
  );

  server.registerTool(
    'reservar_sala',
    {
      description: 'Reserva uma sala. Se o intervalo estiver ocupado, pergunta qual alternativa usar.',
      inputSchema: z.object({ ...Entrada, responsavel: z.string().min(1) }),
      outputSchema: z.object({
        reserva: z.string().nullable().optional(),
        reservado: z.boolean(),
        sala: z.string().nullable().optional(),
        inicio: z.string().nullable().optional(),
        fim: z.string().nullable().optional(),
        responsavel: z.string().nullable().optional(),
        politica: z.string().nullable().optional(),
        motivo: z.string().nullable().optional(),
      }),
    },
    async ({ sala, inicio, fim, responsavel }, ctx) => {
      const estado = ctx.mcpReq.requestState();
      if (estado === undefined) return tratar(sala, inicio, fim, responsavel);

      // Retry: vale o pedido selado no requestState, nunca os argumentos reenviados.
      if (estado?.t !== 'reservar_sala') return erro('requestState nao pertence a esta tool');
      const pedido = { sala: estado.sala, inicio: estado.inicio, fim: estado.fim, responsavel: estado.responsavel };
      const resposta = inputResponse(ctx.mcpReq.inputResponses, CHAVE_ESCOLHA);
      if (resposta.kind === 'elicit' && resposta.action !== 'accept') {
        return ok({
          reserva: null, reservado: false, sala: null, inicio: null, fim: null,
          responsavel: null, politica: null, motivo: 'recusado',
        });
      }
      const escolha = acceptedContent(ctx.mcpReq.inputResponses, CHAVE_ESCOLHA, ESCOLHA)?.sala;
      if (escolha === undefined || !estado.alternativas.includes(escolha)) {
        // Sem resposta ou sala fora do enum selado: pergunta de novo, com o mesmo pedido.
        return pausar(pedido, estado.alternativas);
      }
      if (conflitos(escolha, pedido.inicio, pedido.fim).length === 0) {
        return reservar(escolha, pedido.inicio, pedido.fim, pedido.responsavel);
      }
      // A escolhida ficou ocupada entre a pausa e o retry: recalcula a partir do pedido selado.
      return tratar(pedido.sala, pedido.inicio, pedido.fim, pedido.responsavel);
    },
  );

  server.registerResource(
    'politica-de-uso',
    URI_POLITICA,
    { title: 'Politica de uso das salas', mimeType: 'text/markdown' },
    async (uri) => {
      if (uri.href !== URI_POLITICA) throw new ResourceNotFoundError(uri.href);
      return { contents: [{ uri: URI_POLITICA, mimeType: 'text/markdown', text: lerPolitica() }] };
    },
  );

  return server;
}
