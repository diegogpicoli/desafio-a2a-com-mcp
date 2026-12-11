// Codec do requestState: HMAC-SHA256 com expiração, do próprio SDK.
// A chave vem só de REQUEST_STATE_SECRET; sem ela (ou com menos de 32 bytes) o processo não sobe.
import { createRequestStateCodec } from '@modelcontextprotocol/server';

const MIN_BYTES = 32;
const TTL_SEGUNDOS = 600; // 10 minutos, dentro da faixa de 5 a 30 exigida

function falhar(motivo) {
  process.stderr.write(
    `[mcp] REQUEST_STATE_SECRET ${motivo}.\n` +
      `[mcp] Gere uma chave com: python -c "import secrets; print(secrets.token_hex(32))"\n` +
      `[mcp] e exporte na variavel de ambiente REQUEST_STATE_SECRET antes de subir o servidor.\n`,
  );
  process.exit(1);
}

// Hexadecimal com 64+ dígitos vira bytes (32 bytes de entropia); o resto vale como UTF-8.
function lerChave() {
  const segredo = process.env.REQUEST_STATE_SECRET;
  if (!segredo) falhar('nao foi definida');
  const chave = /^(?:[0-9a-fA-F]{2}){32,}$/.test(segredo) ? Buffer.from(segredo, 'hex') : Buffer.from(segredo, 'utf8');
  if (chave.length < MIN_BYTES) falhar(`tem menos de ${MIN_BYTES} bytes`);
  return chave;
}

export const codec = createRequestStateCodec({ key: lerChave(), ttlSeconds: TTL_SEGUNDOS });
