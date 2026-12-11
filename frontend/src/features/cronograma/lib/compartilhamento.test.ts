import { afterEach, describe, expect, it, vi } from "vitest";
import { programacoesPublicasValidas } from "./compartilhamento";
import { gerarDadosCenario } from "@/shared/api/mock/dados/gerarCenario";
import { consultarLinkCronograma } from "@/shared/api/mock/dados/linksCronograma";
import { CHAVE_CENARIO } from "@/shared/api/mock/core/estadoCenario";
import { compactarCenario } from "@/shared/api/mock/core/persistenciaCenario";

afterEach(() => vi.unstubAllGlobals());

describe("contrato público consumido pelo cronograma", () => {
  it("aceita apenas contagens temporais no contrato público, sem integrantes ou equipe fixa", () => {
    const p = { id: 1, obraId: 301, dataInicio: "2026-12-01", dataFim: "2026-12-04", prioridade: 1 };
    const equipe = { pessoasPrevistas: 2, pessoasAlocadas: 1, pessoasFaltantes: 1, pessoaDia: 4 };
    expect(programacoesPublicasValidas([{ ...p, equipe }])).toBe(true);
    expect(programacoesPublicasValidas([{ ...p, equipeId: 1 }])).toBe(false);
    expect(programacoesPublicasValidas([{ ...p, equipe, equipeId: 1 }])).toBe(false);
    expect(programacoesPublicasValidas([{ ...p, equipe: { ...equipe, integrantes: [] } }])).toBe(false);
  });

  it("aceita a projeção pública produzida pelo transporte mock", () => {
    const cenario = JSON.stringify({
      versao: 1, massa: 3, geracao: crypto.randomUUID(),
      dataBase: "2026-12-01", revisao: 0,
      dados: gerarDadosCenario("2026-12-01"),
    });
    vi.stubGlobal("localStorage", {
      getItem: (chave: string) => chave === CHAVE_CENARIO ? compactarCenario(cenario) : null,
    });
    const publicas = consultarLinkCronograma({ dataInicio: "2000-01-01", dataFim: "2099-12-31" }, {});
    expect(publicas.length).toBeGreaterThan(0);
    expect(programacoesPublicasValidas(publicas)).toBe(true);
  });
});
