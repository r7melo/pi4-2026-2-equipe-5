import { describe, expect, it } from "vitest";
import { extrairConclusao } from "./conclusaoObra";
import { calcularDiasRestantes, selecionarVisaoIntegral } from "../components/kanbanUtils";
import type { ObraKanbanCard } from "../types/kanban";

const detalhe = { id: 1, status: "Concluido" };
const evento = { id: 1, obraId: 1, tipoAcao: "MudancaStatus", statusAnterior: "EmAndamento", statusNovo: "Concluido", dataAlteracao: "2026-12-04T01:00:00Z" };
const obra: ObraKanbanCard = { id: 1, status: "Concluido", clienteNome: "Teste", categoria: "Residencial", quantidadePaineis: 9, dataFimEstimada: "2000-01-01" };
describe("evidência de conclusão", () => {
  it("projeta o instante em São Paulo e ignora previsão/real sem evidência", () => {
    expect(extrairConclusao(1, detalhe, [evento])).toEqual({ estado: "confirmada", instante: evento.dataAlteracao, dataCivil: "2026-12-03" });
    expect(selecionarVisaoIntegral([{ ...obra, dataFimReal: "2000-01-01" }], "2026-12-04")).toHaveLength(1);
    expect(selecionarVisaoIntegral([obra], "2026-12-04", new Map([[1, "2026-11-04"]]))).toHaveLength(1);
    expect(selecionarVisaoIntegral([obra], "2026-12-04", new Map([[1, "2026-11-03"]]))).toHaveLength(0);
    expect(selecionarVisaoIntegral([obra], "2026-12-04", new Map([[1, "2027-01-01"]]))).toHaveLength(1);
  });
  it("ordena frações precisas antes do ID e usa a conclusão do ciclo novo", () => {
    const instante = "2026-12-04T10:00:00.000";
    const ciclo = [
      { ...evento, id: 90, dataAlteracao: `${instante}0001Z` },
      { ...evento, id: 1, statusAnterior: "Concluido", statusNovo: "Assistencia", dataAlteracao: `${instante}0002Z` },
      { ...evento, id: 2, statusAnterior: "Assistencia", statusNovo: "EmAndamento", dataAlteracao: `${instante}0003Z` },
      { ...evento, id: 3, dataAlteracao: `${instante}0004Z` },
    ];
    expect(extrairConclusao(1, detalhe, ciclo.toReversed())).toMatchObject({ estado: "confirmada", instante: `${instante}0004Z` });
  });
  it("desempata mesmo instante por ID sem usar comentário como conclusão", () => {
    expect(extrairConclusao(1, detalhe, [
      { ...evento, id: 3 },
      { ...evento, id: 2, statusAnterior: "Assistencia", statusNovo: "EmAndamento" },
      { ...evento, id: 1, statusAnterior: "Concluido", statusNovo: "Assistencia" },
      { ...evento, id: 4, tipoAcao: "Comentario", statusAnterior: null, statusNovo: null, dataAlteracao: "2026-12-05T10:00:00Z" },
    ])).toMatchObject({ estado: "confirmada", instante: evento.dataAlteracao });
  });
  it.each([
    [], [{ ...evento, tipoAcao: undefined }], [{ ...evento, tipoAcao: "TipoDesconhecido" }], [{ ...evento, tipoAcao: "Comentario" }], [{ ...evento, obraId: 2 }],
    [{ ...evento, dataAlteracao: "2026-02-30T00:00:00Z" }],
    [evento, evento], [{ ...evento, id: Number.MAX_SAFE_INTEGER + 1 }],
    [{ ...evento, statusNovo: "Assistencia" }],
    [{ ...evento, statusAnterior: "Concluido", statusNovo: "Concluido" }],
  ])("não inventa prova para histórico inválido/incompleto: %j", (...itens) => {
    expect(extrairConclusao(1, detalhe, itens)).toEqual({ estado: "inconsistente" });
  });
  it("exige concordância com detalhe e trata ausência sem fabricar atraso", () => {
    expect(extrairConclusao(1, { ...detalhe, status: "Assistencia" }, [evento])).toEqual({ estado: "inconsistente" });
    expect(calcularDiasRestantes(null, "EmAndamento", "2026-12-04")).toEqual({ texto: "Sem previsão", urgente: false });
    expect(() => calcularDiasRestantes("2026-02-30", "EmAndamento", "2026-12-04")).toThrow();
  });
  it("aceita salto livre até Concluido e ignora MudancaSubStatus pós-obra (#134/#135)", () => {
    const salto = { ...evento, statusAnterior: "MaterialComprado", statusNovo: "Concluido" };
    const posObra = { id: 2, obraId: 1, tipoAcao: "MudancaSubStatus", statusAnterior: null, statusNovo: null, dataAlteracao: "2026-12-05T10:00:00Z" };
    expect(extrairConclusao(1, detalhe, [salto, posObra])).toEqual({ estado: "confirmada", instante: salto.dataAlteracao, dataCivil: "2026-12-03" });
  });
});
