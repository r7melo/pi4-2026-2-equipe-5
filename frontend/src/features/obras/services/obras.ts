import { normalizarDataCivilOpcional } from "@/shared/lib/datas/ausencia";
import { historicoObraSchema } from "@/shared/lib/historicoObra";
import { api } from "@/shared/api/api";
import { criarObraPayloadSchema } from "@/shared/types/obrasCadastro";
import type {
  ListaObras,
  DadosHomologacao,
  ObraDetalhe,
  EditarObraPayload,
  HistoricoObra,
} from "../types/obras";
import type { CriarObraPayload, ObraCriadaResposta } from "../types/obrasCadastro";

/** GET /api/obras — Rota #12 do Contrato Oficial */
export async function listarObras(params?: {
  status?: string;
  clienteNome?: string;
  page?: number;
  pageSize?: number;
}): Promise<ListaObras> {
  const { data } = await api.get<ListaObras>("/obras", { params });
  return { ...data, itens: data.itens.map(obra => Object.assign({}, obra, { dataFimEstimada: normalizarDataCivilOpcional(obra.dataFimEstimada, `previsão da obra #${obra.id}`) })) };
}

/** DELETE /api/obras/{id} — Rota #16 do Contrato Oficial */
export async function excluirObra(id: number, sessao403?: number): Promise<void> {
  await api.delete(`/obras/${id}`, { sessao403 });
}

/** POST /api/obras — Rota #13 do Contrato (RF-03) */
export async function criarObra(payload: CriarObraPayload, sessao403?: number): Promise<ObraCriadaResposta> {
  const corpo = criarObraPayloadSchema.parse(payload);
  const { data } = await api.post<ObraCriadaResposta>("/obras", corpo, { suprimirToast403: true, sessao403 });
  return data;
}

/** GET /api/obras/{id} — Rota #14 do Contrato Oficial 07-api */
export async function buscarObra(id: number): Promise<ObraDetalhe> {
  const { data } = await api.get<ObraDetalhe>(`/obras/${id}`);
  return { ...data, dataInicioEstimada: normalizarDataCivilOpcional(data.dataInicioEstimada, "data inicial estimada"), dataFimEstimada: normalizarDataCivilOpcional(data.dataFimEstimada, "data final estimada") };
}

/** PUT /api/obras/{id} — Rota #15 do Contrato Oficial 07-api (UC-17) */
export async function atualizarObra(id: number, payload: EditarObraPayload, sessao403?: number): Promise<ObraDetalhe> {
  const { data } = await api.put<ObraDetalhe>(`/obras/${id}`, payload, { sessao403 });
  return data;
}

/** GET /api/obras/{id}/historico — Rota #21 do Contrato Oficial 07-api */
export async function listarHistorico(obraId: number): Promise<HistoricoObra[]> {
  const { data } = await api.get<unknown>(`/obras/${obraId}/historico`);
  return historicoObraSchema.array().parse(data);
}

/** GET /api/obras/{id}/homologacao — Rota de Homologação (RF-17) */
export async function obterHomologacaoObra(obraId: number): Promise<DadosHomologacao> {
  const { data } = await api.get<DadosHomologacao>(`/obras/${obraId}/homologacao`);
  return data;
}
