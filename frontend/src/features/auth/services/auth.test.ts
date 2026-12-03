import { describe, expect, it } from "vitest";
import { buscarUsuarioLogado, mapearRespostaParaUsuario } from "./auth";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import type { NomePerfil } from "@/shared/types/autorizacao";
import type { LoginResposta } from "../types/auth";

function resposta(perfil: NomePerfil): LoginResposta["usuario"] {
  return { id: 12, nome: "Pessoa de Teste", email: "pessoa@example.com", perfil };
}

describe("adaptação de perfis do login", () => {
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
