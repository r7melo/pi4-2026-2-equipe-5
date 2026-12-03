export { novaObraSchema } from "@/shared/types/obrasCadastro";
export type { NovaObraInput, NovaObraFormData } from "@/shared/types/obrasCadastro";

export type { CriarObraPayload } from "@/shared/types/obrasCadastro";
import type { StatusObra } from "@/shared/constants/kanbanStatus";

export interface ObraCriadaResposta {
  id: number;
  status: StatusObra;
  clienteId: number;
  dataInicioEstimada: string;
  dataFimEstimada: string;
  dataInicioReal?: string | null;
  dataFimReal?: string | null;
  criadoEm?: string;
}

