import { useContext, useSyncExternalStore } from "react";
import { TempoContext } from "@/shared/contexts/TempoContext";
import { ErroTemporal } from "@/shared/lib/datas/instantes";
import type { RelogioTemporal } from "@/shared/types/tempo";

export function useRelogioTemporal(): RelogioTemporal {
  const relogio = useContext(TempoContext);
  if (!relogio) throw new ErroTemporal("O contexto de datas não está disponível.");
  return relogio;
}

export function useSnapshotTemporal() {
  const relogio = useRelogioTemporal();
  return useSyncExternalStore(relogio.assinar, relogio.obterSnapshot, relogio.obterSnapshot);
}

export function useHojeOperacional(): string {
  const snapshot = useSnapshotTemporal();
  if (snapshot.estado === "erro") throw snapshot.erro;
  return snapshot.hojeCivil;
}
