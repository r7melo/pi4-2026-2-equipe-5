/** Exclusão do cenário descontinuado; não há migração nem leitura de seus dados. */
export function descartarAcervoObsoleto(armazenamento: Pick<Storage, "removeItem">): void {
  armazenamento.removeItem("mock_demonstracao_escala10k_v1");
  armazenamento.removeItem("mock_demonstracao_escala10k_v2");
}
