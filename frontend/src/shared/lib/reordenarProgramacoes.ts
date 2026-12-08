import type { Programacao, ProgramacaoAfetada } from "@/shared/types/programacoes";
import {
  detectarConflitosProgramacoes,
  type ConflitoAgenda,
  type ResumoObraConflito,
} from "./conflitosCronograma";
import {
  dataCivilValida,
  periodoCivilValido,
  diasUteisCivis,
  deslocamentoDiasUteisCivil,
  deslocarDiasUteisCivil,
  dataFimDiasUteisCivil,
} from "@/shared/lib/datas/civil";

export interface ProjecaoReordenacao {
  principal: Programacao;
  alteradas: Programacao[];
  afetadas: ProgramacaoAfetada[];
  conflitos: readonly ConflitoAgenda[];
  conflito: boolean;
}

/**
 * Projeta o reagendamento de uma alocação no cronograma (gestão livre sem cascata).
 * Função pura e neutra, sem efeitos colaterais nem persistência.
 */
export function projetarReordenacao(
  programacoes: readonly Programacao[],
  id: number,
  novaDataInicio: string,
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>,
): ProjecaoReordenacao | null {
  if (typeof id !== "number" || !Number.isInteger(id)) {
    return null;
  }

  if (!dataCivilValida(novaDataInicio) || diasUteisCivis(novaDataInicio, novaDataInicio) !== 1) {
    throw new RangeError(
      `Nova data inicial deve ser uma data civil válida em dia útil (segunda a sexta): ${String(novaDataInicio)}`,
    );
  }

  let alvo: Programacao | null = null;
  const idsVistos = new Set<number>();

  for (const p of programacoes) {
    if (idsVistos.has(p.id)) {
      throw new RangeError(`ID duplicado na lista de programações: ${p.id}`);
    }
    idsVistos.add(p.id);
    if (p.id === id) {
      alvo = p;
    }
  }

  if (!alvo) {
    return null;
  }

  for (const p of programacoes) {
    if (!periodoCivilValido(p.dataInicio, p.dataFim) || diasUteisCivis(p.dataInicio, p.dataFim) < 1) {
      throw new RangeError(
        `Programação ${p.id} possui período inválido ou sem dias úteis: ${p.dataInicio} a ${p.dataFim}`,
      );
    }
  }

  if (alvo.dataInicio === novaDataInicio) {
    const principal: Programacao = { ...alvo };
    return {
      principal,
      alteradas: [principal],
      afetadas: [],
      conflitos: [],
      conflito: false,
    };
  }

  const delta = deslocamentoDiasUteisCivil(alvo.dataInicio, novaDataInicio);
  if (delta === 0) {
    const principal: Programacao = { ...alvo };
    return {
      principal,
      alteradas: [principal],
      afetadas: [],
      conflitos: [],
      conflito: false,
    };
  }

  const diasUteisAlvo = diasUteisCivis(alvo.dataInicio, alvo.dataFim);
  const novoFimAlvo = dataFimDiasUteisCivil(novaDataInicio, diasUteisAlvo);
  const principal: Programacao = {
    ...alvo,
    dataInicio: novaDataInicio,
    dataFim: novoFimAlvo,
    equipe: deslocarEquipe(alvo, novaDataInicio, novoFimAlvo, delta),
  };

  const alteradas: Programacao[] = [principal];
  const afetadas: ProgramacaoAfetada[] = [];

  const simuladas = programacoes.map((p) => (p.id === principal.id ? principal : p));
  const conflitos = detectarConflitosProgramacoes(simuladas, obrasPorId).porProgramacao.get(principal.id) ?? [];

  return {
    principal,
    alteradas,
    afetadas,
    conflitos,
    conflito: conflitos.length > 0,
  };
}

function deslocarEquipe(p: Programacao, inicio: string, fim: string, delta: number) {
  const limitar = (data: string) => data < inicio ? inicio : data > fim ? fim : data;
  const equipe = {
    ...p.equipe, integrantes: p.equipe.integrantes.map(i => {
      const integral = i.dataEntrada === p.dataInicio && i.dataSaida === p.dataFim;
      const dataEntrada = integral ? inicio : limitar(deslocarDiasUteisCivil(i.dataEntrada, delta));
      const dataSaida = integral ? fim : limitar(deslocarDiasUteisCivil(i.dataSaida, delta));
      return Object.assign({}, i, { dataEntrada, dataSaida: dataSaida < dataEntrada ? dataEntrada : dataSaida });
    }),
  };
  equipe.pessoaDia = equipe.integrantes.reduce((soma, integrante) => soma + diasUteisCivis(integrante.dataEntrada, integrante.dataSaida), 0);
  return equipe;
}
