import { api } from "@/shared/api/api";
import type { ObraCadastrada } from "../types/clientes";
import type {
  ListaObras,
  DadosHomologacao,
  ObraDetalhe,
  EditarObraPayload,
  HistoricoObra,
  ComentarioObra,
  CategoriaObra,
} from "../types/obras";
import type { CriarObraPayload, ObraCriadaResposta } from "../types/obrasCadastro";
import type { StatusObra } from "@/shared/constants/kanbanStatus";
import { hojeCivilSaoPaulo } from "@/shared/lib/datas/civil";

/** GET /api/obras — Rota #4 do Contrato Oficial */
export async function listarObras(params?: {
  status?: string;
  clienteNome?: string;
  page?: number;
  pageSize?: number;
}): Promise<ListaObras> {
  const { data } = await api.get<ListaObras>("/obras", { params });
  return data;
}

/** DELETE /api/obras/{id} — Rota #11 do Contrato Oficial */
export async function excluirObra(id: number, sessao403?: number): Promise<void> {
  await api.delete(`/obras/${id}`, { sessao403 });
}

/** POST /api/obras — Rota #7 do Contrato (RF-03) */
export async function criarObra(payload: CriarObraPayload, sessao403?: number): Promise<ObraCadastrada> {
  const pagamento = {
    prazoContratualDias: payload.pagamento.prazoContratualDias,
    dataConfirmacao:
      payload.pagamento.dataConfirmacao ||
      hojeCivilSaoPaulo(),
  };

  const enderecoEfetivo =
    payload.endereco?.trim() ||
    payload.cliente?.endereco?.trim() ||
    "";

  const corpo = payload.cliente
    ? {
        cliente: {
          nome: payload.cliente.nome.trim(),
          cpfCnpj: payload.cliente.cpfCnpj.replace(/\D/g, ""),
          cidade: payload.cliente.cidade?.trim() || payload.cidade?.trim(),
          endereco: payload.cliente.endereco?.trim() || enderecoEfetivo,
          telefone: payload.cliente.telefone?.trim() || undefined,
          email: payload.cliente.email?.trim() || undefined,
          dadosContrato: payload.cliente.dadosContrato || undefined,
        },
        categoria: payload.categoria || "Residencial",
        quantidadePaineis: payload.quantidadePaineis,
        quantidadeInversores: payload.quantidadeInversores ?? 1,
        endereco: enderecoEfetivo,
        descricao: payload.descricao?.trim() || undefined,
        dataInicioEstimada: payload.dataInicioEstimada,
        dataFimEstimada: payload.dataFimEstimada,
        pagamento,
      }
    : {
        clienteId: payload.clienteId!,
        categoria: payload.categoria || "Residencial",
        quantidadePaineis: payload.quantidadePaineis,
        quantidadeInversores: payload.quantidadeInversores ?? 1,
        endereco: enderecoEfetivo,
        descricao: payload.descricao?.trim() || undefined,
        dataInicioEstimada: payload.dataInicioEstimada,
        dataFimEstimada: payload.dataFimEstimada,
        pagamento,
      };

  const { data: resposta } = await api.post<ObraCriadaResposta>("/obras", corpo, { suprimirToast403: true, sessao403 });
  return {
    id: resposta.id,
    clienteId: resposta.clienteId,
    clienteNome: payload.cliente?.nome || payload.clienteNome || "",
    status: resposta.status as StatusObra,
    categoria: (payload.categoria as CategoriaObra) || "Residencial",
    quantidadePaineis: payload.quantidadePaineis,
    dataFimEstimada: resposta.dataFimEstimada || payload.dataFimEstimada,
  };
}

/** GET /api/obras/{id} — Rota #8 do Contrato Oficial 07-api */
export async function buscarObra(id: number): Promise<ObraDetalhe> {
  const { data } = await api.get<ObraDetalhe>(`/obras/${id}`);
  return data;
}

/** PUT /api/obras/{id} — Rota #9 do Contrato Oficial 07-api (UC-17) */
export async function atualizarObra(id: number, payload: EditarObraPayload, sessao403?: number): Promise<ObraDetalhe> {
  const { data } = await api.put<ObraDetalhe>(`/obras/${id}`, payload, { sessao403 });
  return data;
}

/** GET /api/obras/{id}/historico — Rota #15 do Contrato Oficial 07-api */
export async function listarHistorico(obraId: number): Promise<HistoricoObra[]> {
  const { data } = await api.get<HistoricoObra[]>(`/obras/${obraId}/historico`);
  return data;
}

/** GET /api/obras/{id}/comentarios — Rota #16 do Contrato Oficial 07-api */
export async function listarComentarios(obraId: number): Promise<ComentarioObra[]> {
  const { data } = await api.get<ComentarioObra[]>(`/obras/${obraId}/comentarios`);
  return data;
}

/** POST /api/obras/{id}/comentarios — Rota #23 do Contrato Oficial 07-api */
export async function adicionarComentario(obraId: number, descricao: string, sessao403?: number): Promise<ComentarioObra> {
  const { data } = await api.post<ComentarioObra>(`/obras/${obraId}/comentarios`, { descricao }, { sessao403 });
  return data;
}

/** PUT /api/comentarios/{id} — Rota #24 do Contrato Oficial 07-api (Exclusivo Administrador, RF-12) */
export async function editarComentario(id: number, descricao: string, sessao403?: number): Promise<ComentarioObra> {
  const { data } = await api.put<ComentarioObra>(`/comentarios/${id}`, { descricao }, { sessao403 });
  return data;
}

/** DELETE /api/comentarios/{id} — Rota #25 do Contrato Oficial 07-api (Exclusivo Administrador, RF-12) */
export async function excluirComentario(id: number, sessao403?: number): Promise<void> {
  await api.delete(`/comentarios/${id}`, { sessao403 });
}

/** GET /api/obras/{id}/homologacao — Rota de Homologação (RF-17) */
export async function obterHomologacaoObra(obraId: number): Promise<DadosHomologacao> {
  const { data } = await api.get<DadosHomologacao>(`/obras/${obraId}/homologacao`);
  return data;
}
