import { TempoContext } from "@/shared/contexts/TempoContext";
import { criarRelogioTemporal } from "@/shared/lib/relogio";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  GanttFiltroPeriodo,
  type GanttFiltroPeriodoProps,
} from "../components/GanttFiltroPeriodo";

function renderizar(props: Partial<GanttFiltroPeriodoProps> = {}) {
  return renderToStaticMarkup(
    createElement(TempoContext, { value: criarRelogioTemporal() }, createElement(GanttFiltroPeriodo, {
      onDataInicialChange: () => {},
      onDataFinalChange: () => {},
      ...props,
    })),
  );
}

describe("GanttFiltroPeriodo (DateRangePickerBR)", () => {
  it.each(["toolbar", "kpi"] as const)("identifica semanticamente o grupo na variante %s", (variante) => {
    expect(renderizar({ variante })).toMatch(/role="group"[^>]*aria-label="Filtro de período"/);
  });

  it("renderiza o acionador com placeholder quando vazio e intervalo dd/mm/aaaa quando preenchido", () => {
    const vazio = renderizar();
    expect(vazio).toContain('type="button"');
    expect(vazio).toContain("Selecionar período");
    expect(vazio).toMatch(/<svg[^>]*aria-hidden="true"/);

    const completo = renderizar({
      dataInicial: "2026-10-01",
      dataFinal: "2026-10-31",
    });
    expect(completo).toContain("01/10/2026 – 31/10/2026");

    const somenteInicio = renderizar({ dataInicial: "2026-10-01" });
    expect(somenteInicio).toContain("A partir de 01/10/2026");

    const somenteFim = renderizar({ dataFinal: "2026-10-31" });
    expect(somenteFim).toContain("Até 31/10/2026");
  });

  it("exibe o botão limpar somente quando há data e callback onLimpar", () => {
    const semDatas = renderizar({ onLimpar: () => {} });
    expect(semDatas).not.toContain("Limpar filtro de período");

    const semCallback = renderizar({
      dataInicial: "2026-10-01",
      dataFinal: "2026-10-31",
    });
    expect(semCallback).not.toContain("Limpar filtro de período");

    for (const props of [
      { dataInicial: "2026-10-01", onLimpar: () => {} },
      { dataFinal: "2026-10-31", onLimpar: () => {} },
      { dataInicial: "2026-10-01", dataFinal: "2026-10-31", onLimpar: () => {} },
    ]) {
      const html = renderizar(props);
      expect(html).toContain('aria-label="Limpar filtro de período"');
      expect(html).toContain('data-slot="tooltip-trigger"');
    }
  });
});
