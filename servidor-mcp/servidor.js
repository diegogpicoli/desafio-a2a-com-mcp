// Servidor MCP em Streamable HTTP (sem sessão), endpoint único /mcp.
import http from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { criarServidorMcp } from './mcp.js';

const PORTA = Number(process.env.MCP_PORT) || 7301;

const handler = createMcpHandler(() => criarServidorMcp(), { legacy: 'reject' });
const aoRequest = toNodeHandler(handler, {
  onerror: (e) => process.stderr.write(`[mcp] erro ${e?.message ?? e}\n`),
});
const validarHost = localhostHostValidation();
const validarOrigin = localhostOriginValidation();

// Uma linha por request, antes de repassar ao SDK, para os rejeitados também aparecerem.
function registrar(corpo) {
  const msgs = Array.isArray(corpo) ? corpo : [corpo];
  for (const m of msgs) {
    const nome = m?.params?.name ?? m?.params?.uri;
    const traceparent = m?.params?._meta?.traceparent ?? '-';
    process.stderr.write(
      `[mcp] method=${m?.method ?? '-'} id=${m?.id ?? '-'}${nome ? ` name=${nome}` : ''} traceparent=${traceparent}\n`,
    );
  }
}

async function lerCorpo(req) {
  const partes = [];
  for await (const p of req) partes.push(p);
  return Buffer.concat(partes).toString('utf8');
}

async function atender(req, res) {
  try {
    if (!validarHost(req, res) || !validarOrigin(req, res)) return;
    if (new URL(req.url, 'http://localhost').pathname !== '/mcp') {
      res.writeHead(404).end();
      return;
    }
    if (req.method !== 'POST') return await aoRequest(req, res);
    const bruto = await lerCorpo(req);
    let corpo = bruto;
    try {
      corpo = JSON.parse(bruto);
      registrar(corpo);
    } catch {
      process.stderr.write('[mcp] corpo-invalido\n');
    }
    await aoRequest(req, res, corpo);
  } catch (e) {
    process.stderr.write(`[mcp] erro ${e?.message ?? e}\n`);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}

// IPv4 e IPv6 só no loopback: "localhost" responde rápido tanto para quem tenta 127.0.0.1 quanto ::1.
for (const host of ['127.0.0.1', '::1']) {
  const servidor = http.createServer(atender);
  servidor.on('error', (e) => {
    process.stderr.write(`[mcp] nao abriu ${host}:${PORTA}: ${e.message}\n`);
    if (host === '127.0.0.1') process.exit(1);
  });
  servidor.listen(PORTA, host, () => {
    process.stderr.write(`[mcp] escutando em http://${host === '::1' ? '[::1]' : host}:${PORTA}/mcp\n`);
  });
}
