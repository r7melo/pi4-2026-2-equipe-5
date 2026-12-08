import { describe, expect, it } from "vitest";
import type { Programacao } from "@/shared/types/programacoes";
import { prepararRevisaoReagendamento } from "./revisaoReagendamento";

function base(): Programacao[] {
  return [1, 2].map(id => ({ id, obraId: 300 + id, prioridade: id,
    dataInicio: id === 1 ? "2026-12-01" : "2026-12-07", dataFim: id === 1 ? "2026-12-03" : "2026-12-09",
    equipe: { pessoasPrevistas: 1, pessoasAlocadas: 1, pessoasFaltantes: 0, pessoaDia: 3,
      integrantes: [{ usuarioId: 10, nome: "Ana", dataEntrada: id === 1 ? "2026-12-02" : "2026-12-07",
        dataSaida: id === 1 ? "2026-12-03" : "2026-12-09" }] } }));
}
describe("Revisão do reagendamento", () => {
  it("projeta o alvo sem cascata e exige aceite se o vínculo do alvo é parcial", () => {
    const dados = base();
    const antes = structuredClone(dados);
    const revisao = prepararRevisaoReagendamento(dados, 1, "2026-12-03");
    expect(revisao.exigeConfirmacao).toBe(true);
    expect(revisao.projecao.alteradas.map(p => p.id)).toEqual([1]);
    expect(revisao.projecao.principal.equipe.integrantes[0].dataEntrada).toBe("2026-12-04");
    expect(dados).toEqual(antes);
  });
  it("dispensa aceite para vínculos integrais", () => {
    const dados = base();
    dados[0].equipe.integrantes[0].dataEntrada = dados[0].dataInicio;
    expect(prepararRevisaoReagendamento(dados, 1, "2026-12-03").exigeConfirmacao).toBe(false);
  });
  it.each(["data", "integrante", "cadeia"])("invalida o aceite quando muda %s", mudanca => {
    const dados = base();
    const assinatura = prepararRevisaoReagendamento(dados, 1, "2026-12-03").assinatura;
    if (mudanca === "data") dados[0].equipe.integrantes[0].dataEntrada = "2026-12-01";
    if (mudanca === "integrante") dados[0].equipe.integrantes[0].nome = "Nome atualizado";
    if (mudanca === "cadeia") dados[1].equipe.integrantes[0].usuarioId = 99;
    expect(prepararRevisaoReagendamento(dados, 1, "2026-12-03").assinatura).not.toBe(assinatura);
  });
  it("mantém o aceite em refetch equivalente e alterações de obras fora da cadeia", () => {
    const dados = base();
    const assinatura = prepararRevisaoReagendamento(dados, 1, "2026-12-03").assinatura;
    const outros = structuredClone(dados);
    outros.push({ ...structuredClone(dados[1]), id: 99, equipe: { ...dados[1].equipe, integrantes: [] } });
    expect(prepararRevisaoReagendamento(outros, 1, "2026-12-03").assinatura).toBe(assinatura);
  });
});
