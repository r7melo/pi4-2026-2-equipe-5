import { describe, expect, it } from "vitest";
import {
  obterDestinosLivres,
  resolverColunaKanban,
  resolverTransicaoColuna,
} from "@/shared/constants/kanbanStatus";
import {
  agruparObrasPorStatus,
  filtrarOrdenarObrasKanban,
  selecionarVisaoIntegral,
} from "../components/kanbanUtils";
import type { ObraKanbanCard } from "../types/kanban";

const BASE_OBRA: ObraKanbanCard = {
  id: 1,
  status: "Concluido",
  subStatusPosObra: null,
  clienteNome: "Cliente Teste",
  categoria: "Residencial",
  quantidadePaineis: 12,
  dataFimEstimada: "2026-01-10",
};

describe("kanbanPosObra (#134 e #135)", () => {
  it("obterDestinosLivres libera todas as 6 demais colunas do quadro", () => {
    const destinos = obterDestinosLivres("MaterialComprado");
    expect(destinos).toHaveLength(6);
    expect(destinos).not.toContain("MaterialComprado");
    expect(destinos).toContain("AssistenciaConcluida");
  });

  it("resolverColunaKanban projeta corretamente funil, assistencia pre-conclusao e pos-obra", () => {
    expect(resolverColunaKanban({ status: "EmAndamento" })).toBe("EmAndamento");
    expect(resolverColunaKanban({ status: "Assistencia", subStatusPosObra: null })).toBe("Assistencia");
    expect(resolverColunaKanban({ status: "Concluido", subStatusPosObra: null })).toBe("Concluido");
    expect(resolverColunaKanban({ status: "Concluido", subStatusPosObra: "Assistencia" })).toBe("Assistencia");
    expect(resolverColunaKanban({ status: "Concluido", subStatusPosObra: "AssistenciaConcluida" })).toBe("AssistenciaConcluida");
  });

  it("resolverTransicaoColuna cobre toda a matriz #134 x #135", () => {
    // Obra concluida -> Assistencia (mantem Concluido)
    expect(resolverTransicaoColuna("Concluido", "Assistencia")).toEqual({
      statusNovo: "Concluido",
      subStatusPosObra: "Assistencia",
      exigirConfirmacaoConclusao: false,
    });
    // Obra concluida -> AssistenciaConcluida (mantem Concluido, sem modal)
    expect(resolverTransicaoColuna("Concluido", "AssistenciaConcluida")).toEqual({
      statusNovo: "Concluido",
      subStatusPosObra: "AssistenciaConcluida",
      exigirConfirmacaoConclusao: false,
    });
    // Obra concluida em pos-obra -> Concluido (limpa sub-status, sem modal)
    expect(resolverTransicaoColuna("Concluido", "Concluido")).toEqual({
      statusNovo: "Concluido",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: false,
    });
    // Obra concluida em pos-obra -> funil principal (limpa sub-status)
    expect(resolverTransicaoColuna("Concluido", "EmAndamento")).toEqual({
      statusNovo: "EmAndamento",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: false,
    });
    // Obra nao concluida -> Assistencia (pre-conclusao)
    expect(resolverTransicaoColuna("EmAndamento", "Assistencia")).toEqual({
      statusNovo: "Assistencia",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: false,
    });
    // Obra nao concluida -> Concluido (exige modal)
    expect(resolverTransicaoColuna("MaterialComprado", "Concluido")).toEqual({
      statusNovo: "Concluido",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: true,
    });
    // Obra nao concluida -> AssistenciaConcluida (exige modal)
    expect(resolverTransicaoColuna("EmAndamento", "AssistenciaConcluida")).toEqual({
      statusNovo: "Concluido",
      subStatusPosObra: "AssistenciaConcluida",
      exigirConfirmacaoConclusao: true,
    });
  });

  it("agrupa e filtra por coluna projetada, preservando pos-obra fora do arquivamento 30d e de apenasAtrasadas", () => {
    const concluidaAntiga: ObraKanbanCard = { ...BASE_OBRA, id: 1, status: "Concluido", subStatusPosObra: null };
    const posObraAtiva: ObraKanbanCard = { ...BASE_OBRA, id: 2, status: "Concluido", subStatusPosObra: "Assistencia" };
    const posObraConcluida: ObraKanbanCard = { ...BASE_OBRA, id: 3, status: "Concluido", subStatusPosObra: "AssistenciaConcluida" };
    const atrasada: ObraKanbanCard = { ...BASE_OBRA, id: 4, status: "EmAndamento", subStatusPosObra: null, dataFimEstimada: "2026-01-05" };

    const obras = [concluidaAntiga, posObraAtiva, posObraConcluida, atrasada];
    const agrupadas = agruparObrasPorStatus(obras);
    expect(agrupadas.Concluido.map((o) => o.id)).toEqual([1]);
    expect(agrupadas.Assistencia.map((o) => o.id)).toEqual([2]);
    expect(agrupadas.AssistenciaConcluida.map((o) => o.id)).toEqual([3]);

    const conclusoes = new Map<number, string>([
      [1, "2026-01-01"],
      [2, "2026-01-01"],
      [3, "2026-01-01"],
    ]);
    const hoje = "2026-03-10"; // > 30 dias apos 2026-01-01

    // Visao integral (ModoDisplay / Financeiro): oculta apenas id 1 (Concluido sem subStatus)
    expect(selecionarVisaoIntegral(obras, hoje, conclusoes).map((o) => o.id)).toEqual([4, 2, 3]);

    // Filtro por coluna AssistenciaConcluida encontra id 3
    const filtradasPosConcluida = filtrarOrdenarObrasKanban(
      obras,
      {
        busca: "",
        categoriaFiltro: "",
        statusFiltro: "AssistenciaConcluida",
        materialFiltro: "",
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      },
      hoje,
      conclusoes
    );
    expect(filtradasPosConcluida.map((o) => o.id)).toEqual([3]);

    // Filtro apenasAtrasadas ignora obras Concluido (inclusive em pos-obra)
    const filtradasAtrasadas = filtrarOrdenarObrasKanban(
      obras,
      {
        busca: "",
        categoriaFiltro: "",
        materialFiltro: "",
        apenasAtrasadas: true,
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      },
      hoje,
      conclusoes
    );
    expect(filtradasAtrasadas.map((o) => o.id)).toEqual([4]);
  });
});
