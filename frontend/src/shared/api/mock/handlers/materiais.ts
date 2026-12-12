import type MockAdapter from "axios-mock-adapter";
import {
  obterMateriaisArmazenados,
  obterMateriaisDaObraArmazenados,
  adicionarMaterialArmazenado,
  atualizarMaterialArmazenado,
  removerMaterialArmazenado,
} from "../dados/materiais";
import { buscarProdutoPorIdMock } from "../dados/produtos";
import { registrarManutencoes } from "./manutencoes";
import { registrarProdutos } from "./produtos";
import { extrairDados } from "../core/http";
import { z } from "zod";
import { resolverUsuarioAutenticadoMock } from "../core/auth";
import type { Material } from "@/shared/types/materiais";

import { proximoStatusLogistico, STATUS_LOGISTICO_OPCOES } from "@/shared/constants/statusLogistico";

const inteiroPositivo = z.number().int().positive().refine(Number.isSafeInteger);
const criar = z.object({ produtoId: inteiroPositivo, quantidade: inteiroPositivo });
const alterar = z.object({
  produtoId: inteiroPositivo.nullish(),
  quantidade: inteiroPositivo.nullish(),
  quantidadeUtilizada: z.number().int().nonnegative().refine(Number.isSafeInteger).nullish(),
  statusLogistico: z.enum(["EmSolicitacao", "Comprado", "EmTransito", "Disponivel", "Utilizado"]).nullish(),
}).refine(d => d.quantidade != null || d.quantidadeUtilizada != null || d.statusLogistico != null);
const erroValidacao: [number, unknown] = [400, { error: { code: "VALIDATION_ERROR", message: "Dados do material inválidos." } }];
const erroJaComprado: [number, unknown] = [409, { error: { code: "MATERIAL_JA_COMPRADO", message: "A quantidade e a exclusão só podem mudar em solicitação." } }];
const erroPermissao: [number, unknown] = [403, { error: { code: "ACCESS_DENIED", message: "Operação não permitida para este perfil." } }];
const erroNaoAutenticado: [number, unknown] = [401, { error: { code: "UNAUTHORIZED", message: "Sessão ausente ou expirada." } }];

const podeCriar = (authorization: unknown) => {
  const perfil = resolverUsuarioAutenticadoMock(authorization)?.perfil.nomePerfil;
  return perfil === "Administrador" || perfil === "Engenharia";
};

function serializarMaterialPorPerfil(material: Material, nomePerfil?: string): Material {
  if (nomePerfil === "Engenharia" || nomePerfil === "InstaladorCampo") {
    const { custoUnitario: _oculto, ...semValores } = material;
    return semValores;
  }
  return { ...material };
}

export function registrarMateriais(mock: MockAdapter): void {
  // Registra rotas de catálogo de produtos (/api/produtos) e manutenções mantendo zero overlap em mock/index.ts e handlers/instalador.ts.
  registrarProdutos(mock);
  registrarManutencoes(mock);

  // ─── MATERIAIS ───
  // GET /obras/:id/materiais — Rota #18
  mock.onGet(/\/obras\/\d+\/materiais\/?(\?.*)?$/).reply((config) => {
    const usuario = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!usuario) return erroNaoAutenticado;
    const match = config.url?.match(/\/obras\/(\d+)\/materiais/);
    const obraId = match ? Number(match[1]) : 0;
    const itens = obterMateriaisDaObraArmazenados(obraId)
      .map((m) => serializarMaterialPorPerfil(m, usuario.perfil.nomePerfil));
    return [200, itens];
  });

  // POST /obras/:id/materiais — Rota #19 (Fixado status inicial em EmSolicitacao e snapshot Q13 do catálogo)
  mock.onPost(/\/obras\/\d+\/materiais\/?$/).reply((config) => {
    const usuario = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!usuario) return erroNaoAutenticado;
    if (!podeCriar(config.headers?.Authorization)) return erroPermissao;
    const match = config.url?.match(/\/obras\/(\d+)\/materiais/);
    const obraId = match ? Number(match[1]) : 0;
    try {
      const validacao = criar.safeParse(extrairDados<unknown>(config.data));
      if (!validacao.success) return erroValidacao;
      const dados = validacao.data;

      const produtoCatalogo = buscarProdutoPorIdMock(dados.produtoId);
      if (!produtoCatalogo?.ativo) return [400, { error: { code: "PRODUTO_INATIVO", message: "Selecione um produto ativo do catálogo." } }];
      const body: Omit<Material, "id" | "obraId"> = {
        produtoId: produtoCatalogo.id, produtoNome: produtoCatalogo.nome, tipo: produtoCatalogo.tipo,
        descricao: produtoCatalogo.nome, unidade: produtoCatalogo.unidade,
        custoUnitario: produtoCatalogo.precoUnitario ?? 0, quantidade: dados.quantidade,
        quantidadeUtilizada: null, statusLogistico: "EmSolicitacao",
      };
      const novo = adicionarMaterialArmazenado(obraId, body);
      if (!novo) return [404, { error: { code: "OBRA_NOT_FOUND", message: "Obra não encontrada." } }];
      return [201, serializarMaterialPorPerfil(novo, usuario.perfil.nomePerfil)];
    } catch {
      return [400, { error: { code: "VALIDATION_ERROR", message: "Erro ao adicionar material." } }];
    }
  });

  // PATCH /materiais/:id: same field permissions and transitions as the backend branch.
  mock.onPatch(/\/materiais\/\d+\/?$/).reply((config) => {
    const usuario = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!usuario) return erroNaoAutenticado;
    const perfil = usuario.perfil.nomePerfil;
    if (!["Administrador", "Engenharia", "Financeiro"].includes(perfil)) return erroPermissao;
    const id = Number(config.url?.match(/\/materiais\/(\d+)/)?.[1]);
    const body = extrairDados<Record<string, unknown>>(config.data);
    if (body?.statusLogistico != null && !STATUS_LOGISTICO_OPCOES.some(o => o.valor === body.statusLogistico)) {
      return [400, { error: { code: "INVALID_STATUS_LOGISTICO", message: "Status logístico inválido." } }];
    }
    const validacao = alterar.safeParse(body);
    if (!validacao.success) return erroValidacao;
    const atual = obterMateriaisArmazenados().find(m => m.id === id);
    if (!atual) return [404, { error: { code: "MATERIAL_NOT_FOUND", message: "Material não encontrado." } }];
    const e = validacao.data;
    if (e.produtoId != null && e.produtoId !== atual.produtoId) return erroValidacao;
    const quantidade = e.quantidade != null && e.quantidade !== atual.quantidade ? e.quantidade : undefined;
    const utilizada = e.quantidadeUtilizada != null && e.quantidadeUtilizada !== atual.quantidadeUtilizada ? e.quantidadeUtilizada : undefined;
    const status = e.statusLogistico != null && e.statusLogistico !== atual.statusLogistico ? e.statusLogistico : undefined;
    if ((perfil === "Engenharia" && (utilizada !== undefined || status !== undefined)) ||
        (perfil === "Financeiro" && quantidade !== undefined)) return erroPermissao;
    if (quantidade !== undefined && atual.statusLogistico !== "EmSolicitacao") return erroJaComprado;
    if (status !== undefined && status !== proximoStatusLogistico(atual.statusLogistico)) {
      return [400, { error: { code: "INVALID_STATUS_LOGISTICO", message: "Avance apenas para a próxima etapa logística." } }];
    }
    if ((utilizada ?? atual.quantidadeUtilizada ?? 0) > (quantidade ?? atual.quantidade)) return erroValidacao;
    const payload: Partial<Material> = {
      ...(quantidade !== undefined ? { quantidade } : {}),
      ...(utilizada !== undefined ? { quantidadeUtilizada: utilizada } : {}),
      ...(status !== undefined ? { statusLogistico: status } : {}),
    };
    const atualizado = Object.keys(payload).length ? atualizarMaterialArmazenado(id, payload) : atual;
    return [200, serializarMaterialPorPerfil(atualizado!, perfil)];
  });

  // DELETE /materiais/:id — Rota restrita a Administrador e Engenharia
  mock.onDelete(/\/materiais\/\d+\/?$/).reply((config) => {
    const match = config.url?.match(/\/materiais\/(\d+)/);
    const id = match ? Number(match[1]) : 0;
    if (!resolverUsuarioAutenticadoMock(config.headers?.Authorization)) return erroNaoAutenticado;
    if (!podeCriar(config.headers?.Authorization)) return erroPermissao;
    const atual = obterMateriaisArmazenados().find(m => m.id === id);
    if (!atual) return [404, { error: { code: "MATERIAL_NOT_FOUND", message: "Material não encontrado." } }];
    if (atual.statusLogistico !== "EmSolicitacao") return erroJaComprado;
    const removido = removerMaterialArmazenado(id);
    if (!removido) {
      return [404, { error: { code: "MATERIAL_NOT_FOUND", message: "Material não encontrado." } }];
    }
    return [204, undefined];
  });
}
