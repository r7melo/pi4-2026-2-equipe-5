import { describe, expect, it } from "vitest";
import { compararInstantes, dataCivilDoInstante, exigirInstanteISO, instanteISOValido } from "./instantes";
import { diaUtilCivil, somarDiasCivisUTC, diferencaDiasCivis, periodoMesCivil, somarMesesCivis } from "./civil";
import { formatarDataHoraInstanteBR } from "./br";

describe("contratos temporais explícitos", () => {
  it("valida o contrato ISO atual sem completar timestamps ou perder precisão", () => {
    for (const v of ["2026-12-04T12:30:01Z", "2026-12-04T12:30:01.1234567-03:00", "0001-01-01T00:00:00Z"]) {
      expect(exigirInstanteISO(v)).toBe(v);
    }
    for (const v of ["2026-12-04", "2026-12-04T12:30:01", "2026-02-30T12:30:01Z", "2026-12-04T24:00:00Z", "2026-12-04T12:30:01+24:00", "2026-12-04T12:30:01+03:60", "2026-12-04T12:30:01.12345678Z"]) {
      expect(instanteISOValido(v)).toBe(false);
    }
  });

  it("compara instantes por UTC, incluindo frações que compartilham milissegundo", () => {
    expect(compararInstantes("2026-12-04T12:00:00-03:00", "2026-12-04T15:00:00Z")).toBe(0);
    expect(compararInstantes("2026-12-04T12:00:00.1234567-03:00", "2026-12-04T15:00:00.1234568Z")).toBeLessThan(0);
  });

  it("projeta fuso explicitamente e respeita a regra histórica da zona", () => {
    const instante = Date.parse("2018-12-01T02:30:00Z");
    expect(dataCivilDoInstante(instante)).toBe("2018-12-01");
    expect(dataCivilDoInstante(instante, { locale: "pt-BR", fusoOperacional: "America/Fortaleza" })).toBe("2018-11-30");
    expect(formatarDataHoraInstanteBR("2026-12-04T03:00:00Z")).toContain("00:00");
  });

  it("opera em calendário civil, com mês limitado e domínio do contrato", () => {
    expect(() => somarDiasCivisUTC("2026-02-30", 1)).toThrow();
    expect(() => somarDiasCivisUTC("9999-12-31", 1)).toThrow();
    expect(() => somarDiasCivisUTC("0001-01-01", -1)).toThrow();
    expect(() => somarDiasCivisUTC("2026-12-04", 0.5)).toThrow();
    expect(() => diaUtilCivil("2026-02-30")).toThrow();
    expect(somarMesesCivis("2026-03-31", -1)).toBe("2026-02-28");
    expect(somarMesesCivis("2028-03-31", -1)).toBe("2028-02-29");
    expect(somarMesesCivis("0050-01-31", 1)).toBe("0050-02-28");
    expect(() => somarMesesCivis("0001-01-01", -1)).toThrow();
    expect(() => somarMesesCivis("9999-12-31", 1)).toThrow();
    expect(periodoMesCivil("2028-02-14")).toEqual({ dataInicio: "2028-02-01", dataFim: "2028-02-29" });
    expect(diferencaDiasCivis("2026-03-07", "2026-03-09")).toBe(2);
    expect(diferencaDiasCivis("2026-03-09", "2026-03-07")).toBe(-2);
  });
});
