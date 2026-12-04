import { describe, expect, it } from "vitest";
import {
  calcularNovaDataPorPosicaoVertical,
  calcularPercentualDecorridoCivil,
} from "./reordenacaoVerticalGantt";

describe("calcularPercentualDecorridoCivil", () => {
  it("retorna 0 antes do início, 100 no fim/após e proporcional no meio", () => {
    expect(calcularPercentualDecorridoCivil("2026-12-01", "2026-12-04", "2026-11-30")).toBe(0);
    expect(calcularPercentualDecorridoCivil("2026-12-01", "2026-12-04", "2026-12-01")).toBe(25);
    expect(calcularPercentualDecorridoCivil("2026-12-01", "2026-12-04", "2026-12-02")).toBe(50);
    expect(calcularPercentualDecorridoCivil("2026-12-01", "2026-12-04", "2026-12-04")).toBe(100);
    expect(calcularPercentualDecorridoCivil("2026-12-01", "2026-12-04", "2026-12-10")).toBe(100);
  });

  it("retorna 0 para datas inválidas", () => {
    expect(calcularPercentualDecorridoCivil("", "2026-12-04", "2026-12-02")).toBe(0);
    expect(calcularPercentualDecorridoCivil("2026-12-05", "2026-12-04", "2026-12-04")).toBe(0);
  });
});

describe("calcularNovaDataPorPosicaoVertical", () => {
  it("ao mover para o topo, assume a dataInicio da vizinha seguinte", () => {
    const ordem = [
      { id: 2, dataInicio: "2026-12-08", dataFim: "2026-12-10", integrantesIds: [10] },
      { id: 1, dataInicio: "2026-12-01", dataFim: "2026-12-03", integrantesIds: [10] },
    ];
    expect(calcularNovaDataPorPosicaoVertical(ordem, 2)).toBe("2026-12-01");
  });

  it("ao soltar após obra da mesma equipe, começa no próximo dia útil após o fim dela", () => {
    const ordem = [
      { id: 1, dataInicio: "2026-12-01", dataFim: "2026-12-04", integrantesIds: [10] }, // sexta 04/12
      { id: 2, dataInicio: "2026-12-01", dataFim: "2026-12-02", integrantesIds: [10] },
    ];
    expect(calcularNovaDataPorPosicaoVertical(ordem, 2)).toBe("2026-12-07"); // segunda 07/12
  });

  it("ao soltar após obra de outra equipe, alinha a partir da dataInicio da vizinha anterior", () => {
    const ordem = [
      { id: 1, dataInicio: "2026-12-01", dataFim: "2026-12-04", integrantesIds: [10] },
      { id: 3, dataInicio: "2026-12-10", dataFim: "2026-12-11", integrantesIds: [20] },
      { id: 2, dataInicio: "2026-12-08", dataFim: "2026-12-09", integrantesIds: [30] },
    ];
    expect(calcularNovaDataPorPosicaoVertical(ordem, 3)).toBe("2026-12-02");
  });
});
