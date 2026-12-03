import { calcularDRE } from "@/shared/lib/dreCalculos";
import type { DREObra } from "@/shared/types/dre";
import type { CustosObra } from "@/shared/types/relatorios";

import { normalizarZero, sanitizarNaoNegativo, round2 } from "./valoresFinanceiros";

export interface ApuracaoDrePainel extends DREObra {
  obraConcluida: boolean;
  precificacaoCompleta: boolean;
}

export interface BannerParcialDre {
  titulo: string;
  descricao: string;
}

export function apurarDrePainel(
  obraId: number,
  statusObra: string,
  dreEfetivo?: DREObra | null,
  custos?: CustosObra | null
): ApuracaoDrePainel {
  const precificacaoCompleta = dreEfetivo
    ? (dreEfetivo.precificacaoCompleta ?? true)
    : Boolean(custos?.precificacaoCompleta);
  const obraConcluida = dreEfetivo
    ? (dreEfetivo.obraConcluida ?? true)
    : statusObra === "Concluido";

  const statusParaCalculo = obraConcluida
    ? "Concluido"
    : statusObra === "Concluido"
      ? "EmAndamento"
      : statusObra;

  const valorObra = sanitizarNaoNegativo(
    dreEfetivo?.valorObra ?? custos?.valorObra
  );
  const custoMaoObra = sanitizarNaoNegativo(dreEfetivo?.custoMaoObra ?? custos?.custoMaoObra);
  const custoInsumos = sanitizarNaoNegativo(dreEfetivo?.custoInsumos ?? custos?.custoInsumos);

  const base = calcularDRE(
    obraId,
    { valorObra, custoMaoObra, custoInsumos },
    statusParaCalculo,
    precificacaoCompleta
  );

  const custoTotalServ = dreEfetivo?.custoTotal;
  const custoTotal =
    custoTotalServ != null && Number.isFinite(custoTotalServ) && custoTotalServ >= 0
      ? normalizarZero(custoTotalServ)
      : normalizarZero(base.custoTotal);

  const resultadoServ = dreEfetivo?.resultado;
  const resultado =
    resultadoServ != null && Number.isFinite(resultadoServ)
      ? normalizarZero(resultadoServ)
      : round2(normalizarZero(base.valorObra) - custoTotal);

  const margemServ = dreEfetivo?.margemPercentual;
  const margemPercentual =
    margemServ != null && Number.isFinite(margemServ)
      ? normalizarZero(margemServ)
      : base.valorObra > 0
        ? round2((resultado / base.valorObra) * 100)
        : 0;

  return {
    ...base,
    valorObra: normalizarZero(base.valorObra),
    custoMaoObra: normalizarZero(base.custoMaoObra),
    custoInsumos: normalizarZero(base.custoInsumos),
    custoMateriais: normalizarZero(base.custoMateriais ?? base.custoInsumos),
    custoTotal,
    resultado,
    margemPercentual,
    obraConcluida,
    precificacaoCompleta,
  };
}

export function bannerParcialDre(
  obraConcluida: boolean,
  precificacaoCompleta: boolean,
  erroDre400: boolean,
  motivoRecusa?: string
): BannerParcialDre | null {
  if (!obraConcluida) {
    return {
      titulo: "Obra em Execução (Demonstrativo Parcial)",
      descricao:
        "O DRE estará disponível após a conclusão da obra. Os valores abaixo exibem a estimativa parcial pelos custos lançados.",
    };
  }
  if (!precificacaoCompleta) {
    return {
      titulo: "Precificação Incompleta (Demonstrativo Parcial)",
      descricao:
        motivoRecusa ?? "A obra está concluída, porém faltam o valor contratual ou os custos completos para apuração oficial. Os valores abaixo refletem os lançamentos disponíveis.",
    };
  }
  if (erroDre400) {
    return {
      titulo: "Apuração Oficial Pendente (Demonstrativo Parcial)",
      descricao:
        motivoRecusa ?? "O servidor ainda não consolidou o demonstrativo oficial desta obra. Os valores abaixo exibem a estimativa baseada nos custos registrados.",
    };
  }
  return null;
}
