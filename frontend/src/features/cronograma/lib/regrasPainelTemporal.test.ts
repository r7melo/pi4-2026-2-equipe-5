import { describe, expect, it } from "vitest";
import type { Programacao } from "@/shared/types/programacoes";
import type { DisponibilidadeInstalador } from "@/shared/types/equipeTemporal";
import { prepararParticipacao, prepararPessoasPrevistas, prepararRemocao, resumirPainelTemporal, situacaoParticipacao } from "./regrasPainelTemporal";

function programacao(): Programacao {
  return { id: 1, obraId: 301, prioridade: 1, dataInicio: "2026-12-01", dataFim: "2026-12-11",
    equipe: { pessoasPrevistas: 2, pessoasAlocadas: 1, pessoasFaltantes: 1, pessoaDia: 9,
      integrantes: [{ usuarioId: 10, nome: "Ana", dataEntrada: "2026-12-01", dataSaida: "2026-12-11" }] } };
}
const disponibilidade: DisponibilidadeInstalador[] = [
  { usuarioId: 20, nome: "Beto", ocupado: false, ocupacoes: [] },
  { usuarioId: 30, nome: "Cris", ocupado: true, ocupacoes: [] },
  { usuarioId: 10, nome: "Ana", ocupado: false, ocupacoes: [] },
];
const entrada = () => ({ programacao: programacao(), entrada: "2026-12-02", saida: "2026-12-10",
  usuarioId: "20", edicao: null, disponibilidade, consultaConfirmada: true });

describe("Regras do painel temporal", () => {
  it.each(["", "0", "-1", "1.5", "abc", "9007199254740992"])("recusa quantidade inválida %s", valor => {
    expect(prepararPessoasPrevistas(valor).ok).toBe(false);
  });
  it("produz a alteração de previstas com inteiro positivo", () => {
    expect(prepararPessoasPrevistas("3")).toEqual({ ok: true, alteracao: { tipo: "previstas", pessoasPrevistas: 3 } });
  });
  it.each([
    ["", "2026-12-10"], ["2026-12-02", ""], ["2026-02-30", "2026-12-10"],
    ["2026-11-30", "2026-12-10"], ["2026-12-02", "2026-12-12"],
    ["2026-12-10", "2026-12-02"], ["2026-12-05", "2026-12-06"],
  ])("recusa intervalo inválido %s–%s", (inicio, fim) => {
    const resultado = prepararParticipacao({ ...entrada(), entrada: inicio, saida: fim });
    expect(resultado).toMatchObject({ ok: false, mensagem: expect.stringContaining("ao menos um dia útil") });
  });
  it("inclui um instalador livre apenas com disponibilidade confirmada", () => {
    expect(prepararParticipacao(entrada())).toEqual({ ok: true, alteracao: {
      tipo: "incluir", usuarioId: 20, dataEntrada: "2026-12-02", dataSaida: "2026-12-10",
    } });
    expect(prepararParticipacao({ ...entrada(), consultaConfirmada: false }).ok).toBe(false);
  });
  it("permite incluir instalador ocupado (aviso não bloqueante)", () => {
    expect(prepararParticipacao({ ...entrada(), usuarioId: "30" })).toEqual({
      ok: true,
      alteracao: { tipo: "incluir", usuarioId: 30, dataEntrada: "2026-12-02", dataSaida: "2026-12-10" },
    });
  });
  it.each(["", "999", "10", "1.5"])("recusa seleção ausente, já vinculada ou inválida: %s", usuarioId => {
    expect(prepararParticipacao({ ...entrada(), usuarioId })).toEqual({ ok: false,
      mensagem: "Consulte a disponibilidade e escolha um instalador válido." });
  });
  it("permite editar vínculo existente sem depender da disponibilidade para inclusão", () => {
    const p = programacao();
    expect(prepararParticipacao({ ...entrada(), programacao: p, edicao: p.equipe.integrantes[0],
      consultaConfirmada: false, disponibilidade: undefined })).toEqual({ ok: true, alteracao: {
      tipo: "datas", usuarioId: 10, dataEntrada: "2026-12-02", dataSaida: "2026-12-10",
    } });
    expect(prepararParticipacao({ ...entrada(), edicao: { ...p.equipe.integrantes[0], usuarioId: 99 } }).ok).toBe(false);
  });
  it("antes da entrada permite remover sem saída, a partir da entrada exige encerramento", () => {
    const i = programacao().equipe.integrantes[0];
    expect(prepararRemocao(i, "", "2026-11-30")).toEqual({ ok: true,
      alteracao: { tipo: "remover", usuarioId: 10, dataSaida: undefined } });
    expect(prepararRemocao(i, "", "2026-12-01").ok).toBe(false);
    expect(prepararRemocao(i, "2026-12-01", "2026-12-01")).toEqual({ ok: true,
      alteracao: { tipo: "remover", usuarioId: 10, dataSaida: "2026-12-01" } });
    expect(prepararRemocao(i, "2026-12-11", "2026-12-11").ok).toBe(true);
  });
  it.each(["2026-11-30", "2026-12-12", "2026-02-30"])("recusa saída fora do vínculo ou impossível %s", saida => {
    expect(prepararRemocao(programacao().equipe.integrantes[0], saida, "2026-12-05").ok).toBe(false);
  });
  it("saída é inclusiva: participação só fica encerrada no dia seguinte", () => {
    const i = programacao().equipe.integrantes[0];
    expect(situacaoParticipacao(i, "2026-12-11")).toEqual({ iniciada: true, encerrada: false });
    expect(situacaoParticipacao(i, "2026-12-12")).toEqual({ iniciada: true, encerrada: true });
  });
  it("cobertura usa datas dos vínculos e preserva a base", () => {
    const p = programacao();
    p.equipe.integrantes.push({ usuarioId: 20, nome: "Beto", dataEntrada: "2026-12-02", dataSaida: p.dataFim });
    const antes = structuredClone(p);
    expect(resumirPainelTemporal(p)).toEqual({
      resumo: { vinculadas: 2, minima: 1, faltantes: 1, esforcoUtil: 17 },
      diasFaltantes: [{ data: "2026-12-01", faltantes: 1 }], equipeCompleta: false,
    });
    expect(p).toEqual(antes);
  });
});
