import { describe, expect, it } from "vitest";
import { ArmazenadorEstadoVisualGantt, criarEstadoVisualInicial } from "./estadoVisualGantt";

describe("Estado visual do Gantt", () => {
  it("ArmazenadorEstadoVisualGantt aplica clone simétrico ao salvar e ler", () => {
    const armazenador = new ArmazenadorEstadoVisualGantt(7);
    const entrada = {
      ...criarEstadoVisualInicial(),
      arvore: { "equipe-1": true },
      scrollOperacao: { x: 120, y: 40 },
      scrollDisplay: { x: 12, y: 8 },
    };

    armazenador.salvarEstadoVisual(entrada);
    entrada.arvore["equipe-1"] = false;
    entrada.scrollOperacao.x = 999;

    const lido = armazenador.obterEstadoVisual();
    expect(lido.arvore["equipe-1"]).toBe(true);
    expect(lido.scrollOperacao.x).toBe(120);

    lido.arvore["equipe-2"] = true;
    lido.scrollDisplay.y = 777;

    const relido = armazenador.obterEstadoVisual();
    expect(relido.arvore["equipe-2"]).toBeUndefined();
    expect(relido.scrollDisplay.y).toBe(8);
    expect(armazenador.sessao).toBe(7);
  });
});
