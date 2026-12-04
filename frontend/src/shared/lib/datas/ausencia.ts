import { dataCivilValida } from "./civil";
import { ErroTemporal } from "./instantes";

/** Omissão/null são ausência no wire; string vazia ou calendário impossível são falha de contrato. */
export function normalizarDataCivilOpcional(valor: unknown, campo: string): string | null {
  if (valor == null) return null;
  if (!dataCivilValida(valor)) throw new ErroTemporal(`O servidor retornou ${campo} inválida.`);
  return valor;
}
