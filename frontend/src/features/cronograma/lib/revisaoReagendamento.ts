import type { Programacao } from "@/shared/types/programacoes";
import type { ResumoObraConflito } from "@/shared/lib/conflitosCronograma";
import { temVinculosParciais } from "@/shared/lib/equipeTemporal";
import { projetarReordenacao } from "@/shared/lib/reordenarProgramacoes";

export class ErroRevisaoReagendamento extends Error {
  constructor() {
    super("O cronograma mudou. Revise novamente as participações antes de confirmar.");
    this.name = "ErroRevisaoReagendamento";
  }
}

function dadosRevisados(p: Programacao) {
  return {
    id: p.id, obraId: p.obraId, dataInicio: p.dataInicio, dataFim: p.dataFim,
    prioridade: p.prioridade, pessoasPrevistas: p.equipe.pessoasPrevistas,
    integrantes: p.equipe.integrantes.map(i => ({
      usuarioId: i.usuarioId, nome: i.nome, dataEntrada: i.dataEntrada, dataSaida: i.dataSaida,
    })),
  };
}

/** O aceite descreve origem e resultado da cadeia, sem incluir obras não afetadas. */
export function prepararRevisaoReagendamento(
  programacoes: readonly Programacao[],
  id: number,
  inicio: string,
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>,
) {
  const projecao = projetarReordenacao(programacoes, id, inicio, obrasPorId);
  if (!projecao) throw new Error("Alocação não encontrada no cronograma.");
  const porId = new Map(programacoes.map(p => [p.id, p]));
  return {
    projecao,
    exigeConfirmacao: temVinculosParciais(programacoes, id),
    assinatura: JSON.stringify({
      inicio,
      originais: projecao.alteradas.map(p => dadosRevisados(porId.get(p.id)!)),
      projetadas: projecao.alteradas.map(dadosRevisados),
      conflito: projecao.conflito,
    }),
  };
}
