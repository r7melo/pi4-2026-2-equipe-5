import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarRelogioTemporal } from "./relogio";
import { dataCivilValida } from "./datas/civil";

describe("relógio operacional compartilhado", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("dois consumidores compartilham o timer e publicam somente a mudança de dia", () => {
    vi.setSystemTime(new Date("2026-12-05T02:59:59.500Z"));
    const relogio = criarRelogioTemporal();
    const a = vi.fn(), b = vi.fn();
    const snapshot = relogio.obterSnapshot();
    const sairA = relogio.assinar(a), sairB = relogio.assinar(b);
    expect(snapshot).toEqual({ estado: "pronto", hojeCivil: "2026-12-04" });
    expect(relogio.obterSnapshot()).toBe(snapshot);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(500);
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-05" });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(a).toHaveBeenCalledTimes(1);
    sairA();
    expect(vi.getTimerCount()).toBe(1);
    sairB();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reconfere foco, pageshow, visibilidade e nova montagem sem callback antigo", () => {
    const foco = new EventTarget();
    const visibilidade = Object.assign(new EventTarget(), { visibilityState: "visible" });
    vi.setSystemTime(new Date("2026-12-05T02:59:00Z"));
    const relogio = criarRelogioTemporal({ foco, visibilidade });
    const antigo = vi.fn();
    const sair = relogio.assinar(antigo);
    vi.setSystemTime(new Date("2026-12-06T04:00:00Z"));
    foco.dispatchEvent(new Event("focus"));
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-06" });
    sair();
    antigo.mockClear();
    vi.setSystemTime(new Date("2026-12-07T04:00:00Z"));
    foco.dispatchEvent(new Event("pageshow"));
    expect(antigo).not.toHaveBeenCalled();
    const atual = vi.fn();
    const sairAtual = relogio.assinar(atual);
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-07" });
    vi.setSystemTime(new Date("2026-12-08T04:00:00Z"));
    visibilidade.visibilityState = "hidden";
    visibilidade.dispatchEvent(new Event("visibilitychange"));
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-07" });
    visibilidade.visibilityState = "visible";
    visibilidade.dispatchEvent(new Event("visibilitychange"));
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-08" });
    sairAtual();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("injeta política e relógio sem fingir sincronização de servidor", () => {
    let agora = Date.parse("2018-12-01T02:30:00Z");
    const sp = criarRelogioTemporal({ agoraMs: () => agora });
    const fortaleza = criarRelogioTemporal({ agoraMs: () => agora, politica: { locale: "pt-BR", fusoOperacional: "America/Fortaleza" } });
    expect(sp.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2018-12-01" });
    expect(fortaleza.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2018-11-30" });
    agora = Date.parse("2018-12-02T12:00:00Z");
    sp.atualizar();
    expect(sp.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2018-12-02" });
  });

  it("uma fonte que lança erro permanece localizada e permite recuperação e descarte", () => {
    let falhar = true;
    const relogio = criarRelogioTemporal({ agoraMs: () => { if (falhar) throw new Error("fonte"); return Date.parse("2026-12-04T12:00:00Z"); } });
    expect(relogio.obterSnapshot().estado).toBe("erro");
    const notificar = vi.fn();
    const sair = relogio.assinar(notificar);
    expect(vi.getTimerCount()).toBe(1);
    falhar = false;
    relogio.atualizar();
    expect(relogio.obterSnapshot()).toEqual({ estado: "pronto", hojeCivil: "2026-12-04" });
    expect(notificar).toHaveBeenCalledOnce();
    relogio.destruir();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120000);
    expect(notificar).toHaveBeenCalledOnce();
    sair();
  });
  it("erro de fuso ou fonte é localizado sem comprometer calendário civil", () => {
    const relogio = criarRelogioTemporal({ politica: { locale: "pt-BR", fusoOperacional: "Inexistente/Local" } });
    const erro = relogio.obterSnapshot();
    expect(erro.estado).toBe("erro");
    relogio.atualizar();
    expect(relogio.obterSnapshot()).toBe(erro);
    expect(criarRelogioTemporal({ agoraMs: () => NaN }).obterSnapshot().estado).toBe("erro");
    expect(dataCivilValida("2026-12-04")).toBe(true);
  });
});
