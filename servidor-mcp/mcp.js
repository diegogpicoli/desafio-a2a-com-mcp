// Fábrica do McpServer: registra as três tools e o resource da política.
import { McpServer, ResourceNotFoundError } from '@modelcontextprotocol/server';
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

const Sala = z.object({
  id: z.string(),
  nome: z.string(),
  capacidade: z.number().int(),
  recursos: z.array(z.string()),
});

const Entrada = { sala: z.string(), inicio: z.string(), fim: z.string() };

const ok = (sc) => ({ content: [{ type: 'text', text: JSON.stringify(sc) }], structuredContent: sc });
const erro = (mensagem) => ({ isError: true, content: [{ type: 'text', text: mensagem }] });

export function criarServidorMcp() {
  const server = new McpServer({ name: 'central-de-salas', version: '1.0.0' });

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
    async ({ sala, inicio, fim, responsavel }) => {
      const invalido = validar(sala, inicio, fim);
      if (invalido) return erro(invalido);
      if (conflitos(sala, inicio, fim).length === 0) {
        const r = criarReserva(sala, inicio, fim, responsavel);
        return ok({ reserva: r.id, reservado: true, sala, inicio, fim, responsavel, politica: versaoPolitica() });
      }
      if (alternativas(sala, inicio, fim).length === 0) return erro(ERRO_SEM_ALTERNATIVAS);
      // STUB provisório: o ciclo de MRTR (input_required + requestState) entra na mudança
      // `mrtr-reserva`, que substitui esta linha. Nunca reserva.
      return erro('MRTR pendente');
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
