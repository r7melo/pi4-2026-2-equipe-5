import type { QueryClient } from '@tanstack/react-query';
import { revisaoConclusaoObra } from '@/shared/lib/invalidacaoConclusoes';
import type { EvidenciaConclusao } from './conclusaoObra';

export interface ProvaConclusao { revisao: number; assinatura: string; evidencia: EvidenciaConclusao; verificadaEm: number }
export type CandidataConclusao = [id: number, ciclo: string];
export function lerProvaConclusao(client: QueryClient, sessao: number, id: number, ciclo: string, publicadas?: ReadonlyMap<number, ProvaConclusao>, agora = Date.now()) {
  const key = ['kanbanConclusao', sessao, id];
  const estado = client.getQueryState(key);
  const prova = client.getQueryData<ProvaConclusao>(key) ?? publicadas?.get(id);
  return prova?.revisao === revisaoConclusaoObra(id) && prova.assinatura === ciclo &&
    estado?.status !== 'error' && !estado?.isInvalidated && typeof prova.verificadaEm === 'number' &&
    agora - prova.verificadaEm < 5 * 60_000 ? prova : undefined;
}
export function capturarProvasConclusoes(client: QueryClient, sessao: number) {
  const provas = new Map<number, ProvaConclusao>();
  for (const query of client.getQueryCache().findAll({ queryKey: ['kanbanConclusao', sessao] })) {
    const id = Number(query.queryKey[2]), dado = query.state.data as ProvaConclusao | undefined;
    if (dado && lerProvaConclusao(client, sessao, id, dado.assinatura)) provas.set(id, dado);
  }
  return provas;
}
export function projetarProvasConclusoes(client: QueryClient, sessao: number, candidatas: CandidataConclusao[], publicadas: ReadonlyMap<number, ProvaConclusao>) {
  const conclusoes = new Map<number, string>(); let falhas = false;
  for (const [id, ciclo] of candidatas) {
    const prova = publicadas.get(id);
    const estado = client.getQueryState(['kanbanConclusao', sessao, id]);
    // TTL agenda revalidação; a última projeção permanece até o lote terminar.
    // Mudança de ciclo, sinal explícito ou falha descartam a prova imediatamente.
    if (!prova || prova.revisao !== revisaoConclusaoObra(id) || prova.assinatura !== ciclo ||
      estado?.isInvalidated || estado?.status === 'error') continue;
    if (prova.evidencia.estado === 'confirmada') conclusoes.set(id, prova.evidencia.dataCivil);
    else falhas = true;
  }
  return { conclusoes, falhas };
}
