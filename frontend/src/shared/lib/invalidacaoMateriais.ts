import type { QueryClient } from '@tanstack/react-query';

const assinantes = new Set<() => void>();
export function invalidarResumoMateriais() { assinantes.forEach(avisar => avisar()); }
/** Cancelar também o primeiro GET: invalidateQueries sozinho reutiliza sua resposta antiga. */
export async function invalidarConsultasMateriais(cliente: QueryClient) {
  const cancelamento = cliente.cancelQueries({ queryKey: ['materiais'] });
  invalidarResumoMateriais();
  await cancelamento;
  await cliente.invalidateQueries({ queryKey: ['materiais'] });
}
export function assinarResumoMateriais(avisar: () => void) {
  assinantes.add(avisar);
  return () => { assinantes.delete(avisar); };
}
