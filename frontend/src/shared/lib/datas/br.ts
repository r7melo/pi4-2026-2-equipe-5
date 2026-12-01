import { dataCivilValida, hojeCivilSaoPaulo, instanteISOValido } from "./civil";

/** Converte data civil ISO (`YYYY-MM-DD` ou prefixo de timestamp) para `dd/mm/aaaa`. */
export function isoParaDataBR(iso?: string | null): string {
  if (!iso || typeof iso !== "string") return "";
  const prefixo = iso.trim().split(/[T ]/)[0];
  if (!dataCivilValida(prefixo)) return "";
  const [ano, mes, dia] = prefixo.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Formata data civil ISO ou timestamp para `dd/mm/aaaa`, retornando `"—"` se vazia ou inválida. */
export function formatarDataBR(iso?: string | null): string {
  return isoParaDataBR(iso) || "—";
}

/**
 * Formata instante ISO com fuso (`...Z` ou `±HH:MM`) para `dd/mm/aaaa` no fuso `America/Sao_Paulo`.
 * Se receber data civil pura (`YYYY-MM-DD`), preserva sem conversão de fuso; retorna `"—"` se inválida.
 */
export function formatarDataInstanteBR(valor?: string | null): string {
  if (!valor || typeof valor !== "string") return "—";
  const limpo = valor.trim();
  if (instanteISOValido(limpo)) {
    return isoParaDataBR(hojeCivilSaoPaulo(new Date(limpo))) || "—";
  }
  return formatarDataBR(limpo);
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
