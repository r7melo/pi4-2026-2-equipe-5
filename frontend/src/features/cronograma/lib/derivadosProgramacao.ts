import type { Programacao } from "@/shared/types/programacoes";
import { diasUteisCivis } from "@/shared/lib/datas/civil";
import { resumirEquipe } from "@/shared/lib/equipeTemporal";
import { dataCivilParaGantt, fimCivilParaGanttExclusivo } from "./datasGantt";

export interface DerivadosProgramacao {
  inicioMs: number;
  fimMs: number;
  duracao: number;
  faltantes: number | undefined;
}

export function calcularDerivadosProgramacao(p: Programacao): DerivadosProgramacao {
  const duracao = diasUteisCivis(p.dataInicio, p.dataFim);
  const coberturaIntegral = duracao > 0 && p.equipe?.integrantes.every(i => i.dataEntrada <= p.dataInicio && i.dataSaida >= p.dataFim);
  return {
    inicioMs: dataCivilParaGantt(p.dataInicio).getTime(),
    fimMs: fimCivilParaGanttExclusivo(p.dataFim).getTime(),
    duracao,
    faltantes: p.equipe ? coberturaIntegral
      ? Math.max(0, p.equipe.pessoasPrevistas - p.equipe.integrantes.length)
      : resumirEquipe(p.equipe, p.dataInicio, p.dataFim).faltantes : undefined,
  };
}

export function criarCacheDerivadosProgramacao() {
  // Cada programação reaproveita o trabalho civil; o snapshot detecta também mutações no mesmo objeto.
  const cache = new WeakMap<Programacao, {
    inicio: string; fim: string; previstas: number | undefined;
    periodos: { entrada: string; saida: string }[];
    valor: DerivadosProgramacao;
  }>();
  return (p: Programacao): DerivadosProgramacao => {
    const anterior = cache.get(p);
    const integrantes = p.equipe?.integrantes ?? [];
    if (anterior && anterior.inicio === p.dataInicio && anterior.fim === p.dataFim &&
        anterior.previstas === p.equipe?.pessoasPrevistas && anterior.periodos.length === integrantes.length &&
        integrantes.every((i, n) => anterior.periodos[n].entrada === i.dataEntrada && anterior.periodos[n].saida === i.dataSaida)) {
      return anterior.valor;
    }
    const valor = calcularDerivadosProgramacao(p);
    cache.set(p, {
      inicio: p.dataInicio, fim: p.dataFim, previstas: p.equipe?.pessoasPrevistas,
      periodos: integrantes.map(i => ({ entrada: i.dataEntrada, saida: i.dataSaida })), valor,
    });
    return valor;
  };
}
