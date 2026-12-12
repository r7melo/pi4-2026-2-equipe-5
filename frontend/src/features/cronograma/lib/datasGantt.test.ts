import { afterEach, describe, expect, it, vi } from "vitest";
import { somarDiasCivisUTC } from "@/shared/lib/datas/civil";
import {
  arredondarDataGanttCivil,
  dataCivilParaGantt,
  dataGanttParaCivil,
  dataGanttParaJanela,
  dataJanelaParaGantt,
  fimCivilParaGanttExclusivo,
  fimGanttParaCivilInclusivo,
  fimJanelaParaGanttExclusivo,
  obterDatasInstanciaGantt,
  obterPeriodoCivilGantt,
} from "./datasGantt";

describe("datasGantt", () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each(["America/Sao_Paulo", "Asia/Tokyo", "Pacific/Apia"])("fim exclusivo equivale à referência civil em %s", zona => {
    vi.stubEnv("TZ", zona);
    const dias = ["0001-01-01", "0050-02-28", "0099-12-31", "0100-02-28", "2000-02-28", "2000-02-29",
      "2011-12-29", "2011-12-30", "2018-11-03", "2018-11-04", "2018-11-05", "2026-12-31", "9999-12-30", "9999-12-31"];
    for (const iso of dias) {
      const referencia = iso === "9999-12-31" ? new Date(10000, 0, 1) : dataCivilParaGantt(somarDiasCivisUTC(iso, 1));
      expect(fimCivilParaGanttExclusivo(iso).getTime(), `${zona}: ${iso}`).toBe(referencia.getTime());
    }
    for (const invalida of ["0000-01-01", "2026-02-29", "2026-13-01", "+010000-01-01", "2026-01-01T00:00:00Z"]) {
      expect(() => fimCivilParaGanttExclusivo(invalida)).toThrow(RangeError);
    }
  });
  it("normaliza datas de tarefas sem compartilhar Date mutável com a biblioteca", () => {
    const tarefa = {
      start_date: dataCivilParaGantt("0050-01-03"),
      end_date: fimCivilParaGanttExclusivo("0050-01-05"),
    };
    const datas = obterDatasInstanciaGantt(tarefa);
    expect(obterPeriodoCivilGantt(datas)).toEqual({ dataInicio: "0050-01-03", dataFim: "0050-01-05" });
    expect(datas.start_date).not.toBe(tarefa.start_date);
    expect(datas.end_date).not.toBe(tarefa.end_date);
    datas.start_date.setFullYear(2026);
    expect(tarefa.start_date.getFullYear()).toBe(50);
  });

  it("prioriza o fim civil autoritativo e suporta a sentinela exclusiva do ano 10000", () => {
    const tarefa = { start_date: "9999-12-30", end_date: "9999-12-31", dataFimInclusiva: "9999-12-31" };
    const datas = obterDatasInstanciaGantt(tarefa);
    expect(datas.end_date.getFullYear()).toBe(10000);
    expect(obterPeriodoCivilGantt(datas)).toEqual({ dataInicio: "9999-12-30", dataFim: "9999-12-31" });
    expect(obterPeriodoCivilGantt(tarefa).dataFim).toBe("9999-12-31");
  });

  it("converte ida e volta entre ISO civil e Date local do Gantt, inclusive anos < 100", () => {
    const dt = dataCivilParaGantt("2026-10-05");
    expect(dt.getFullYear()).toBe(2026);
    expect(dt.getMonth()).toBe(9);
    expect(dt.getDate()).toBe(5);
    expect(dt.getHours()).toBe(0);
    expect(dataGanttParaCivil(dt)).toBe("2026-10-05");

    const anoAntigo = dataCivilParaGantt("0050-01-03");
    expect(anoAntigo.getFullYear()).toBe(50);
    expect(dataGanttParaCivil(anoAntigo)).toBe("0050-01-03");

    expect(() => dataCivilParaGantt("2026-02-29")).toThrow(RangeError);
    expect(() => dataGanttParaCivil(new Date(Number.NaN))).toThrow(RangeError);
    for (const ano of [0, 10000]) {
      const foraDoContrato = new Date(2000, 0, 1);
      foraDoContrato.setFullYear(ano);
      expect(() => dataGanttParaCivil(foraDoContrato)).toThrow(RangeError);
    }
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
    expect(dataGanttParaJanela(dataCivilParaGantt("0050-01-03"))).toBe("0050-01-03");

    const fimBuffer = dataJanelaParaGantt("+010000-01-01");
    expect(dataGanttParaJanela(fimBuffer)).toBe("+010000-01-01");

    const exclusivoJanela = fimJanelaParaGanttExclusivo("9999-12-31");
    expect(dataGanttParaJanela(exclusivoJanela)).toBe("+010000-01-01");

    expect(() => dataJanelaParaGantt("2026-02-30")).toThrow(RangeError);
  });
});
