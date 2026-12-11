let modulo: Promise<typeof import('@/features/cronograma/pages/Equipes')> | undefined;
export function carregarPaginaEquipes() {
  return modulo ??= import('@/features/cronograma/pages/Equipes').catch(erro => {
    modulo = undefined;
    throw erro;
  });
}
