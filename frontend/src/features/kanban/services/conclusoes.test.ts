import { createServer } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { consultarConclusao } from "./conclusoes";

const usuario = { id: 1, nome: "Teste", email: "teste@example.invalid", perfil: { id: 1, nomePerfil: "Administrador" as const, permissoes: [] } };
const evento = (id: number) => [{ id: 1, obraId: id, tipoAcao: "MudancaStatus", statusAnterior: "EmAndamento", statusNovo: "Concluido", dataAlteracao: "2026-12-04T12:00:00Z" }];
let mock: MockAdapter;
beforeEach(() => {
  useAuthStore.getState().login("sessao-A", usuario, "2099-01-01T00:00:00Z");
  mock = new MockAdapter(api);
});
afterEach(() => { mock.restore(); useAuthStore.getState().logout(); });

describe("leituras de conclusão", () => {
  it("ambos os GETs levam sessão/sinal/política e timeout finito", async () => {
    mock.onGet("/obras/1").reply(200, { id: 1, status: "Concluido" });
    mock.onGet("/obras/1/historico").reply(200, evento(1));
    const signal = new AbortController().signal;
    const sessao = capturarSessaoOperacional();
    expect(await consultarConclusao(1, sessao, signal)).toMatchObject({ estado: "confirmada" });
    expect(mock.history.get).toHaveLength(2);
    for (const chamada of mock.history.get) expect(chamada).toMatchObject({ sessao403: sessao, politica401: "sessao", signal, timeout: 15000 });
  });
  it("401 tardio de A não encerra B nem muda sua rota", async () => {
    const janela = { location: { pathname: "/kanban", search: "" } };
    vi.stubGlobal("window", janela);
    try {
      mock.onGet("/obras/1").reply(() => {
        useAuthStore.getState().login("sessao-B", { ...usuario, id: 2 }, "2099-01-01T00:00:00Z");
        return [401, { error: { code: "UNAUTHORIZED" } }];
      });
      await expect(consultarConclusao(1, capturarSessaoOperacional(), new AbortController().signal)).rejects.toBeDefined();
      expect(useAuthStore.getState().token).toBe("sessao-B");
      expect(useAuthStore.getState().usuario?.id).toBe(2);
      expect(janela.location.pathname).toBe("/kanban");
      expect(mock.history.get).toHaveLength(1);
    } finally { vi.unstubAllGlobals(); }
  });
  it("troca de sessão após detalhe impede iniciar histórico", async () => {
    mock.onGet("/obras/1").reply(() => {
      useAuthStore.getState().login("sessao-B", usuario, "2099-01-01T00:00:00Z");
      return [200, { id: 1, status: "Concluido" }];
    });
    await expect(consultarConclusao(1, capturarSessaoOperacional(), new AbortController().signal)).rejects.toMatchObject({ name: "OperacaoDescartada" });
    expect(mock.history.get).toHaveLength(1);
  });
  it("conserva limite quatro entre gerações e remove fila cancelada", async () => {
    const liberar: (() => void)[] = [];
    let simultaneas = 0, maximo = 0;
    mock.onGet(/\/obras\/\d+$/).reply(config => new Promise(resolve => {
      simultaneas++; maximo = Math.max(maximo, simultaneas);
      const id = Number(config.url?.split("/").at(-1));
      liberar.push(() => { simultaneas--; resolve([200, { id, status: "Concluido" }]); });
    }));
    mock.onGet(/\/historico$/).reply(config => [200, evento(Number(config.url?.split("/").at(-2)))]);
    const antiga = new AbortController();
    const sessao = capturarSessaoOperacional();
    const velhas = [1, 2, 3, 4, 5, 6].map(id => consultarConclusao(id, sessao, antiga.signal).catch(() => null));
    await vi.waitFor(() => expect(liberar).toHaveLength(4));
    antiga.abort();
    const nova = consultarConclusao(9, sessao, new AbortController().signal);
    expect(liberar).toHaveLength(4);
    for (const fim of liberar.slice()) fim();
    await Promise.all(velhas);
    await vi.waitFor(() => expect(liberar).toHaveLength(5));
    liberar[4]();
    expect(await nova).toMatchObject({ estado: "confirmada" });
    expect(maximo).toBe(4);
    expect(mock.history.get.some(c => c.url === "/obras/5" || c.url === "/obras/6")).toBe(false);
  });
  it("quatro GETs reais sem resposta expiram e liberam a geração seguinte", async () => {
    mock.restore();
    const baseAnterior = api.defaults.baseURL;
    let recebidas = 0;
    const servidor = createServer((req, res) => {
      const id = Number(req.url?.split("/")[2]);
      if (id !== 9) { recebidas++; return; }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(req.url?.endsWith("historico") ? evento(id) : { id, status: "Concluido" }));
    });
    await new Promise<void>(resolve => servidor.listen(0, "127.0.0.1", resolve));
    const endereco = servidor.address();
    if (!endereco || typeof endereco === "string") throw new Error("Porta de teste indisponível");
    api.defaults.baseURL = `http://127.0.0.1:${endereco.port}`;
    try {
      const sessao = capturarSessaoOperacional();
      const signal = new AbortController().signal;
      const antigas = [1, 2, 3, 4].map(id => consultarConclusao(id, sessao, signal).catch((erro: unknown) => erro));
      await vi.waitFor(() => expect(recebidas).toBe(4));
      const seguinte = consultarConclusao(9, sessao, signal);
      for (const erro of await Promise.all(antigas)) expect(erro).toMatchObject({ code: "ECONNABORTED" });
      expect(await seguinte).toMatchObject({ estado: "confirmada" });
    } finally {
      api.defaults.baseURL = baseAnterior;
      servidor.closeAllConnections();
      await new Promise<void>(resolve => servidor.close(() => resolve()));
    }
  }, 25000);
});
