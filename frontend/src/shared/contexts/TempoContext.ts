import { createContext } from "react";
import type { RelogioTemporal } from "@/shared/types/tempo";

export const TempoContext = createContext<RelogioTemporal | null>(null);
