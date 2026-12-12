import { beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import type { Material } from "@/shared/types/materiais";
import { registrarMateriais } from "@/shared/api/mock/handlers/materiais";
import { podeAlterarQuantidadeMaterial, podeExcluirMaterial, statusPermitidosLote, planejarLoteStatus } from "@/shared/constants/statusLogistico";

const repo = vi.hoisted(() => ({ itens: [] as Material[], atualizar: vi.fn(), excluir: vi.fn() }));
const etapas = ["EmSolicitacao", "Comprado", "EmTransito", "Disponivel", "Utilizado"] as const;
const transicoes = etapas.flatMap((atual, i) => etapas.flatMap((destino, j) =>
  (["Administrador", "Financeiro"] as const).map(perfil => ({ atual, destino, perfil, esperado: j === i || j === i + 1 ? 200 : 400, altera: j === i + 1 })),
));
const bloqueiosCompra = etapas.slice(1).flatMap(status => (["Administrador", "Engenharia"] as const).map(perfil => ({ status, perfil })));
vi.mock("@/shared/api/mock/core/auth", () => ({
  resolverUsuarioAutenticadoMock: (perfil: unknown) => perfil ? { id: 1, perfil: { nomePerfil: perfil } } : undefined,
}));
vi.mock("@/shared/api/mock/dados/materiais", () => ({
  obterMateriaisArmazenados: () => repo.itens,
  obterMateriaisDaObraArmazenados: (id: number) => repo.itens.filter(m => m.obraId === id),
  atualizarMaterialArmazenado: repo.atualizar,
  removerMaterialArmazenado: repo.excluir,
  adicionarMaterialArmazenado: vi.fn(),
}));

async function enviar(perfil: string | undefined, payload: unknown, metodo: "patch" | "delete" = "patch") {
  const cliente = axios.create({ validateStatus: () => true });
  const mock = new MockAdapter(cliente);
  registrarMateriais(mock);
  try { return await cliente.request({ url: "/materiais/1", method: metodo, data: payload, headers: perfil ? { Authorization: perfil } : {} }); }
  finally { mock.restore(); }
}

beforeEach(() => {
  vi.clearAllMocks();
  repo.itens = [{ id: 1, obraId: 301, produtoId: 1, produtoNome: "Painel", quantidade: 10, quantidadeUtilizada: 2, custoUnitario: 685, statusLogistico: "EmSolicitacao" }];
  repo.atualizar.mockImplementation((id, payload) => ({ ...repo.itens[0], id, ...payload }));
  repo.excluir.mockReturnValue(true);
});

describe("materiais: contrato de edição e exclusão antes da compra", () => {
  it.each(["Administrador", "Engenharia"])("%s corrige quantidade em solicitação e exclui", async perfil => {
    const r = await enviar(perfil, { quantidade: 8 });
    expect(r.status).toBe(200);
    expect(repo.atualizar).toHaveBeenCalledWith(1, { quantidade: 8 });
    if (perfil === "Engenharia") expect(r.data).not.toHaveProperty("custoUnitario");
    expect((await enviar(perfil, undefined, "delete")).status).toBe(204);
  });

  it.each(bloqueiosCompra)("recusa quantidade e exclusão em $status para $perfil sem persistir", async ({ status, perfil }) => {
    repo.itens[0].statusLogistico = status;
    expect((await enviar(perfil, { quantidade: 8 })).data.error.code).toBe("MATERIAL_JA_COMPRADO");
    expect((await enviar(perfil, undefined, "delete")).status).toBe(409);
    expect(podeAlterarQuantidadeMaterial(perfil, repo.itens[0])).toBe(false);
    expect(podeExcluirMaterial(perfil, repo.itens[0])).toBe(false);
    expect(repo.atualizar).not.toHaveBeenCalled();
    expect(repo.excluir).not.toHaveBeenCalled();
  });

  it.each(transicoes)("$perfil: $atual → $destino retorna $esperado", async ({ perfil, atual, destino, esperado, altera }) => {
    repo.itens[0].statusLogistico = atual;
    const r = await enviar(perfil, { statusLogistico: destino });
    expect(r.status).toBe(esperado);
    if (altera) expect(repo.atualizar).toHaveBeenCalledWith(1, { statusLogistico: destino });
    else expect(repo.atualizar).not.toHaveBeenCalled();
  });

  it("ignora campos inalterados do modal e não permite trocar produto nem preço", async () => {
    expect((await enviar("Engenharia", { quantidade: 8, statusLogistico: "EmSolicitacao", quantidadeUtilizada: 2, produtoId: 1, tipo: "outro", custoUnitario: 1 })).status).toBe(200);
    expect(repo.atualizar).toHaveBeenCalledWith(1, { quantidade: 8 });
    vi.clearAllMocks();
    expect((await enviar("Administrador", { quantidade: 10, produtoId: 2 })).status).toBe(400);
    expect(repo.atualizar).not.toHaveBeenCalled();
  });

  it("respeita permissões por campo e valida a quantidade utilizada contra a quantidade final", async () => {
    expect((await enviar("Financeiro", { quantidade: 9 })).status).toBe(403);
    expect((await enviar("Financeiro", undefined, "delete")).status).toBe(403);
    expect((await enviar("Engenharia", { statusLogistico: "Comprado" })).status).toBe(403);
    expect((await enviar("Engenharia", { quantidadeUtilizada: 3 })).status).toBe(403);
    expect((await enviar("Administrador", { quantidade: 1 })).status).toBe(400);
    expect((await enviar("Financeiro", { quantidadeUtilizada: 11 })).status).toBe(400);
    expect((await enviar("InstaladorCampo", { quantidade: 8 })).status).toBe(403);
    expect((await enviar(undefined, undefined, "delete")).status).toBe(401);
    expect(repo.atualizar).not.toHaveBeenCalled();
    expect(repo.excluir).not.toHaveBeenCalled();
  });

  it("preserva a distinção entre quantidade utilizada ausente e zero registrado", async () => {
    repo.itens[0].quantidadeUtilizada = null;
    expect((await enviar("Engenharia", { quantidade: 8, quantidadeUtilizada: null })).status).toBe(200);
    vi.clearAllMocks();
    expect((await enviar("Engenharia", { quantidadeUtilizada: 0 })).status).toBe(403);
    expect(repo.atualizar).not.toHaveBeenCalled();
    expect((await enviar("Financeiro", { quantidadeUtilizada: 0 })).status).toBe(200);
    expect(repo.atualizar).toHaveBeenCalledWith(1, { quantidadeUtilizada: 0 });
  });

  it.each([{ quantidade: 0 }, { quantidade: -1 }, { quantidade: 1.5 }, { quantidadeUtilizada: -1 },
    { statusLogistico: "Inexistente" }, { statusLogistico: null }, {}, { produtoId: 2 }, { tipo: "outro" },
  ])("rejeita payload inválido sem escrita: %j", async payload => {
    expect((await enviar("Administrador", payload)).status).toBe(400);
    expect(repo.atualizar).not.toHaveBeenCalled();
  });

  it("lotes mistos oferecem destinos posteriores sem retorno ou avanço após Utilizado", () => {
    const a = repo.itens[0];
    expect(statusPermitidosLote([a, { ...a, id: 2 }]).map(o => o.valor)).toEqual(etapas.slice(1));
    expect(statusPermitidosLote([a, { ...a, id: 2, statusLogistico: "Comprado" }]).map(o => o.valor)).toEqual(etapas.slice(1));
    expect(statusPermitidosLote([{ ...a, statusLogistico: "Utilizado" }])).toEqual([]);
    expect(statusPermitidosLote([])).toEqual([]);
  });

  it("separa os itens que avançam, já chegaram e precisariam regredir", () => {
    const materiais = etapas.map((statusLogistico, id) => Object.assign({}, repo.itens[0], { id, statusLogistico }));
    expect(planejarLoteStatus(materiais, "Disponivel")).toEqual({ alterar: [0, 1, 2], manter: [3], ignorar: [4] });
    expect(planejarLoteStatus([], "Disponivel")).toEqual({ alterar: [], manter: [], ignorar: [] });
    const invalido = { ...repo.itens[0] };
    Reflect.set(invalido, "statusLogistico", null);
    expect(planejarLoteStatus([invalido], "Comprado").alterar).toEqual([]);
  });
});
