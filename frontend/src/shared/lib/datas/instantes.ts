import { POLITICA_TEMPORAL } from "@/shared/constants/tempo";
import type { DataCivil, InstanteISO, PoliticaTemporal } from "@/shared/types/tempo";
import { dataCivilValida } from "./civil";

export class ErroTemporal extends RangeError {}

/** Aceita o contrato ISO do backend, preservando também suas frações de sete dígitos. */
export function instanteISOValido(valor: unknown): valor is InstanteISO {
  if (typeof valor !== "string") return false;
  const partes = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(Z|[+-](\d{2}):(\d{2}))$/.exec(valor);
  return Boolean(partes && dataCivilValida(partes[1]) &&
    Number(partes[2]) < 24 && Number(partes[3]) < 60 && Number(partes[4]) < 60 &&
    (partes[5] === "Z" || (Number(partes[6]) < 24 && Number(partes[7]) < 60)) &&
    Number.isFinite(Date.parse(valor)));
}

export function exigirInstanteISO(valor: unknown): InstanteISO {
  if (!instanteISOValido(valor)) throw new ErroTemporal("O servidor retornou uma data e hora inválidas.");
  return valor;
}

const formatadores = new Map<string, Intl.DateTimeFormat>();

/** Construção tardia: um runtime sem suporte ao fuso não impede importar o calendário civil. */
export function dataCivilDoInstante(
  instante: number | Date,
  politica: PoliticaTemporal = POLITICA_TEMPORAL,
): DataCivil {
  try {
    const ms = instante instanceof Date ? instante.getTime() : instante;
    if (!Number.isFinite(ms)) throw new RangeError("Instante inválido.");
    const chave = politica.fusoOperacional;
    let formatador = formatadores.get(chave);
    if (!formatador) {
      formatador = new Intl.DateTimeFormat("en-CA-u-ca-gregory-nu-latn", {
        timeZone: chave, year: "numeric", month: "2-digit", day: "2-digit", era: "short",
      });
      formatadores.set(chave, formatador);
    }
    const partes = formatador.formatToParts(ms);
    const parte = (tipo: Intl.DateTimeFormatPartTypes) => partes.find(p => p.type === tipo)?.value;
    const iso = `${parte("year")?.padStart(4, "0")}-${parte("month")}-${parte("day")}`;
    if (parte("era") !== "AD" || !dataCivilValida(iso)) throw new RangeError("Data fora do calendário permitido.");
    return iso;
  } catch (erro) {
    throw new ErroTemporal("Não foi possível interpretar a data no fuso configurado.", { cause: erro });
  }
}

/** Leitura imperativa para fronteiras sem React; regras puras devem receber a data explicitamente. */
export function hojeCivilOperacional(agora: Date | number = Date.now(), politica = POLITICA_TEMPORAL): DataCivil {
  return dataCivilDoInstante(agora, politica);
}

/** Desempate preserva as frações do contrato que Date.parse trunca em milissegundos. */
export function compararInstantes(a: string, b: string): number {
  exigirInstanteISO(a);
  exigirInstanteISO(b);
  const ms = Date.parse(a) - Date.parse(b);
  if (ms) return ms;
  const fracao = (v: string) => Number((/\.(\d+)/.exec(v)?.[1] ?? "").padEnd(7, "0").slice(3));
  return fracao(a) - fracao(b);
}
