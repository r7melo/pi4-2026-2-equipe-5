import { dataCivilValida } from "./civil";
import { dataCivilDoInstante, ErroTemporal, exigirInstanteISO } from "./instantes";
import { POLITICA_TEMPORAL } from "@/shared/constants/tempo";
import type { PoliticaTemporal } from "@/shared/types/tempo";

/** Converte somente data civil ISO para dd/mm/aaaa. */
export function isoParaDataBR(iso?: string | null): string {
  if (!iso || typeof iso !== "string") return "";
  if (!dataCivilValida(iso)) return "";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Ausência é um placeholder; dado presente inválido é erro de contrato. */
export function formatarDataBR(iso?: string | null): string {
  if (iso === undefined || iso === null || iso === "") return "—";
  if (!dataCivilValida(iso)) throw new ErroTemporal("Foi recebida uma data civil inválida.");
  return isoParaDataBR(iso);
}

/**
 * Projeta um instante para o calendário operacional explícito. Nunca aceita uma data sem hora/zona.
 */
export function formatarDataInstanteBR(valor?: string | null, politica: PoliticaTemporal = POLITICA_TEMPORAL): string {
  if (valor === undefined || valor === null || valor === "") return "—";
  return isoParaDataBR(dataCivilDoInstante(Date.parse(exigirInstanteISO(valor)), politica));
}

export function formatarDataHoraInstanteBR(valor?: string | null, politica: PoliticaTemporal = POLITICA_TEMPORAL): string {
  if (valor === undefined || valor === null || valor === "") return "—";
  const instante = exigirInstanteISO(valor);
  try {
    return new Intl.DateTimeFormat(politica.locale, {
      timeZone: politica.fusoOperacional, day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short",
    }).format(Date.parse(instante));
  } catch (erro) {
    throw new ErroTemporal("Não foi possível apresentar a data e hora no fuso configurado.", { cause: erro });
  }
}

/** Aplica máscara numérica incremental `dd/mm/aaaa` (máximo 8 dígitos). */
export function mascararDataBR(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/** Valida `dd/mm/aaaa` no calendário civil e devolve `YYYY-MM-DD`, ou `null` se inválida. */
export function dataBRParaIso(br: string): string | null {
  const limpo = br.trim();
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(limpo)) return null;
  const [dia, mes, ano] = limpo.split("/");
  const iso = `${ano}-${mes}-${dia}`;
  return dataCivilValida(iso) ? iso : null;
}
