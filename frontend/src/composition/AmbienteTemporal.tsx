import { useState, type ReactNode } from "react";
import { TempoContext } from "@/shared/contexts/TempoContext";
import { criarRelogioTemporal } from "@/shared/lib/relogio";
import type { RelogioTemporal } from "@/shared/types/tempo";

export function AmbienteTemporal({ children, relogio }: { children: ReactNode; relogio?: RelogioTemporal }) {
  const [instancia] = useState(() => relogio ?? criarRelogioTemporal());
  return <TempoContext value={instancia}>{children}</TempoContext>;
}
