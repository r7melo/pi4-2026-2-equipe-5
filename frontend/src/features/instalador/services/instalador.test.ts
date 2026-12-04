import { afterEach, beforeEach, describe, expect, it } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { capturarSessaoOperacional, deveExibirErroLocal } from "@/shared/lib/sessaoOperacao";
import { listarInstalacoes, obterDetalhesInstalacao } from "./instalador";

let mock: MockAdapter;
beforeEach(() => {
  useAuthStore.getState().login("teste-instalador", { id: 4, nome: "Instalador", email: "teste@example.invalid", perfil: { id: 4, nomePerfil: "InstaladorCampo", permissoes: [] } }, "2099-01-01T00:00:00Z");
  mock = new MockAdapter(api);
});
afterEach(() => { mock.restore(); useAuthStore.getState().logout(); });

describe("consultas de instalação na sessão", () => {
  it("lista e detalha com política de sessão e sinal de cancelamento", async () => {
    const sinal = new AbortController().signal;
    const sessao = capturarSessaoOperacional();
    mock.onGet("/instalador/instalacoes").reply(200, [{ obraId: 5, clienteNome: "Cliente" }]);
    mock.onGet("/instalador/instalacoes/5").reply(200, { obraId: 5, kit: [] });
    expect(await listarInstalacoes(sessao, sinal)).toEqual([{ obraId: 5, clienteNome: "Cliente" }]);
    expect(await obterDetalhesInstalacao(5, sessao, sinal)).toEqual({ obraId: 5, kit: [] });
    for (const requisicao of mock.history.get) {
      expect(requisicao).toMatchObject({ sessao403: sessao, politica401: "sessao", suprimirToast403: true, signal: sinal });
    }
  });
  it.each([200, 403, 500])("descarta resposta %s de instalação se a sessão mudou", async status => {
    mock.onGet("/instalador/instalacoes/5").reply(() => {
      useAuthStore.getState().logout();
      return [status, { obraId: 5 }];
    });
    const erro = await obterDetalhesInstalacao(5).catch((e: unknown) => e);
    expect(erro).toMatchObject({ name: "OperacaoDescartada" });
    expect(deveExibirErroLocal(erro)).toBe(false);
  });
  it("sessão encerrada impede requisição com identidade antiga", async () => {
    const sessao = capturarSessaoOperacional();
    useAuthStore.getState().logout();
    await expect(listarInstalacoes(sessao)).rejects.toMatchObject({ name: "OperacaoDescartada" });
    expect(mock.history.get).toHaveLength(0);
  });
});
