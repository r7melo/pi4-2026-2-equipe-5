import { useDeferredValue, useMemo } from "react";
import { criarPreparadorBaseCronograma, filtrarProjetarCronograma, type EntradaProjecaoCronograma } from "../lib/projecaoCronograma";
import type { GanttFiltrosAvancados } from "../types/gantt";

export function useProjecaoCronograma(entrada: EntradaProjecaoCronograma, sessao: number) {
  const preparar = useMemo(() => criarPreparadorBaseCronograma(), [sessao]);
  const base = useMemo(() => preparar({ programacoes: entrada.programacoes, obras: entrada.obras }), [preparar, entrada.programacoes, entrada.obras]);
  const f = entrada.filtros ?? {};
  const termoBusca = useDeferredValue(f.termoBusca);
  const filtros = useMemo<GanttFiltrosAvancados>(() => ({
    termoBusca, categoria: f.categoria, instaladorId: f.instaladorId, statusObra: f.statusObra,
    prioridade: f.prioridade, responsavel: f.responsavel, dataInicioDe: f.dataInicioDe,
    dataInicioAte: f.dataInicioAte, dataFimDe: f.dataFimDe, dataFimAte: f.dataFimAte,
    statusMaterial: f.statusMaterial, apenasAtrasadas: f.apenasAtrasadas,
  }), [termoBusca, f.categoria, f.instaladorId, f.statusObra, f.prioridade, f.responsavel,
    f.dataInicioDe, f.dataInicioAte, f.dataFimDe, f.dataFimAte, f.statusMaterial, f.apenasAtrasadas]);
  const { homologacoesMap, hojeCivil, modoApresentacao } = entrada;
  return useMemo(() => ({ ...filtrarProjetarCronograma(base, { homologacoesMap, filtros, hojeCivil, modoApresentacao }), mapaConflitos: base.mapaConflitos }),
    [base, homologacoesMap, filtros, hojeCivil, modoApresentacao]);
}
