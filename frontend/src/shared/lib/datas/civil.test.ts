import { describe, expect, it } from "vitest";
import {
  anteriorDiaUtilCivil,
  dataCivilValida,
  dataFimDiasUteisCivil,
  dateLocalParaIso,
  deslocamentoDiasUteisCivil,
  deslocarDiasUteisCivil,
  diaUtilCivil,
  diasUteisCivis,
  hojeCivilSaoPaulo,
  instanteISOValido,
  isoParaDateLocal,
  periodoCivilValido,
  proximoDiaUtilCivil,
  somarDiasCivisUTC,
} from "@/shared/lib/datas/civil";
import { formatarMoeda } from "@/shared/lib/moeda";
import { avaliarCompletudeInstalacao, dataInstalacaoValida } from "@/shared/lib/instalacao";

describe("Datas Civis, Instalação e Formatador de Moeda", () => {
  it("CA-106-01: valida anteriorDiaUtilCivil e primitivas civis", () => {
    expect(anteriorDiaUtilCivil("2026-10-02")).toBe("2026-10-02");
    expect(anteriorDiaUtilCivil("2026-10-03")).toBe("2026-10-02");
    expect(anteriorDiaUtilCivil("2026-10-04")).toBe("2026-10-02");
    expect(anteriorDiaUtilCivil("2026-10-05")).toBe("2026-10-05");
    expect(anteriorDiaUtilCivil("0001-01-01")).toBe("0001-01-01");
    expect(anteriorDiaUtilCivil("0001-01-06")).toBe("0001-01-05");
    expect(anteriorDiaUtilCivil("0001-01-07")).toBe("0001-01-05");
    expect(anteriorDiaUtilCivil("9999-12-31")).toBe("9999-12-31");
    expect(anteriorDiaUtilCivil("2000-02-29")).toBe("2000-02-29");
    expect(anteriorDiaUtilCivil("2024-02-29")).toBe("2024-02-29");

    for (const invalida of ["1900-02-29", "2026-02-29", "0000-01-01", "2026-02-31", "2026-10-02T00:00:00Z", ""]) {
      expect(() => anteriorDiaUtilCivil(invalida)).toThrow(RangeError);
    }

    expect(dataCivilValida("2026-10-02")).toBe(true);
    expect(periodoCivilValido("2026-10-02", "2026-10-05")).toBe(true);
    expect(somarDiasCivisUTC("2026-10-02", 3)).toBe("2026-10-05");
    expect(diaUtilCivil("2026-10-03")).toBe(false);
    expect(proximoDiaUtilCivil("2026-10-03")).toBe("2026-10-05");
    expect(deslocamentoDiasUteisCivil("2026-10-02", "2026-10-05")).toBe(1);
    expect(deslocarDiasUteisCivil("2026-10-02", 1)).toBe("2026-10-05");
    expect(dataFimDiasUteisCivil("2026-10-02", 2)).toBe("2026-10-05");
    expect(diasUteisCivis("2026-10-02", "2026-10-05")).toBe(2);
    expect(instanteISOValido("2026-10-02T12:00:00Z")).toBe(true);
  });

  it("converte ida e volta entre Date local e ISO civil sem distorcer anos < 100", () => {
    const dt = isoParaDateLocal("2026-10-02");
    expect(dt).toBeInstanceOf(Date);
    expect(dateLocalParaIso(dt)).toBe("2026-10-02");

    const anoAntigo = isoParaDateLocal("0050-01-05");
    expect(anoAntigo?.getFullYear()).toBe(50);
    expect(dateLocalParaIso(anoAntigo)).toBe("0050-01-05");

    expect(isoParaDateLocal("2026-02-29")).toBeUndefined();
    expect(isoParaDateLocal("")).toBeUndefined();
    expect(isoParaDateLocal(undefined)).toBeUndefined();
    expect(dateLocalParaIso(new Date(Number.NaN))).toBe("");
    expect(dateLocalParaIso(undefined)).toBe("");
  });

  it("CA-106-05: delega validação de instalação a datas/civil.ts e rejeita ano 0000 e rollover", () => {
    expect(dataInstalacaoValida("2026-10-02")).toBe(true);
    expect(dataInstalacaoValida("0001-01-01")).toBe(true);
    expect(dataInstalacaoValida("9999-12-31")).toBe(true);
    expect(dataInstalacaoValida("0000-01-01")).toBe(false);
    expect(dataInstalacaoValida("2026-02-29")).toBe(false);
    expect(dataInstalacaoValida("2026-02-31")).toBe(false);
    expect(dataInstalacaoValida("2026-13-01")).toBe(false);
    expect(dataInstalacaoValida("2026-10-25T00:00:00Z")).toBe(false);
    expect(dataInstalacaoValida("")).toBe(false);
    expect(dataInstalacaoValida(null)).toBe(false);

    const baseDados = {
      obraId: 1,
      tituloObra: "Obra Teste",
      clienteNome: "Cliente Teste",
      endereco: "Rua Central, 100",
      observacoesTecnicas: "Telhado cerâmico",
      materiais: [{ id: 1, nome: "Módulo", quantidade: 10, unidade: "un" }],
      programacoes: [
        { id: 1, equipeId: 1, nomeEquipe: "Equipe 1", dataInicio: "2026-10-05", dataFim: "2026-10-05" },
      ],
    };
    expect(avaliarCompletudeInstalacao(baseDados)).toEqual([]);
    expect(
      avaliarCompletudeInstalacao({
        ...baseDados,
        programacoes: [
          { id: 2, equipeId: 1, nomeEquipe: "Equipe 1", dataInicio: "2026-10-06", dataFim: "2026-10-05" },
        ],
      })
    ).toEqual([{ grupo: "periodos", programacaoId: 2 }]);
    expect(
      avaliarCompletudeInstalacao({
        ...baseDados,
        programacoes: [
          { id: 3, equipeId: 1, nomeEquipe: "Equipe 1", dataInicio: "0000-01-01", dataFim: "2026-10-05" },
        ],
      })
    ).toEqual([{ grupo: "periodos", programacaoId: 3 }]);
  });

  it("calcula hojeCivilSaoPaulo no fuso America/Sao_Paulo independente do fuso UTC/local", () => {
    expect(hojeCivilSaoPaulo(new Date("2026-12-02T01:30:00Z"))).toBe("2026-12-01");
    expect(hojeCivilSaoPaulo(new Date("2026-12-02T03:00:00Z"))).toBe("2026-12-02");
  });

  it("formata moeda BRL com sanitização de inválidos", () => {
    expect(formatarMoeda(1234.5)).toContain("1.234,50");
    expect(formatarMoeda(1234.5, { semCentavos: true })).toContain("1.235");
    expect(formatarMoeda(null)).toContain("0,00");
    expect(formatarMoeda(Number.NaN)).toContain("0,00");
  });
});
