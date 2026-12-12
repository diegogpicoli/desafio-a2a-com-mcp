// Host MCP: fala com o servidor por HTTP e devolve o input_required cru (MRTR manual).
import { randomBytes } from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const MCP_URL = process.env.MCP_URL || 'http://localhost:7301/mcp';
const TOOL_RESERVA = 'reservar_sala';
const URI_POLITICA = 'politica://uso';

// Sempre vai ao servidor. Sem guardar o tools/list, o SDK tambem nao valida o outputSchema
// no callTool, o que rejeitaria o input_required (ele nao tem structuredContent).
const SEM_CACHE = { cacheMode: 'bypass' };

let conexao = null;

async function abrirConexao() {
  const cliente = new Client(
    { name: 'agente-central-de-salas', version: '1.0.0' },
    {
      capabilities: { elicitation: { form: {} } },
      // Modo manual: quem responde a elicitation e o cliente A2A, nunca o SDK.
      inputRequired: { autoFulfill: false },
      // O padrao do SDK e o protocolo antigo, que o servidor recusa.
      versionNegotiation: { mode: { pin: '2026-07-28' } },
    },
  );
  await cliente.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));
  return cliente;
}

// Conexao preguicosa: abre no primeiro uso e, depois de qualquer falha, de novo no proximo.
// O cliente antigo nao e fechado, para nao abortar requests de outras Tasks em andamento.
async function usar(operacao) {
  conexao ??= abrirConexao();
  const atual = conexao;
  try {
    return await operacao(await atual);
  } catch (e) {
    if (conexao === atual) conexao = null;
    throw e;
  }
}

// _meta do trace context: mesmo trace-id da Task, span-id novo a cada request.
function comTrace(trace) {
  if (!trace) return {};
  const span = randomBytes(8).toString('hex');
  return { _meta: { traceparent: `00-${trace.traceId}-${span}-${trace.flags}` } };
}

export async function descobrir(trace) {
  const { tools } = await usar((c) => c.listTools(comTrace(trace), SEM_CACHE));
  if (!tools.some((t) => t.name === TOOL_RESERVA)) {
    throw new Error(`tool ${TOOL_RESERVA} ausente no tools/list`);
  }
}

export async function lerPolitica(trace) {
  const { contents } = await usar((c) => c.readResource({ uri: URI_POLITICA, ...comTrace(trace) }, SEM_CACHE));
  const versao = /^versao:\s*(\S+)/.exec(contents[0]?.text ?? '')?.[1];
  if (!versao) throw new Error(`versao ausente na primeira linha de ${URI_POLITICA}`);
  return versao;
}

// retomada = { inputResponses, requestState }, com o requestState ecoado como veio.
export function chamarReserva(argumentos, trace, retomada) {
  const params = { name: TOOL_RESERVA, arguments: argumentos, ...retomada, ...comTrace(trace) };
  return usar((c) => c.callTool(params, { allowInputRequired: true }));
}
