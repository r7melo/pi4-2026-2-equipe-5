import { describe, expect, it } from "vitest";
import {
  arredondarDataGanttCivil,
  dataCivilParaGantt,
  dataGanttParaCivil,
  dataGanttParaJanela,
  dataJanelaParaGantt,
  fimCivilParaGanttExclusivo,
  fimGanttParaCivilInclusivo,
  fimJanelaParaGanttExclusivo,
} from "./datasGantt";

describe("datasGantt", () => {
  it("converte ida e volta entre ISO civil e Date local do Gantt, inclusive anos < 100", () => {
    const dt = dataCivilParaGantt("2026-10-05");
    expect(dt.getFullYear()).toBe(2026);
    expect(dt.getMonth()).toBe(9);
    expect(dt.getDate()).toBe(5);
    expect(dataGanttParaCivil(dt)).toBe("2026-10-05");

    const anoAntigo = dataCivilParaGantt("0050-01-03");
    expect(anoAntigo.getFullYear()).toBe(50);
    expect(dataGanttParaCivil(anoAntigo)).toBe("0050-01-03");

    expect(() => dataCivilParaGantt("2026-02-29")).toThrow(RangeError);
    expect(() => dataGanttParaCivil(new Date(Number.NaN))).toThrow(RangeError);
  });

  it("converte fim inclusivo [] para exclusivo [) do DHTMLX e vice-versa, incluindo fronteira 9999-12-31", () => {
    const exclusivo = fimCivilParaGanttExclusivo("2026-10-05");
    expect(dataGanttParaCivil(exclusivo)).toBe("2026-10-06");
    expect(fimGanttParaCivilInclusivo(exclusivo)).toBe("2026-10-05");

    const sentinela = fimCivilParaGanttExclusivo("9999-12-31");
    expect(sentinela.getFullYear()).toBe(10000);
    expect(sentinela.getMonth()).toBe(0);
    expect(sentinela.getDate()).toBe(1);
    expect(fimGanttParaCivilInclusivo(sentinela)).toBe("9999-12-31");
  });

  it("arredonda datas intermediárias do Gantt para a fronteira civil mais próxima", () => {
    expect(arredondarDataGanttCivil(new Date(2026, 9, 5, 11, 59, 0, 0))).toBe("2026-10-05");
    expect(arredondarDataGanttCivil(new Date(2026, 9, 5, 12, 0, 0, 0))).toBe("2026-10-06");
    expect(arredondarDataGanttCivil(new Date(2026, 9, 5, 18, 30, 0, 0))).toBe("2026-10-06");
  });

  it("suporta datas de janela/régua com buffers de ano 0000 e +010000", () => {
    const inicioBuffer = dataJanelaParaGantt("0000-12-31");
    expect(dataGanttParaJanela(inicioBuffer)).toBe("0000-12-31");

    const fimBuffer = dataJanelaParaGantt("+010000-01-01");
    expect(dataGanttParaJanela(fimBuffer)).toBe("+010000-01-01");

    const exclusivoJanela = fimJanelaParaGanttExclusivo("9999-12-31");
    expect(dataGanttParaJanela(exclusivoJanela)).toBe("+010000-01-01");

    expect(() => dataJanelaParaGantt("2026-02-30")).toThrow(RangeError);
  });
});
