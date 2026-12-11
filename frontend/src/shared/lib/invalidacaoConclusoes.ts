/** Sinal neutro: eventos e escritas invalidam provas sem importar a feature consumidora. */
let revisao = 0;
let revisaoGlobal = 0;
const revisoesPorObra = new Map<number, number>();
const assinantes = new Set<() => void>();
export const revisaoConclusoes = () => revisao;
export const revisaoConclusaoObra = (obraId: number) => Math.max(revisaoGlobal, revisoesPorObra.get(obraId) ?? 0);
export function assinarConclusoes(avisar: () => void) {
  assinantes.add(avisar);
  return () => { assinantes.delete(avisar); };
}
export function invalidarConclusoes(obraId?: number) {
  revisao++;
  if (typeof obraId === 'number' && Number.isSafeInteger(obraId) && obraId > 0) revisoesPorObra.set(obraId, revisao);
  else { revisaoGlobal = revisao; revisoesPorObra.clear(); }
  assinantes.forEach(avisar => avisar());
}
