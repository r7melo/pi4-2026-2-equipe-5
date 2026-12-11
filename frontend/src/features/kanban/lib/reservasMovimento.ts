import { assinarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
export class MovimentoJaPendente extends Error {
  constructor() { super('Aguarde a movimentação desta obra terminar.'); }
}
const reservas = new Map<string, symbol>();
// O descarte de callbacks de uma sessão encerrada também precisa liberar suas reservas.
assinarSessaoOperacional(() => reservas.clear());
export function reservarMovimento(sessao: number, obraId: string | number) {
  const chave = `${sessao}/${obraId}`;
  if (reservas.has(chave)) throw new MovimentoJaPendente();
  const token = Symbol();
  reservas.set(chave, token);
  return () => { if (reservas.get(chave) === token) reservas.delete(chave); };
}
