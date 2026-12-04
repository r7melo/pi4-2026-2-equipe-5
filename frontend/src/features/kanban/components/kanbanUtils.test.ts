import { describe, expect, it } from "vitest";
import {
  calcularDiasRestantes,
  isObraConcluidaArquivada,
  agruparObrasPorStatus,
  calcularStatusGargalo,
  filtrarOrdenarObrasKanban,
  selecionarVisaoIntegral,
} from "@/features/kanban/components/kanbanUtils";
import type { ObraKanbanCard } from "@/features/kanban/types/kanban";
import type { Material } from "@/shared/types/materiais";

const baseObras: ObraKanbanCard[] = [
  {
    id: 10,
    status: "MaterialComprado",
    clienteNome: "Alpha Solar",
    categoria: "Comercial",
    quantidadePaineis: 20,
    dataFimEstimada: "2026-12-10",
  },
  {
    id: 11,
    status: "EmAndamento",
    clienteNome: "Beta Rural",
    categoria: "Residencial",
    quantidadePaineis: 12,
    dataFimEstimada: "2026-11-20",
  },
  {
    id: 12,
    status: "Concluido",
    clienteNome: "Gamma Antiga",
    categoria: "Residencial",
    quantidadePaineis: 8,
    dataFimEstimada: "2025-01-01",
    dataFimReal: "2025-01-01",
  },
];

describe("kanbanUtils", () => {
  it("trata hoje, atraso e fronteira de arquivamento como calendário civil", () => {
    expect(calcularDiasRestantes("2026-12-04", "EmAndamento", "2026-12-04")).toEqual({ texto: "Hoje", urgente: true });
    expect(calcularDiasRestantes("2026-12-03", "EmAndamento", "2026-12-04").texto).toBe("1d atraso");
    expect(isObraConcluidaArquivada("2026-11-04", "2026-12-04")).toBe(false);
    expect(isObraConcluidaArquivada("2026-11-03", "2026-12-04")).toBe(true);
    expect(() => calcularDiasRestantes("2026-02-30", "EmAndamento", "2026-12-04")).toThrow();
  });
  it("não atribui status logístico nem corresponde ao filtro Comprado quando não há materiais", () => {
    expect(calcularStatusGargalo([])).toBeUndefined();
    expect(calcularStatusGargalo()).toBeUndefined();
    expect(filtrarOrdenarObrasKanban(baseObras, {
      busca: "", categoriaFiltro: "", materialFiltro: "Comprado",
      mapaMateriais: new Map([[10, []]]), exibirArquivadas: false, somenteLeitura: false,
    }, "2026-12-04")).toEqual([]);
  });
  it("agrupa obras por status respeitando todas as colunas", () => {
    const mapa = agruparObrasPorStatus(baseObras);
    expect(mapa.MaterialComprado.map((o) => o.id)).toEqual([10]);
    expect(mapa.EmAndamento.map((o) => o.id)).toEqual([11]);
    expect(mapa.Concluido.map((o) => o.id)).toEqual([12]);
    expect(mapa.Assistencia).toEqual([]);
  });

  it("filtra e ordena obras por busca, categoria, material e oculta concluídas >30d quando não buscadas", () => {
    const mats = new Map<number, Material[]>([
      [10, [{ id: 1, obraId: 10, produtoId: 1, produtoNome: "Inversor", tipo: "Inversor", quantidade: 1, statusLogistico: "EmTransito" }]],
      [11, [{ id: 2, obraId: 11, produtoId: 1, produtoNome: "Painel", tipo: "Painel", quantidade: 12, statusLogistico: "Disponivel" }]],
    ]);

    const visiveisPadrao = filtrarOrdenarObrasKanban(baseObras, {
      busca: "",
      categoriaFiltro: "",
      materialFiltro: "Todos",
      mapaMateriais: mats,
      exibirArquivadas: false,
      somenteLeitura: false,
    }, "2026-12-04", new Map([[12, "2025-01-01"]]));
    expect(visiveisPadrao.map((o) => o.id)).toEqual([11, 10]);

    const apenasTransito = filtrarOrdenarObrasKanban(baseObras, {
      busca: "alpha",
      categoriaFiltro: "Comercial",
      materialFiltro: "Em Trânsito",
      mapaMateriais: mats,
      exibirArquivadas: false,
      somenteLeitura: false,
    }, "2026-12-04", new Map([[12, "2025-01-01"]]));
    expect(apenasTransito.map((o) => o.id)).toEqual([10]);
  });

  it("não presume gargalo quando algum material tem status inválido", () => {
    for (const status of [undefined, null, "", "EtapaAntiga"]) {
      const material: Material = { id: 1, produtoId: 1, produtoNome: "Painel", quantidade: 1, statusLogistico: "Comprado" };
      Reflect.set(material, "statusLogistico", status);
      expect(calcularStatusGargalo([material])).toBeUndefined();
    }
  });

  it("aplica visão integral ordenada em modo somente leitura e calcula gargalo corretamente", () => {
    expect(selecionarVisaoIntegral(baseObras, "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)).toEqual([11, 10]);
    expect(
      calcularStatusGargalo([
        { id: 1, obraId: 1, produtoId: 1, produtoNome: "A", tipo: "A", quantidade: 1, statusLogistico: "Disponivel" },
        { id: 2, obraId: 1, produtoId: 1, produtoNome: "B", tipo: "B", quantidade: 1, statusLogistico: "EmTransito" },
      ])
    ).toBe("EmTransito");
    expect(
      calcularStatusGargalo([
        { id: 3, obraId: 1, produtoId: 1, produtoNome: "C", tipo: "C", quantidade: 1, statusLogistico: "EmSolicitacao" },
      ])
    ).toBe("EmSolicitacao");
    expect(
      calcularStatusGargalo([
        { id: 4, obraId: 1, produtoId: 1, produtoNome: "D", tipo: "D", quantidade: 1, statusLogistico: "Comprado" },
        { id: 5, obraId: 1, produtoId: 1, produtoNome: "E", tipo: "E", quantidade: 1, statusLogistico: "EmSolicitacao" },
      ])
    ).toBe("EmSolicitacao");
    expect(
      calcularStatusGargalo([
        { id: 6, obraId: 1, produtoId: 1, produtoNome: "F", tipo: "F", quantidade: 1, statusLogistico: "Comprado" },
      ])
    ).toBe("Comprado");
  });

  it("filtra por etapa da obra, alocação de equipe, atraso e período de término", () => {
    const obrasComAtraso: ObraKanbanCard[] = [
      ...baseObras,
      {
        id: 13,
        status: "EmAndamento",
        clienteNome: "Delta Atrasada",
        categoria: "Comercial",
        quantidadePaineis: 15,
        dataFimEstimada: "2020-05-01",
      },
    ];
    const alocacoes = new Set<number>([10, 13]);

    expect(
      filtrarOrdenarObrasKanban(obrasComAtraso, {
        busca: "",
        categoriaFiltro: "",
        statusFiltro: "EmAndamento",
        materialFiltro: "",
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      }, "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)
    ).toEqual([13, 11]);

    expect(
      filtrarOrdenarObrasKanban(obrasComAtraso, {
        busca: "",
        categoriaFiltro: "",
        materialFiltro: "",
        alocacaoFiltro: "alocada",
        alocacoesAtivasSet: alocacoes,
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      }, "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)
    ).toEqual([13, 10]);

    expect(
      filtrarOrdenarObrasKanban(obrasComAtraso, {
        busca: "",
        categoriaFiltro: "",
        materialFiltro: "",
        alocacaoFiltro: "sem_equipe",
        alocacoesAtivasSet: alocacoes,
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      }, "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)
    ).toEqual([11]);

    expect(
      filtrarOrdenarObrasKanban(
        [
          { ...baseObras[0], id: 20, dataFimEstimada: "2099-12-10" },
          { ...baseObras[1], id: 21, dataFimEstimada: "2020-05-01" },
          baseObras[2],
        ],
        {
          busca: "",
          categoriaFiltro: "",
          materialFiltro: "",
          apenasAtrasadas: true,
          mapaMateriais: new Map(),
          exibirArquivadas: false,
          somenteLeitura: false,
        }
      , "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)
    ).toEqual([21]);

    expect(
      filtrarOrdenarObrasKanban(obrasComAtraso, {
        busca: "",
        categoriaFiltro: "",
        materialFiltro: "",
        dataFimDe: "2026-11-01",
        dataFimAte: "2026-11-30",
        mapaMateriais: new Map(),
        exibirArquivadas: false,
        somenteLeitura: false,
      }, "2026-12-04", new Map([[12, "2025-01-01"]])).map((o) => o.id)
    ).toEqual([11]);
  });
});
