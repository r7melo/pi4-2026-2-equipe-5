import { api, ApiErro } from "@/shared/api/api";
import { capturarSessaoOperacional, exigirSessaoOperacional, herdarContexto403, statusHttp } from "@/shared/lib/sessaoOperacao";
import { caminhoAvancoMaterial, obterMetaStatusLogistico, statusLogisticoValido } from "@/shared/constants/statusLogistico";
import type { Material, CriarMaterialPayload, StatusLogistico } from "@/shared/types/materiais";
import type { Produto } from "@/shared/types/produtos";
import type { AtualizarMaterialPayload } from "../types/gestaoMateriais";

function validarMaterialCatalogo(material: Material): Material {
  if (!material || !Number.isSafeInteger(material.produtoId) || material.produtoId <= 0 ||
      typeof material.produtoNome !== "string" || !material.produtoNome.trim()) {
    throw new ApiErro(502, "MATERIAL_SEM_CATALOGO", "A API retornou um material sem vínculo válido com o catálogo de produtos.");
  }
  if (!statusLogisticoValido(material.statusLogistico)) {
    throw new ApiErro(502, "MATERIAL_STATUS_INVALIDO", "A API retornou um material sem status logístico válido.");
  }
  return material;
}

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
    // Descartar respostas antigas (400/500/403) se a sessão mudou durante a requisição.
    exigirSessaoOperacional(origem);
    throw erro;
  }
}

/** GET /api/obras/{obraId} — Consulta contextual simplificada para cabeçalhos sem acoplar fatias */
export function buscarContextoObra(
  obraId: number,
  sessao?: number,
  signal?: AbortSignal
): Promise<{ id: number; cliente?: { nome: string } }> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<{ id: number; cliente?: { nome: string } }>(
      `/obras/${obraId}`,
      { sessao403: origem, politica401: "sessao", suprimirToast403: true, signal }
    );
    return data;
  });
}

/** GET /api/obras/{obraId}/materiais — Rota #18 do Contrato */
export function listarMateriais(
  obraId: number,
  sessao?: number,
  signal?: AbortSignal
): Promise<Material[]> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<Material[]>(`/obras/${obraId}/materiais`, {
      timeout: 15000,
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
      signal,
    });
    return data.map(validarMaterialCatalogo);
  });
}

/** POST /api/obras/{obraId}/materiais — Rota #19 do Contrato */
export function registrarMaterial(
  obraId: number,
  payload: CriarMaterialPayload,
  sessao?: number
): Promise<Material> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.post<Material>(`/obras/${obraId}/materiais`, { produtoId: payload.produtoId, quantidade: payload.quantidade }, {
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
    });
    return validarMaterialCatalogo(data);
  });
}

/** PATCH /api/materiais/{id} — Rota #20 para status; edição cadastral de tipo/quantidade é extensão local */
export function atualizarMaterial(
  id: number,
  payload: AtualizarMaterialPayload,
  sessao?: number
): Promise<Material> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.patch<Material>(`/materiais/${id}`, payload, {
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
    });
    return validarMaterialCatalogo(data);
  });
}

/** GET /api/produtos — Seleção de itens ativos do catálogo sem acoplamento entre fatias */
export function listarProdutosCatalogoAtivos(
  sessao?: number,
  signal?: AbortSignal
): Promise<Produto[]> {
  return executarNaSessao(sessao, async (origem) => {
    const { data } = await api.get<Produto[]>("/produtos", {
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
      signal,
    });
    return data;
  });
}

/** PATCH /api/materiais/{id} — Rota #20 do Contrato (atualização de status logístico e quantidade utilizada) */
export function atualizarStatusMaterial(
  id: number,
  statusLogistico: StatusLogistico | undefined,
  obraId: number,
  sessao?: number,
  quantidadeUtilizada?: number | null
): Promise<Material> {
  const payload: AtualizarMaterialPayload = {
    ...(statusLogistico !== undefined ? { statusLogistico } : {}),
    ...(quantidadeUtilizada !== undefined ? { quantidadeUtilizada } : {}),
  };
  return atualizarDadosMaterial(id, payload, obraId, sessao);
}

export class AvancoMaterialInterrompido extends Error {
  readonly status: number | undefined;
  readonly materialId: number;
  readonly ultimaEtapa: StatusLogistico;
  constructor(materialId: number, ultimaEtapa: StatusLogistico, causa: unknown) {
    super(`Material #${materialId}: avanço interrompido. Última etapa confirmada: ${obterMetaStatusLogistico(ultimaEtapa).rotulo}. Confira a lista antes de tentar novamente.`, { cause: causa });
    this.name = "AvancoMaterialInterrompido";
    this.materialId = materialId;
    this.ultimaEtapa = ultimaEtapa;
    this.status = statusHttp(causa);
    if (causa instanceof Error) herdarContexto403(causa, this);
  }
}

/** Selecionar um destino posterior executa somente transições unitárias aceitas pela API. */
export async function atualizarDadosMaterial(
  id: number,
  payload: AtualizarMaterialPayload,
  obraId: number,
  sessao?: number
): Promise<Material> {
  const origem = sessao ?? capturarSessaoOperacional();
  const { statusLogistico: destino, ...campos } = payload;
  if (destino === undefined) return atualizarMaterial(id, campos, origem);
  if (destino === null) throw new ApiErro(400, "STATUS_INVALIDO", "Selecione uma etapa válida para o material.");

  // Relê o estado persistido para retomar uma operação parcial sem repetir avanços.
  let material = (await listarMateriais(obraId, origem)).find(m => m.id === id);
  if (!material) throw new ApiErro(404, "MATERIAL_NAO_ENCONTRADO", "Material não encontrado na obra.");
  const caminho = caminhoAvancoMaterial(material.statusLogistico, destino);
  if (!caminho) throw new ApiErro(400, "STATUS_INVALIDO", "Não é possível regredir a etapa do material.");

  const etapaInicial = material.statusLogistico;
  try {
    // Corrigir quantidades antes da compra; nunca reenviá-las nas etapas seguintes.
    if (Object.keys(campos).length) material = await atualizarMaterial(id, campos, origem);
    for (const statusLogistico of caminho) {
      // O próximo PATCH depende da confirmação da etapa anterior pelo backend.
      // oxlint-disable-next-line no-await-in-loop
      material = await atualizarMaterial(id, { statusLogistico }, origem);
      if (material.statusLogistico !== statusLogistico) throw new Error("Etapa não confirmada pelo servidor.");
    }
    return material;
  } catch (erro) {
    exigirSessaoOperacional(origem);
    if (material.statusLogistico && material.statusLogistico !== etapaInicial) {
      throw new AvancoMaterialInterrompido(id, material.statusLogistico, erro);
    }
    throw erro;
  }
}

/** DELETE /api/materiais/{id} — Remoção de insumo da obra (extensão local) */
export function excluirMaterial(id: number, sessao?: number): Promise<void> {
  return executarNaSessao(sessao, async (origem) => {
    await api.delete(`/materiais/${id}`, {
      sessao403: origem,
      politica401: "sessao",
      suprimirToast403: true,
    });
  });
}
