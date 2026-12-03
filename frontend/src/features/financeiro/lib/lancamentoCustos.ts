import { dataCivilValida } from "@/shared/lib/datas/civil";
import { calcularDRE } from "@/shared/lib/dreCalculos";
import type { AtualizarCustosPayload, CustosObra } from "@/shared/types/relatorios";
import { normalizarZero, sanitizarNaoNegativo, emCentavos } from "./valoresFinanceiros";

export const TETO_FINANCEIRO = 9999999999.99;
export const TETO_CENTAVOS = 999999999999;

const REGEX_DECIMAL_ESTRITO = /^\d+(?:[.,]\d{1,2})?$/;

export interface ValoresLancamentoCustos {
  valorObra: string;
  custoMaoObra: string;
  custoInsumos: string;
  dataConfirmacaoPagamento?: string;
}

export interface PreviaMargemDre {
  custoTotal: number;
  resultado: number;
  margemPercentual: number;
  textoMargem: string;
}

export type ResultadoValidacaoCustos =
  | { ok: true; payload: AtualizarCustosPayload }
  | { ok: false; erro: string };

export function parsearPreviaDecimal(texto?: string | null): number {
  const limpo = (texto ?? "").trim().replace(",", ".");
  if (limpo === "") return 0;
  const num = Number(limpo);
  if (!Number.isFinite(num) || num < 0) return 0;
  return normalizarZero(num);
}

export function calcularPreviaMargem(
  obraId: number,
  entrada: { valorObra?: string; custoMaoObra?: string; custoInsumos?: string }
): PreviaMargemDre {
  const dre = calcularDRE(
    obraId,
    {
      valorObra: parsearPreviaDecimal(entrada.valorObra),
      custoMaoObra: parsearPreviaDecimal(entrada.custoMaoObra),
      custoInsumos: parsearPreviaDecimal(entrada.custoInsumos),
    },
    "Concluido",
    true
  );

  const valorObra = Number.isFinite(dre.valorObra) ? normalizarZero(dre.valorObra) : 0;
  const custoTotal = Number.isFinite(dre.custoTotal) ? normalizarZero(dre.custoTotal) : 0;
  const resultado = Number.isFinite(dre.resultado) ? normalizarZero(dre.resultado) : 0;
  const margemBruta = dre.margemPercentual;
  const margemValida =
    valorObra > 0 && typeof margemBruta === "number" && Number.isFinite(margemBruta);
  const margemPercentual = margemValida ? normalizarZero(margemBruta) : 0;

  let textoMargem = "Aguardando valores";
  if (margemValida) {
    const formatada = margemPercentual.toFixed(1);
    const limpa = formatada === "-0.0" ? "0.0" : formatada;
    textoMargem = `${limpa}% de margem`;
  }

  return {
    custoTotal,
    resultado,
    margemPercentual,
    textoMargem,
  };
}

export function validarEConstruirPayloadCustos(
  dados: ValoresLancamentoCustos,
  custosAtuais?: CustosObra | null
): ResultadoValidacaoCustos {
  const data = dados.dataConfirmacaoPagamento?.trim();
  if (data && !dataCivilValida(data)) return { ok: false, erro: "Informe uma data de confirmação do pagamento válida." };
  const campos = [
    ["Valor da Obra", "valorObra"],
    ["Custo de Mão de Obra", "custoMaoObra"],
    ["Custo de Insumos", "custoInsumos"],
  ] as const;

  const extraidos: Record<"valorObra" | "custoMaoObra" | "custoInsumos", number | null> = {
    valorObra: null,
    custoMaoObra: null,
    custoInsumos: null,
  };

  for (const [rotulo, chave] of campos) {
    const texto = dados[chave].trim();
    if (texto === "") {
      if (custosAtuais?.[chave] != null) {
        return {
          ok: false,
          erro: `O campo ${rotulo} já possui valor gravado; informe 0 ou um valor numérico válido sem deixá-lo vazio.`,
        };
      }
      extraidos[chave] = null;
      continue;
    }

    if (!REGEX_DECIMAL_ESTRITO.test(texto)) {
      return {
        ok: false,
        erro: `O campo ${rotulo} deve ser um valor numérico não negativo com até 2 casas decimais.`,
      };
    }

    const num = Number(texto.replace(",", "."));
    if (!Number.isFinite(num) || num > TETO_FINANCEIRO) {
      return {
        ok: false,
        erro: `O campo ${rotulo} deve ser menor ou igual a R$ 9.999.999.999,99.`,
      };
    }

    extraidos[chave] = normalizarZero(num);
  }

  if (
    !data &&
    extraidos.valorObra === null &&
    extraidos.custoMaoObra === null &&
    extraidos.custoInsumos === null
  ) {
    return {
      ok: false,
      erro: "Informe ao menos um campo financeiro válido antes de salvar.",
    };
  }

  const maoEfetiva = extraidos.custoMaoObra ?? sanitizarNaoNegativo(custosAtuais?.custoMaoObra);
  const insumosEfetivo =
    extraidos.custoInsumos ?? sanitizarNaoNegativo(custosAtuais?.custoInsumos);

  if (emCentavos(maoEfetiva) + emCentavos(insumosEfetivo) > TETO_CENTAVOS) {
    return {
      ok: false,
      erro: "A soma de Mão de Obra e Insumos excede o teto máximo permitido de R$ 9.999.999.999,99.",
    };
  }

  return {
    ok: true,
    payload: {
      ...(data ? { dataConfirmacaoPagamento: data } : {}),
      valorObra: extraidos.valorObra,
      custoMaoObra: extraidos.custoMaoObra,
      custoInsumos: extraidos.custoInsumos,
    },
  };
}
