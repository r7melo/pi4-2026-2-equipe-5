import { api } from "@/shared/api/api";
import type { SubStatusPosObra } from "@/shared/constants/kanbanStatus";
import type { MoverStatusResposta } from "../types/kanban";

/** PATCH /api/obras/{id}/status — Rota #7 do Contrato (Movimentação de Raia / Pós-obra) */
export async function moverStatusObra(
  id: number,
  statusNovo: string,
  observacao?: string,
  sessao403?: number,
  subStatusPosObra?: SubStatusPosObra | null
): Promise<MoverStatusResposta> {
  const payload: {
    statusNovo: string;
    observacao?: string;
    subStatusPosObra?: SubStatusPosObra | null;
  } = {
    statusNovo,
    observacao,
  };
  if (subStatusPosObra !== undefined) {
    payload.subStatusPosObra = subStatusPosObra;
  }
  const { data } = await api.patch<MoverStatusResposta>(`/obras/${id}/status`, payload, { sessao403 });
  return data;
}
