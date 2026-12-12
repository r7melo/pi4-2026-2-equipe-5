import type { DataCivil } from "@/shared/types/tempo";

/** Datas civis do contrato, sem conversão pelo fuso do navegador. */
export function dataCivilValida(valor: unknown): valor is DataCivil {
  if (typeof valor !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(valor) || valor.startsWith("0000-")) return false;
  // A agenda valida muitas vezes as mesmas datas; checar os limites evita criar Date em cada passagem.
  const ano = Number(valor.slice(0, 4));
  const mes = Number(valor.slice(5, 7));
  const dia = Number(valor.slice(8, 10));
  if (mes < 1 || mes > 12 || dia < 1) return false;
  const limite = mes === 2 ? (ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0) ? 29 : 28)
    : mes === 4 || mes === 6 || mes === 9 || mes === 11 ? 30 : 31;
  return dia <= limite;
}

export function periodoCivilValido(inicio: unknown, fim: unknown): inicio is string {
  return dataCivilValida(inicio) && dataCivilValida(fim) && inicio <= fim;
}

export function somarDiasCivisUTC(valor: string, dias: number): string {
  validarDataCivilOuErro(valor, "Data");
  if (!Number.isSafeInteger(dias)) throw new RangeError("Deslocamento civil inválido.");
  const data = new Date(valor + "T12:00:00Z");
  data.setUTCDate(data.getUTCDate() + dias);
  const resultado = data.toISOString().split("T")[0];
  validarDataCivilOuErro(resultado, "Resultado");
  return resultado;
}

export function diaUtilCivil(valor: string): boolean {
  validarDataCivilOuErro(valor, "Data");
  const dia = new Date(valor + "T12:00:00Z").getUTCDay();
  return dia !== 0 && dia !== 6;
}

/** Contagem limitada a seis iterações mesmo para intervalos extensos. */
export function diasUteisCivis(inicio: string, fim: string): number {
  if (!periodoCivilValido(inicio, fim)) return 0;
  const primeiro = new Date(inicio + "T12:00:00Z");
  const ultimo = new Date(fim + "T12:00:00Z");
  const total = Math.floor((ultimo.getTime() - primeiro.getTime()) / 86400000) + 1;
  let uteis = Math.floor(total / 7) * 5;
  for (let i = 0; i < total % 7; i++) {
    const dia = (primeiro.getUTCDay() + i) % 7;
    if (dia !== 0 && dia !== 6) uteis++;
  }
  return uteis;
}

function validarDataCivilOuErro(valor: unknown, rotulo: string): string {
  if (!dataCivilValida(valor)) {
    throw new RangeError(`${rotulo} civil inválida: ${String(valor)}`);
  }
  return valor;
}

function somarDiasCivisSeguroUTC(valor: string, dias: number): string {
  try {
    const resultado = somarDiasCivisUTC(valor, dias);
    if (!dataCivilValida(resultado)) {
      throw new RangeError(`Resultado fora do intervalo civil de 0001-01-01 a 9999-12-31: ${String(resultado)}`);
    }
    return resultado;
  } catch (erro) {
    if (erro instanceof RangeError) throw erro;
    throw new RangeError("Resultado fora do intervalo civil de 0001-01-01 a 9999-12-31", { cause: erro });
  }
}

/**
 * Normaliza uma data civil ISO para o próprio dia útil ou, caso coincida com sábado ou domingo,
 * avança para a segunda-feira útil imediatamente seguinte.
 */
export function proximoDiaUtilCivil(valor: string): string {
  validarDataCivilOuErro(valor, "Data");
  const data = new Date(valor + "T12:00:00Z");
  const diaSemana = data.getUTCDay();
  const incremento = diaSemana === 6 ? 2 : diaSemana === 0 ? 1 : 0;
  if (incremento === 0) return valor;
  return somarDiasCivisSeguroUTC(valor, incremento);
}

/**
 * Normaliza uma data civil ISO para o próprio dia útil ou, caso coincida com sábado ou domingo,
 * recua para a sexta-feira útil imediatamente anterior.
 */
export function anteriorDiaUtilCivil(valor: string): string {
  validarDataCivilOuErro(valor, "Data");
  const data = new Date(valor + "T12:00:00Z");
  const diaSemana = data.getUTCDay();
  const recuo = diaSemana === 6 ? -1 : diaSemana === 0 ? -2 : 0;
  if (recuo === 0) return valor;
  return somarDiasCivisSeguroUTC(valor, recuo);
}

/**
 * Calcula o deslocamento assinado em dias úteis entre duas datas civis.
 * A data de origem ('de') é normalizada para o próximo dia útil.
 * A data de destino ('ate') deve ser um dia útil civil válido, lançando RangeError caso contrário.
 * A contagem exclui a origem e inclui o destino útil, compatível com C# (Gantt.DeslocamentoEmDiasUteis).
 */
export function deslocamentoDiasUteisCivil(de: string, ate: string): number {
  const deNormalizado = proximoDiaUtilCivil(de);
  if (!dataCivilValida(ate) || !diaUtilCivil(ate)) {
    throw new RangeError(`Data final deve ser dia útil civil válido: ${String(ate)}`);
  }
  if (deNormalizado === ate) return 0;
  if (deNormalizado < ate) {
    return diasUteisCivis(deNormalizado, ate) - 1;
  }
  return -(diasUteisCivis(ate, deNormalizado) - 1);
}

/**
 * Desloca uma data civil por uma quantidade assinada de dias úteis.
 * A data informada é normalizada para o próximo dia útil antes do deslocamento.
 * Deslocamento zero (delta zero) retorna a própria data normalizada.
 * O cálculo decompõe semanas inteiras e limita as iterações do resto a no máximo seis passos.
 */
export function deslocarDiasUteisCivil(valor: string, dias: number): string {
  if (typeof dias !== "number" || !Number.isFinite(dias) || !Number.isInteger(dias)) {
    throw new RangeError(`Deslocamento em dias deve ser número inteiro finito: ${String(dias)}`);
  }
  const valorNormalizado = proximoDiaUtilCivil(valor);
  if (dias === 0) return valorNormalizado;

  if (Math.abs(dias) > 3_000_000) {
    throw new RangeError(`Deslocamento excede o intervalo civil de 0001-01-01 a 9999-12-31: ${dias}`);
  }

  const semanas = Math.trunc(dias / 5);
  const resto = dias - semanas * 5;

  let atual = somarDiasCivisSeguroUTC(valorNormalizado, semanas * 7);

  if (resto !== 0) {
    const sinal = Math.sign(resto);
    let restantes = Math.abs(resto);
    while (restantes > 0) {
      atual = somarDiasCivisSeguroUTC(atual, sinal);
      if (diaUtilCivil(atual)) {
        restantes--;
      }
    }
  }

  return atual;
}

/**
 * Calcula a data de término de uma alocação a partir da data inicial e da duração em dias úteis.
 * A duração deve ser um número inteiro estritamente positivo (>= 1).
 * O dia inicial (normalizado para o próximo dia útil se coincidir com fim de semana) conta como o primeiro dia útil.
 * Preserva compatibilidade estrita com C# (Gantt.DataFim).
 */
export function dataFimDiasUteisCivil(inicio: string, dias: number): string {
  if (typeof dias !== "number" || !Number.isFinite(dias) || !Number.isInteger(dias) || dias <= 0) {
    throw new RangeError(`Duração em dias úteis deve ser número inteiro positivo: ${String(dias)}`);
  }
  return deslocarDiasUteisCivil(inicio, dias - 1);
}

/** Deslocamento civil assinado, independente de horas locais e transições de fuso. */
export function diferencaDiasCivis(inicio: string, fim: string): number {
  validarDataCivilOuErro(inicio, "Data inicial");
  validarDataCivilOuErro(fim, "Data final");
  return (Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86_400_000;
}

/** Mesmo dia no mês de destino, limitado ao último dia existente. */
export function somarMesesCivis(valor: string, meses: number): DataCivil {
  validarDataCivilOuErro(valor, "Data");
  if (!Number.isSafeInteger(meses)) throw new RangeError("Deslocamento em meses inválido.");
  const [ano, mes, dia] = valor.split("-").map(Number);
  const total = ano * 12 + mes - 1 + meses;
  const anoDestino = Math.floor(total / 12);
  const mesDestino = ((total % 12) + 12) % 12;
  if (anoDestino < 1 || anoDestino > 9999) throw new RangeError("Mês fora do calendário civil.");
  const ultimo = new Date(0);
  ultimo.setUTCFullYear(anoDestino, mesDestino + 1, 0);
  const resultado = `${String(anoDestino).padStart(4, "0")}-${String(mesDestino + 1).padStart(2, "0")}-${String(Math.min(dia, ultimo.getUTCDate())).padStart(2, "0")}`;
  if (!dataCivilValida(resultado)) throw new RangeError("Mês civil inválido.");
  return resultado;
}

export function periodoMesCivil(valor: string): { dataInicio: string; dataFim: string } {
  validarDataCivilOuErro(valor, "Data");
  const [ano, mes] = valor.split("-").map(Number);
  const ultimo = new Date(0);
  ultimo.setUTCFullYear(ano, mes, 0);
  return { dataInicio: `${valor.slice(0, 7)}-01`, dataFim: `${valor.slice(0, 7)}-${ultimo.getUTCDate()}` };
}
/** Converte um Date do calendário local para string ISO civil `YYYY-MM-DD` (ou `""` se inválido). */
export function dateLocalParaIso(data?: Date): string {
  if (!(data instanceof Date) || !Number.isFinite(data.getTime())) return "";
  const ano = String(data.getFullYear()).padStart(4, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

/** Converte string ISO civil `YYYY-MM-DD` para Date local ao meio-dia (evita virada por DST), ou `undefined` se inválida. */
export function isoParaDateLocal(iso?: string): Date | undefined {
  if (!iso || !dataCivilValida(iso)) return undefined;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia, 12, 0, 0, 0);
  if (ano < 100) data.setFullYear(ano);
  return data;
}
