import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { opcoesObraDetalhe, opcoesHistoricoObra } from '@/features/obras/hooks/useObraDetalhe';
import { opcoesMateriaisObra } from '@/features/materiais/hooks/useMateriais';
import { opcoesComentariosKanban } from '@/features/kanban/hooks/useComentariosKanban';
import { assinarSessaoOperacional, capturarSessaoOperacional, sessaoOperacionalVigente } from '@/shared/lib/sessaoOperacao';
import { criarIntencaoGaveta } from './intencaoGaveta';
import { limitarPreCarregamento, preCarregarConsulta } from './cachePreCarregamento';

export function usePreCarregarGaveta() {
  const cliente = useQueryClient();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const controleRef = useRef<ReturnType<typeof criarIntencaoGaveta> | null>(null);
  useEffect(() => {
    const controle = criarIntencaoGaveta((id, desejada) => [
      () => preCarregarConsulta(cliente, opcoesObraDetalhe(id, sessao)),
      () => preCarregarConsulta(cliente, opcoesMateriaisObra(id, sessao)),
      () => preCarregarConsulta(cliente, opcoesHistoricoObra(id, sessao)),
      () => preCarregarConsulta(cliente, opcoesComentariosKanban(id, sessao)),
    ].map(ler => () => limitarPreCarregamento(cliente, ler, desejada)), () => sessaoOperacionalVigente(sessao));
    controleRef.current = controle;
    return () => { controle.destruir(); controleRef.current = null; };
  }, [cliente, sessao]);
  return useCallback((id: number | null, imediata = false) => controleRef.current?.solicitar(id, imediata), []);
}
