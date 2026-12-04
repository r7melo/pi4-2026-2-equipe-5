import { exigirInstanteISO } from "@/shared/lib/datas/instantes";
import axios from "axios";
import { api } from "@/shared/api/api";
import { capturarSessaoOperacional, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import type { InstalacaoDetalhe, InstalacaoItemResumo } from "../types/instalador";
import type { ComentarioManutencaoResposta, ConcluirManutencaoPayload, CriarComentarioManutencaoPayload, ManutencaoConcluidaResposta, ManutencaoInstalador, StatusManutencao } from "@/shared/types/instalador";

async function executarNaSessao<T>(
  sessao: number | undefined,
  acao: (origem: number) => Promise<T>
): Promise<T> {
  const origem = sessao ?? capturarSessaoOperacional();
  exigirSessaoOperacional(origem);
  try {
    const data = await acao(origem);
    exigirSessaoOperacional(origem);
    return data;
  } catch (erro) {
    exigirSessaoOperacional(origem);
    throw erro;
  }
}

export function extrairMensagemErroInstalador(erro: unknown, fallback: string): string {
  if (axios.isAxiosError(erro)) {
    const corpo = erro.response?.data as
      | { error?: { message?: string }; message?: string }
      | undefined;
    const msg = corpo?.error?.message || corpo?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  if (erro instanceof Error && erro.message.trim()) return erro.message;
  return fallback;
}

/** GET /api/instalador/instalacoes — Rota #37 do Contrato Oficial */
export function listarInstalacoes(sessao?: number, signal?: AbortSignal): Promise<InstalacaoItemResumo[]> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<InstalacaoItemResumo[]>("/instalador/instalacoes", {
      sessao403: origem, politica401: "sessao", suprimirToast403: true, signal,
    });
    return data;
  });
}

/** GET /api/instalador/instalacoes/{obraId} — Rota #38 do Contrato Oficial */
export function obterDetalhesInstalacao(obraId: number, sessao?: number, signal?: AbortSignal): Promise<InstalacaoDetalhe> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<InstalacaoDetalhe>(`/instalador/instalacoes/${obraId}`, {
      sessao403: origem, politica401: "sessao", suprimirToast403: true, signal,
    });
    return data;
  });
}

/** GET /api/instalador/manutencoes — Rota #39 do Contrato Oficial */
export function listarManutencoesInstalador(
  status?: StatusManutencao,
  sessao?: number,
  signal?: AbortSignal
): Promise<ManutencaoInstalador[]> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<ManutencaoInstalador[]>("/instalador/manutencoes", {
      params: status ? { status } : undefined,
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
      signal,
    });
    data.forEach(item => { if (item.dataConclusao != null) exigirInstanteISO(item.dataConclusao); });
    return data;
  });
}

/** PATCH /api/manutencoes/{id}/concluir — Rota #40 do Contrato Oficial */
export function concluirManutencao(
  id: number,
  payload: ConcluirManutencaoPayload,
  sessao?: number
): Promise<ManutencaoConcluidaResposta> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.patch<ManutencaoConcluidaResposta>(
      `/manutencoes/${id}/concluir`,
      payload,
      {
        sessao403: origem,
        politica401: "sessao",
        suprimirToast403: true,
      }
    );
    exigirInstanteISO(data.dataConclusao);
    return data;
  });
}

/** POST /api/manutencoes/{id}/comentarios — Rota #41 do Contrato Oficial */
export function comentarManutencao(
  id: number,
  payload: CriarComentarioManutencaoPayload,
  sessao?: number
): Promise<ComentarioManutencaoResposta> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.post<ComentarioManutencaoResposta>(
      `/manutencoes/${id}/comentarios`,
      payload,
      {
        sessao403: origem,
        politica401: "sessao",
        suprimirToast403: true,
      }
    );
    exigirInstanteISO(data.dataRegistro);
    return data;
  });
}
