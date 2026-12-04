import {
  dataCivilValida,
  diferencaDiasCivis,
  deslocarDiasUteisCivil,
  periodoCivilValido,
  proximoDiaUtilCivil,
} from "@/shared/lib/datas/civil";

export interface ItemOrdemVertical {
  id: number;
  dataInicio: string;
  dataFim: string;
  integrantesIds?: readonly number[];
}

/**
 * Calcula o percentual decorrido inclusivo (0..100) entre dataIni e dataFim em relação a hoje.
 * Usa datas civis YYYY-MM-DD, sem conversão de fuso do navegador.
 */
export function calcularPercentualDecorridoCivil(
  dataIni: string,
  dataFim: string,
  hoje: string,
): number {
  if (!periodoCivilValido(dataIni, dataFim) || !dataCivilValida(hoje)) {
    return 0;
  }
  if (hoje < dataIni) return 0;
  if (hoje >= dataFim) return 100;

  const totalDias = Math.max(1, diferencaDiasCivis(dataIni, dataFim) + 1);
  const decorridos = Math.max(1, diferencaDiasCivis(dataIni, hoje) + 1);
  return Math.max(0, Math.min(100, Math.round((decorridos / totalDias) * 100)));
}

function compartilhamIntegrante(
  a?: readonly number[],
  b?: readonly number[],
): boolean {
  if (!a?.length || !b?.length) return false;
  const setA = new Set(a);
  return b.some((id) => setA.has(id));
}

/**
 * Calcula a nova dataInicio (dia útil) ao soltar uma obra em outra posição vertical da grade.
 * - No topo (pos 0): assume a dataInicio da vizinha seguinte (empurrando a cadeia em cascata).
 * - Após vizinha da mesma equipe: inicia no próximo dia útil após o término da vizinha.
 * - Após vizinha de outra equipe: alinha a partir da dataInicio da vizinha anterior.
 */
export function calcularNovaDataPorPosicaoVertical(
  itensOrdenados: readonly ItemOrdemVertical[],
  idMovido: number,
): string | null {
  if (itensOrdenados.length < 2) return null;
  const pos = itensOrdenados.findIndex((item) => item.id === idMovido);
  if (pos < 0) return null;

  if (pos === 0) {
    const proximo = itensOrdenados[1];
    return dataCivilValida(proximo.dataInicio)
      ? proximoDiaUtilCivil(proximo.dataInicio)
      : null;
  }

  const anterior = itensOrdenados[pos - 1];
  const movido = itensOrdenados[pos];
  if (!dataCivilValida(anterior.dataInicio) || !dataCivilValida(anterior.dataFim)) {
    return null;
  }

  if (compartilhamIntegrante(anterior.integrantesIds, movido.integrantesIds)) {
    return deslocarDiasUteisCivil(anterior.dataFim, 1);
  }

  const baseAnterior = proximoDiaUtilCivil(anterior.dataInicio);
  const proximo = itensOrdenados[pos + 1];
  if (proximo && dataCivilValida(proximo.dataInicio) && baseAnterior < proximo.dataInicio) {
    const proximoDia = deslocarDiasUteisCivil(baseAnterior, 1);
    return proximoDia <= proximo.dataInicio ? proximoDia : baseAnterior;
  }

  return baseAnterior;
}
