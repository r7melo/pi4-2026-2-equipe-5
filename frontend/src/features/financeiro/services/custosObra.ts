import { api } from "@/shared/api/api";
import type { DREObra } from "@/shared/types/dre";
import type { CustosObra, AtualizarCustosPayload, RelatorioCusto } from "@/shared/types/relatorios";

export async function buscarDreObra(obraId: number): Promise<DREObra> {
  const { data } = await api.get<DREObra>(`/obras/${obraId}/dre`);
  return data;
}

export async function buscarRelatorioCustoObra(obraId: number): Promise<RelatorioCusto> {
  const { data } = await api.get<RelatorioCusto>(`/obras/${obraId}/relatorio-custo`);
  return data;
}

export async function buscarCustosObra(obraId: number): Promise<CustosObra> {
  const { data } = await api.get<CustosObra>(`/obras/${obraId}/custos`);
  return data;
}

export async function atualizarCustosObra(obraId: number, payload: AtualizarCustosPayload): Promise<CustosObra> {
  const { data } = await api.post<CustosObra>(`/obras/${obraId}/custos`, payload);
  return data;
}

