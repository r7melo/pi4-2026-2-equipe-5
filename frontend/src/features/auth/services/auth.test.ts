import { describe, expect, it } from "vitest";
import { fazerLogin, buscarUsuarioLogado, mapearRespostaParaUsuario } from "./auth";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import type { NomePerfil } from "@/shared/types/autorizacao";
import type { LoginResposta } from "../types/auth";

function resposta(perfil: NomePerfil): LoginResposta["usuario"] {
  return { id: 12, nome: "Pessoa de Teste", email: "pessoa@example.com", perfil };
}

describe("adaptação de perfis do login", () => {
  it.each([undefined, null, "", "2026-02-30T00:00:00Z", "2026-12-04", "2026-12-04T10:00:00"])("recusa expiração inválida %j sem criar validade local", async expiresAt => {
    const mock = new MockAdapter(api);
    try {
      mock.onPost("/auth/login").reply(200, { token: "teste", usuario: resposta("Administrador"), expiresAt });
      await expect(fazerLogin("teste@example.invalid", "senha")).rejects.toMatchObject({ codigo: "EXPIRACAO_INVALIDA" });
    } finally { mock.restore(); }
  });
  it("preserva a expiração recebida com offset e precisão do backend", async () => {
    const mock = new MockAdapter(api);
    const expiresAt = "2099-12-04T23:00:00.1234567-03:00";
    try {
      mock.onPost("/auth/login").reply(200, { token: "teste", usuario: resposta("Administrador"), expiresAt });
      expect((await fazerLogin("teste@example.invalid", "senha")).expiresAt).toBe(expiresAt);
    } finally { mock.restore(); }
  });
  it.each<{ perfil: NomePerfil; id: number; permissoes: string[] }>([
    { perfil: "Administrador", id: 1, permissoes: ["*"] },
    { perfil: "Engenharia", id: 2, permissoes: ["obras:criar", "obras:mover", "programacoes:editar"] },
    { perfil: "Financeiro", id: 3, permissoes: ["financeiro:visualizar", "relatorios:visualizar"] },
    { perfil: "InstaladorCampo", id: 4, permissoes: ["obras:visualizar", "materiais:confirmar"] },
  ])("preserva identidade e permissões de $perfil", ({ perfil, id, permissoes }) => {
    expect(mapearRespostaParaUsuario(resposta(perfil))).toEqual({
      id: 12, nome: "Pessoa de Teste", email: "pessoa@example.com",
      perfil: { nomePerfil: perfil, id, permissoes },
    });
  });
  it.each(["EngenhariaObras", "PerfilDesconhecido", "", null])("rejeita perfil inválido %j sem alias ou permissões presumidas", perfil => {
    const dados = resposta("Engenharia");
    Reflect.set(dados, "perfil", perfil);
    expect(() => mapearRespostaParaUsuario(dados)).toThrow("O servidor retornou um perfil de acesso inválido.");
  });

  it("preserva o perfil canônico de /auth/me e recusa o alias antigo", async () => {
    const mock = new MockAdapter(api);
    const usuario = { id: 2, nome: "Engenharia", email: "teste@example.invalid", perfil: { id: 2, nomePerfil: "Engenharia", permissoes: [] } };
    try {
      mock.onGet("/auth/me").reply(200, usuario);
      expect(await buscarUsuarioLogado()).toEqual(usuario);
      mock.onGet("/auth/me").reply(200, { ...usuario, perfil: { ...usuario.perfil, nomePerfil: "EngenhariaObras" } });
      await expect(buscarUsuarioLogado()).rejects.toMatchObject({ codigo: "PERFIL_INVALIDO" });
    } finally { mock.restore(); }
  });
});
