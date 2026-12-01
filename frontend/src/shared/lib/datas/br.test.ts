import { describe, expect, it } from "vitest";
import { dataBRParaIso, formatarDataBR, formatarDataInstanteBR, isoParaDataBR, mascararDataBR } from "./br";

describe("datas/br", () => {
  it("converte ida e volta entre ISO civil e formato dd/mm/aaaa", () => {
    expect(isoParaDataBR("2026-11-26")).toBe("26/11/2026");
    expect(isoParaDataBR("2026-11-26T14:30:00Z")).toBe("26/11/2026");
    expect(isoParaDataBR("2026-11-26 14:30:00")).toBe("26/11/2026");
    expect(isoParaDataBR("")).toBe("");
    expect(dataBRParaIso("26/11/2026")).toBe("2026-11-26");
  });

  it("aplica máscara incremental preservando apenas dígitos até 8 caracteres", () => {
    expect(mascararDataBR("26")).toBe("26");
    expect(mascararDataBR("2611")).toBe("26/11");
    expect(mascararDataBR("26112026")).toBe("26/11/2026");
    expect(mascararDataBR("26-11-2026 extra 99")).toBe("26/11/2026");
  });

  it("rejeita datas inválidas no calendário civil como 31/02/2026 ou formatos incompletos", () => {
    expect(dataBRParaIso("31/02/2026")).toBeNull();
    expect(dataBRParaIso("26/11/26")).toBeNull();
    expect(isoParaDataBR("2026-02-31")).toBe("");
    expect(isoParaDataBR("2026-11-26extra")).toBe("");
  });

  it("formata para exibição com fallback '—' em entradas vazias ou inválidas", () => {
    expect(formatarDataBR("2026-10-02")).toBe("02/10/2026");
    expect(formatarDataBR(" 2026-10-02T15:30:00Z ")).toBe("02/10/2026");
    expect(formatarDataBR("2026-10-02 15:30:00")).toBe("02/10/2026");
    expect(formatarDataBR("2026-02-29")).toBe("—");
    expect(formatarDataBR("2026-02-31")).toBe("—");
    expect(formatarDataBR("invalida")).toBe("—");
    expect(formatarDataBR("")).toBe("—");
    expect(formatarDataBR(null)).toBe("—");
    expect(formatarDataBR(undefined)).toBe("—");
  });

  it("converte instantes ISO UTC para o dia civil de America/Sao_Paulo e preserva datas civis puras", () => {
    expect(formatarDataInstanteBR("2026-12-02T01:30:00Z")).toBe("01/12/2026");
    expect(formatarDataInstanteBR("2026-12-02T03:00:00Z")).toBe("02/12/2026");
    expect(formatarDataInstanteBR("2026-11-23")).toBe("23/11/2026");
    expect(formatarDataInstanteBR("")).toBe("—");
    expect(formatarDataInstanteBR(null)).toBe("—");
    expect(formatarDataInstanteBR(undefined)).toBe("—");
    expect(formatarDataInstanteBR("invalida")).toBe("—");
  });
});
