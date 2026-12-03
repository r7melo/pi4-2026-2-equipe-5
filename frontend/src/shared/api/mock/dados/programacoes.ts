import { armazenamentoCenario, lerDadosCenario, salvarDadosCenario } from "../core/estadoCenario";
import type { Programacao, ProgramacaoAfetada } from "@/shared/types/programacoes";
import { projetarReordenacao } from "@/shared/lib/reordenarProgramacoes";

const STORAGE_KEY_PROG = "mock_programacoes_v4";

export function obterProgramacoesArmazenadas(): Programacao[] {
  return lerDadosCenario<Programacao[]>(STORAGE_KEY_PROG);
}

export class ConflitoReordenacaoMock extends Error {
  constructor(message = "Conflito de agenda da equipe no período solicitado.") {
    super(message);
    this.name = "ConflitoReordenacaoMock";
  }
}

export interface ResultadoReordenacaoMock {
  principal: Programacao;
  afetadas: ProgramacaoAfetada[];
}

export function atualizarProgramacaoDataArmazenada(
  id: number,
  novaDataInicio: string,
): ResultadoReordenacaoMock | null {
  const progs = obterProgramacoesArmazenadas();
  const projecao = projetarReordenacao(progs, id, novaDataInicio);
  if (!projecao) return null;

  if (projecao.conflito) {
    throw new ConflitoReordenacaoMock();
  }

  const mapaAlteradas = new Map(projecao.alteradas.map((p) => [p.id, p]));
  const atualizadas = progs.map((p) => mapaAlteradas.get(p.id) ?? p);

  salvarDadosCenario(STORAGE_KEY_PROG, atualizadas);

  return {
    principal: projecao.principal,
    afetadas: projecao.afetadas,
  };
}

/** Remove uma programação do mock com persistência */
export function deletarProgramacaoArmazenada(id: number): boolean {
  const progs = obterProgramacoesArmazenadas();
  const index = progs.findIndex((p) => Number(p.id) === Number(id));
  if (index === -1) return false;

  progs.splice(index, 1);
  if (typeof window !== "undefined") {
    armazenamentoCenario.setItem(STORAGE_KEY_PROG, JSON.stringify(progs));
  }
  return true;
}
