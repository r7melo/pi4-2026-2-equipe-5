import { describe, expect, it } from "vitest";
import { montarAlteracaoMaterial, opcoesCatalogoMaterial, type DadosEditorMaterial } from "./editorMaterial";
import type { Material } from "@/shared/types/materiais";
import type { Produto } from "@/shared/types/produtos";

const material: Material = { id: 1, obraId: 5, produtoId: 7, produtoNome: "Painel", quantidade: 10, quantidadeUtilizada: 0, statusLogistico: "EmSolicitacao" };
const dados: DadosEditorMaterial = { produtoId: 999, tipo: "Outro produto", quantidade: 12, quantidadeUtilizada: 2, statusLogistico: "Disponivel" };

describe("editor de materiais", () => {
  it("Engenharia altera quantidade, sem enviar produto ou campos logísticos", () => {
    expect(montarAlteracaoMaterial(material, dados, "Engenharia", false)).toEqual({ quantidade: 12 });
  });
  it("Admin edita quantidades e destino sem trocar produto", () => {
    expect(montarAlteracaoMaterial(material, dados, "Administrador", true)).toEqual({ quantidade: 12, quantidadeUtilizada: 2, statusLogistico: "Disponivel" });
  });
  it("Financeiro não altera quantidade pedida", () => {
    expect(montarAlteracaoMaterial(material, dados, "Financeiro", true)).toEqual({ quantidadeUtilizada: 2, statusLogistico: "Disponivel" });
  });
  it("material comprado não permite alterar quantidade pedida", () => {
    expect(montarAlteracaoMaterial({ ...material, statusLogistico: "Comprado" }, dados, "Administrador", true)).toEqual({ quantidadeUtilizada: 2, statusLogistico: "Disponivel" });
  });
  it("não envia campos inalterados nem limpeza sem contrato para quantidade utilizada", () => {
    expect(montarAlteracaoMaterial(material, { ...dados, quantidade: 10, quantidadeUtilizada: null, statusLogistico: "EmSolicitacao" }, "Administrador", true)).toEqual({});
  });
  it("preserva zero como quantidade utilizada explícita", () => {
    expect(montarAlteracaoMaterial({ ...material, quantidadeUtilizada: 3 }, { ...dados, quantidadeUtilizada: 0 }, "Administrador", true).quantidadeUtilizada).toBe(0);
  });
  it("opções de catálogo não expõem preço nem na busca para perfil restrito", () => {
    const produtos: Produto[] = [{ id: 7, nome: "Painel", tipo: "Módulo", unidade: "un", precoUnitario: 1234.56, ativo: true }];
    const restritas = opcoesCatalogoMaterial(produtos, false);
    expect(restritas).toEqual([{ valor: "7", rotulo: "Painel", subtitulo: "Módulo · Unidade: un", textoBusca: "Painel Módulo un" }]);
    expect(opcoesCatalogoMaterial(produtos, true)[0].subtitulo).toContain("1.234,56");
  });
});
