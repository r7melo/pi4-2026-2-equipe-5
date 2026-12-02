import { describe, expect, it } from "vitest";
import { gerarDadosCenario } from "./gerarCenario";
import { cenarioSchema } from "../core/contratosCenario";
import { validarProgramacoes } from "@/shared/lib/validarProgramacoes";
import { programacoesPublicasValidas } from "@/features/cronograma/lib/compartilhamento";
import { buscarProdutoPorIdMock } from "./produtos";

describe("cenário sem equipes fixas", () => {
  it("gera programações válidas com participações temporais e contas sem equipe fixa", () => {
    const dados = gerarDadosCenario("2026-12-01");
    const cenario = { versao: 1, massa: 3, geracao: crypto.randomUUID(), dataBase: "2026-12-01", revisao: 0, dados };
    expect(cenarioSchema.safeParse(cenario).success).toBe(true);
    expect(cenarioSchema.safeParse({ ...cenario, massa: 1 }).success).toBe(false);
    expect(cenarioSchema.safeParse({ ...cenario, massa: 2 }).success).toBe(false);
    const materiais = JSON.parse(dados.mock_materiais);
    for (const material of materiais) {
      expect(buscarProdutoPorIdMock(material.produtoId)?.nome).toBe(material.produtoNome);
    }
    const semCatalogo = materiais.map(({ produtoId: _id, produtoNome: _nome, ...material }: Record<string, unknown>) => material);
    expect(cenarioSchema.safeParse({ ...cenario, dados: { ...dados, mock_materiais: JSON.stringify(semCatalogo) } }).success).toBe(false);
    const programacoes = validarProgramacoes(JSON.parse(dados.mock_programacoes_v4));
    expect(programacoes.length).toBeGreaterThan(0);
    for (const p of programacoes) {
      expect(p).not.toHaveProperty("equipeId");
      expect(p.equipe.integrantes.length).toBeGreaterThan(0);
    }
    const gestao = JSON.parse(dados.mock_gestao_usuarios_v1);
    expect(gestao).not.toHaveProperty("equipes");
    for (const usuario of [...gestao.novos, ...Object.values(gestao.contas)]) {
      expect(usuario).not.toHaveProperty("equipeId");
    }
  });

  it("aceita apenas contagens temporais no contrato público, sem integrantes ou equipe fixa", () => {
    const p = { id: 1, obraId: 301, dataInicio: "2026-12-01", dataFim: "2026-12-04", prioridade: 1 };
    const equipe = { pessoasPrevistas: 2, pessoasAlocadas: 1, pessoasFaltantes: 1, pessoaDia: 4 };
    expect(programacoesPublicasValidas([{ ...p, equipe }])).toBe(true);
    expect(programacoesPublicasValidas([{ ...p, equipeId: 1 }])).toBe(false);
    expect(programacoesPublicasValidas([{ ...p, equipe, equipeId: 1 }])).toBe(false);
    expect(programacoesPublicasValidas([{ ...p, equipe: { ...equipe, integrantes: [] } }])).toBe(false);
  });
});
