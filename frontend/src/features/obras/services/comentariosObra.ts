import { exigirInstanteISO } from "@/shared/lib/datas/instantes";
import { api } from "@/shared/api/api";
import type { ComentarioObra } from "@/shared/types/obras";

/** GET /api/obras/{id}/comentarios — Rota #22 do Contrato Oficial 07-api */
export async function listarComentarios(obraId: number): Promise<ComentarioObra[]> {
  const { data } = await api.get<ComentarioObra[]>(`/obras/${obraId}/comentarios`);
  data.forEach(item => exigirInstanteISO(item.dataRegistro));
  return data;
}

/** POST /api/obras/{id}/comentarios — Rota #23 do Contrato Oficial 07-api */
export async function adicionarComentario(obraId: number, descricao: string, sessao403?: number): Promise<ComentarioObra> {
  const { data } = await api.post<ComentarioObra>(`/obras/${obraId}/comentarios`, { descricao }, { sessao403 });
  exigirInstanteISO(data.dataRegistro);
  return data;
}

/** PUT /api/comentarios/{id} — Rota #24 do Contrato Oficial 07-api (Exclusivo Administrador, RF-12) */
export async function editarComentario(id: number, descricao: string, sessao403?: number): Promise<ComentarioObra> {
  const { data } = await api.put<ComentarioObra>(`/comentarios/${id}`, { descricao }, { sessao403 });
  exigirInstanteISO(data.dataRegistro);
  return data;
}

/** DELETE /api/comentarios/{id} — Rota #25 do Contrato Oficial 07-api (Exclusivo Administrador, RF-12) */
export async function excluirComentario(id: number, sessao403?: number): Promise<void> {
  await api.delete(`/comentarios/${id}`, { sessao403 });
}
