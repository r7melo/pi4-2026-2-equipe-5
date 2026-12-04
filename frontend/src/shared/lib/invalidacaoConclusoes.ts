/** Sinal neutro: eventos e escritas invalidam provas sem importar a feature consumidora. */
let revisao = 0;
const assinantes = new Set<() => void>();
export const revisaoConclusoes = () => revisao;
export function assinarConclusoes(avisar: () => void) {
  assinantes.add(avisar);
  return () => { assinantes.delete(avisar); };
}
export function invalidarConclusoes() {
  revisao++;
  assinantes.forEach(avisar => avisar());
}
