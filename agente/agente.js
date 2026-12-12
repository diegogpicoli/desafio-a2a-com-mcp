// Servidor A2A v1.0 (JSON-RPC): Agent Card no well-known e endpoint /a2a.
import http from 'node:http';
import express from 'express';
import { DefaultRequestHandler, InMemoryTaskStore, defaultServerCallContextBuilder } from '@a2a-js/sdk/server';
import { UserBuilder, agentCardHandler, jsonRpcHandler } from '@a2a-js/sdk/server/express';
import { executorDaPonte } from './ponte.js';

const PORTA = Number(process.env.AGENT_PORT) || 7300;
const VERSAO_A2A = '1.0';

const card = {
  name: 'Central de Salas',
  description: 'Reserva salas de reuniao da Hill Valley Tech.',
  provider: { organization: 'Hill Valley Tech', url: 'https://hillvalley.example' },
  version: '1.0.0',
  supportedInterfaces: [{ url: `http://localhost:${PORTA}/a2a`, protocolBinding: 'JSONRPC', protocolVersion: VERSAO_A2A }],
  capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false },
  defaultInputModes: ['text/plain'],
  defaultOutputModes: ['text/plain'],
  skills: [
    {
      id: 'reservar-sala',
      name: 'Reservar sala',
      description: 'Reserva uma sala em um intervalo. Se houver conflito, pergunta qual alternativa usar.',
      tags: ['salas', 'agenda'],
      inputModes: ['text/plain'],
      outputModes: ['text/plain'],
      examples: [
        'reservar sala=sala-garagem inicio=2026-11-03T14:00:00-03:00 fim=2026-11-03T15:00:00-03:00 responsavel=Marty',
      ],
    },
  ],
};

const requestHandler = new DefaultRequestHandler(card, new InMemoryTaskStore(), executorDaPonte);

const app = express();
app.use('/.well-known/agent-card.json', agentCardHandler({ agentCardProvider: requestHandler }));
app.use(
  '/a2a',
  jsonRpcHandler({
    requestHandler,
    userBuilder: UserBuilder.noAuthentication,
    // Sem o header A2A-Version o SDK assume 0.3 e recusa. Aqui so existe a 1.0, e os
    // exemplos e o validador do desafio nao mandam o header.
    contextBuilder: (opcoes) =>
      defaultServerCallContextBuilder({ ...opcoes, requestedVersion: opcoes.requestedVersion ?? VERSAO_A2A }),
  }),
);

// IPv4 e IPv6 so no loopback, como o servidor MCP.
for (const host of ['127.0.0.1', '::1']) {
  const servidor = http.createServer(app);
  servidor.on('error', (e) => {
    process.stderr.write(`[agente] nao abriu ${host}:${PORTA}: ${e.message}\n`);
    if (host === '127.0.0.1') process.exit(1);
  });
  servidor.listen(PORTA, host, () => {
    process.stderr.write(`[agente] escutando em http://${host === '::1' ? '[::1]' : host}:${PORTA}/a2a\n`);
  });
}
