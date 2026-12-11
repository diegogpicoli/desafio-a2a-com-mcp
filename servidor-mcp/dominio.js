// Domínio das salas: dados de dados/ (só leitura), política, conflitos,
// alternativas e reservas em memória. Não conhece MCP.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR_DADOS = fileURLToPath(new URL('../dados/', import.meta.url));
const lerDados = (arquivo) => readFileSync(DIR_DADOS + arquivo, 'utf8');

const salas = JSON.parse(lerDados('salas.json'));
const reservas = JSON.parse(lerDados('reservas.json')).map((r) => ({ ...r }));

export const URI_POLITICA = 'politica://uso';

// Relido a cada chamada: é barato e evita cache.
export const lerPolitica = () => lerDados('politica-de-uso.md');
export const versaoPolitica = () => /^versao:\s*(\S+)/.exec(lerPolitica())?.[1] ?? '';

export const listarSalas = () => salas.map((s) => ({ ...s, recursos: [...s.recursos] }));

const ERRO_INTERVALO = 'Intervalo invalido: fim deve ser posterior a inicio';
const ERRO_JANELA = 'Fora da janela de uso: a politica permite reservas entre 08:00 e 20:00';
const ERRO_DURACAO = 'Duracao acima do limite: a politica permite no maximo 2 horas';
export const ERRO_SEM_ALTERNATIVAS = 'Sem alternativas disponiveis no intervalo';

const HORA_MS = 3_600_000;
const SP_OFFSET_MS = -3 * HORA_MS; // São Paulo: -03:00 fixo (sem horário de verão desde 2019)

const minutosDoDia = (ms) => Math.floor((((ms + SP_OFFSET_MS) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);

// Devolve a mensagem exata da primeira regra violada (sala → intervalo → janela → duração) ou null.
export function validar(sala, inicio, fim) {
  if (!salas.some((s) => s.id === sala)) return `Sala inexistente: ${sala}`;
  const ini = Date.parse(inicio);
  const f = Date.parse(fim);
  if (Number.isNaN(ini) || Number.isNaN(f) || f <= ini) return ERRO_INTERVALO;
  const dia = (ms) => Math.floor((ms + SP_OFFSET_MS) / 86_400_000);
  if (dia(ini) !== dia(f - 1) || minutosDoDia(ini) < 8 * 60 || minutosDoDia(f - 1) >= 20 * 60) return ERRO_JANELA;
  if (f - ini > 2 * HORA_MS) return ERRO_DURACAO;
  return null;
}

// Intervalos semiabertos: encostar (fim de um == início do outro) não conflita.
export function conflitos(sala, inicio, fim) {
  const ini = Date.parse(inicio);
  const f = Date.parse(fim);
  return reservas
    .filter((r) => r.sala === sala && ini < Date.parse(r.fim) && Date.parse(r.inicio) < f)
    .map(({ id, inicio: i, fim: ff }) => ({ id, inicio: i, fim: ff }));
}

// Salas ≠ pedida, livres no intervalo, capacidade >= a da pedida, por (capacidade, id), no máximo 3.
export function alternativas(sala, inicio, fim) {
  const pedida = salas.find((s) => s.id === sala);
  return salas
    .filter((s) => s.id !== sala && s.capacidade >= pedida.capacidade && conflitos(s.id, inicio, fim).length === 0)
    .sort((a, b) => a.capacidade - b.capacidade || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, 3)
    .map((s) => s.id);
}

let proximo = Math.max(0, ...reservas.map((r) => Number(r.id.replace(/\D/g, '')))) + 1;

export function criarReserva(sala, inicio, fim, responsavel) {
  const reserva = { id: `res-${String(proximo++).padStart(4, '0')}`, sala, inicio, fim, responsavel };
  reservas.push(reserva);
  return reserva;
}
