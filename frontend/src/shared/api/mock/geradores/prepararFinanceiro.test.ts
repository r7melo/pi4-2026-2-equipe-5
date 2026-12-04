import { describe, expect, it } from "vitest";
import { prepararFinanceiro } from "./prepararFinanceiro";
import { rotuloPeriodo } from "./formatacaoFinanceira";
const obras = [
  { id: 1, clienteNome: "Novembro", status: "EmAndamento", quantidadePaineis: 9, dataInicioEstimada: "2026-11-30" },
  { id: 2, clienteNome: "Dezembro", status: "Concluido", quantidadePaineis: 9, dataInicioEstimada: "2026-12-01" },
  { id: 3, clienteNome: "Real prevalece", status: "Concluido", quantidadePaineis: 9, dataInicioEstimada: "2026-11-01", dataInicioReal: "2026-12-31" },
  { id: 4, clienteNome: "Sem início", status: "NoDeposito", quantidadePaineis: 9, dataInicioEstimada: null },
];
describe("período financeiro pelo início", () => {
  it("usa origem real/estimada, inclusive nos limites, sem depender de término", () => {
    const documento = prepararFinanceiro(obras, {}, null, { periodoInicio: "2026-12-01", periodoFim: "2026-12-31" });
    expect(documento.obras.map(o => [o.id, o.inicioObra])).toEqual([[2, "2026-12-01"], [3, "2026-12-31"]]);
  });
  it("aceita limites independentes e ausência somente sem recorte", () => {
    expect(prepararFinanceiro(obras, {}).obras.at(-1)?.inicioObra).toBeNull();
    expect(prepararFinanceiro(obras, {}, null, { periodoInicio: "2026-12-01" }).obras.map(o => o.id)).toEqual([2, 3]);
    expect(prepararFinanceiro(obras, {}, null, { periodoFim: "2026-12-01" }).obras.map(o => o.id)).toEqual([1, 2]);
  });
  it.each([{ periodoInicio: "2026-02-30" }, { periodoFim: "" }, { periodoInicio: "2026-12-31", periodoFim: "2026-12-01" }])("rejeita limite inválido %j", contexto => {
    expect(() => prepararFinanceiro(obras, {}, null, contexto)).toThrow();
  });
  it("não converte início presente impossível para ausência", () => {
    expect(() => prepararFinanceiro([{ ...obras[0], dataInicioReal: "2026-02-30" }], {})).toThrow(/início inválido/);
  });
  it("define quatro rótulos fiéis aos filtros", () => {
    expect(rotuloPeriodo("2026-12-01", "2026-12-31")).toBe("01/12/2026 a 31/12/2026");
    expect(rotuloPeriodo("2026-12-01")).toBe("A partir de 01/12/2026");
    expect(rotuloPeriodo(undefined, "2026-12-31")).toBe("Até 31/12/2026");
    expect(rotuloPeriodo()).toBe("Sem restrição de período");
  });
});
