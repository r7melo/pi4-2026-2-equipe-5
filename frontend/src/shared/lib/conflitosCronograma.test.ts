import { describe, expect, it } from "vitest";
import type { Programacao } from "@/shared/types/programacoes";
import {
  chaveIntegranteProgramacao,
  detectarConflitosProgramacoes,
  formatarAvisosConflitoApi,
  formatarConflitoIntegrante,
  formatarOcupacoesInstalador,
  formatarResumoConflito,
} from "./conflitosCronograma";

function criarProgramacao(
  id: number,
  obraId: number,
  dataInicio: string,
  dataFim: string,
  integrantes: Array<{ usuarioId: number; nome: string; dataEntrada?: string; dataSaida?: string }>,
): Programacao {
  return {
    id,
    obraId,
    dataInicio,
    dataFim,
    prioridade: 1,
    equipe: {
      pessoasPrevistas: Math.max(1, integrantes.length),
      pessoasAlocadas: integrantes.length,
      pessoasFaltantes: 0,
      pessoaDia: integrantes.length,
      integrantes: integrantes.map((i) => ({
        usuarioId: i.usuarioId,
        nome: i.nome,
        dataEntrada: i.dataEntrada ?? dataInicio,
        dataSaida: i.dataSaida ?? dataFim,
      })),
    },
  };
}

describe("detectarConflitosProgramacoes", () => {
  it("detecta sobreposição inclusiva no mesmo dia de fronteira", () => {
    const progs = [
      criarProgramacao(1, 301, "2026-12-07", "2026-12-09", [{ usuarioId: 10, nome: "Carlos Silva" }]),
      criarProgramacao(2, 302, "2026-12-09", "2026-12-11", [{ usuarioId: 10, nome: "Carlos Silva" }]),
    ];
    const obras = new Map([
      [301, { nome: "Residencial Ipês", status: "EmAndamento" }],
      [302, { nome: "Centro Aurora", status: "EmAndamento" }],
    ]);

    const mapa = detectarConflitosProgramacoes(progs, obras);
    expect(mapa.obrasComConflito).toHaveLength(2);
    expect(mapa.porProgramacao.get(1)?.[0]).toMatchObject({
      outraObraId: 302,
      outraObraNome: "Centro Aurora",
      dataInicio: "2026-12-09",
      dataFim: "2026-12-09",
    });
    expect(mapa.porIntegranteNaProgramacao.get(chaveIntegranteProgramacao(1, 10))).toHaveLength(1);
    expect(formatarResumoConflito(mapa.porProgramacao.get(1)!)).toBe(
      "Sobreposição com Centro Aurora (09/12 · Carlos Silva)",
    );
    expect(formatarConflitoIntegrante(mapa.porProgramacao.get(1)!)).toBe("Centro Aurora (09/12)");
  });

  it("não sinaliza conflito quando não há interseção de datas ou instaladores", () => {
    const progs = [
      criarProgramacao(1, 301, "2026-12-07", "2026-12-08", [{ usuarioId: 10, nome: "Carlos" }]),
      criarProgramacao(2, 302, "2026-12-09", "2026-12-10", [{ usuarioId: 10, nome: "Carlos" }]),
      criarProgramacao(3, 303, "2026-12-07", "2026-12-08", [{ usuarioId: 20, nome: "Rafael" }]),
    ];
    const mapa = detectarConflitosProgramacoes(progs);
    expect(mapa.todos).toHaveLength(0);
    expect(mapa.obrasComConflito).toHaveLength(0);
  });

  it("ignora obras com status Concluido (D2)", () => {
    const progs = [
      criarProgramacao(1, 301, "2026-12-07", "2026-12-11", [{ usuarioId: 10, nome: "Carlos" }]),
      criarProgramacao(2, 302, "2026-12-08", "2026-12-10", [{ usuarioId: 10, nome: "Carlos" }]),
    ];
    const obras = new Map([
      [301, { nome: "Obra Concluída", status: "Concluido" }],
      [302, { nome: "Obra Ativa", status: "EmAndamento" }],
    ]);
    const mapa = detectarConflitosProgramacoes(progs, obras);
    expect(mapa.todos).toHaveLength(0);
    expect(mapa.obrasComConflito).toHaveLength(0);
  });

  it("ignora programações sem integrantes", () => {
    const progs = [
      criarProgramacao(1, 301, "2026-12-07", "2026-12-11", []),
      criarProgramacao(2, 302, "2026-12-07", "2026-12-11", [{ usuarioId: 10, nome: "Carlos" }]),
    ];
    expect(detectarConflitosProgramacoes(progs).todos).toHaveLength(0);
  });

  it("formata ocupações e avisos da API com nome da obra e intervalo curto BR", () => {
    const obras = new Map([[301, { nome: "Residencial Ipês", status: "EmAndamento" }]]);
    expect(
      formatarOcupacoesInstalador(
        [{ obraId: 301, dataInicio: "2026-12-08", dataFim: "2026-12-11" }],
        obras,
      ),
    ).toBe("Residencial Ipês (08/12–11/12)");
    expect(
      formatarOcupacoesInstalador(
        [{ obraId: 999, dataInicio: "2026-12-08", dataFim: "2026-12-08" }],
        obras,
      ),
    ).toBe("08/12");
    expect(
      formatarAvisosConflitoApi(
        [{ usuarioId: 10, nome: "Carlos", obraConflitanteId: 301, dataInicio: "2026-12-09", dataFim: "2026-12-11" }],
        obras,
      ),
    ).toBe("Carlos — Residencial Ipês (09/12–11/12)");
  });

  it("exibe ano completo na virada de ano e detecta conflitos fora de ordem via sweep-line", () => {
    const progs = [
      criarProgramacao(3, 303, "2027-01-11", "2027-01-13", [{ usuarioId: 10, nome: "Carlos" }]),
      criarProgramacao(2, 302, "2026-12-29", "2027-01-04", [{ usuarioId: 10, nome: "Carlos" }]),
      criarProgramacao(1, 301, "2026-12-28", "2027-01-05", [{ usuarioId: 10, nome: "Carlos" }]),
    ];
    const obras = new Map([
      [301, { nome: "Obra A", status: "EmAndamento" }],
      [302, { nome: "Obra B", status: "EmAndamento" }],
      [303, { nome: "Obra C", status: "EmAndamento" }],
    ]);
    const mapa = detectarConflitosProgramacoes(progs, obras);
    expect(mapa.obrasComConflito.map((o) => o.programacaoId).sort()).toEqual([1, 2]);
    expect(formatarResumoConflito(mapa.porProgramacao.get(1)!)).toBe(
      "Sobreposição com Obra B (29/12/2026–04/01/2027 · Carlos)",
    );
  });
});
