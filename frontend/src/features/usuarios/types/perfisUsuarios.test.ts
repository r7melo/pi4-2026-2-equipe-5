import { describe, expect, it } from "vitest";
import { cadastroUsuarioSchema } from "./usuarios";
import { usuarioItemSchema, usuariosRespostaSchema } from "./gestaoUsuarios";

const cadastro = { nome: "Pessoa de Teste", email: "pessoa@example.com" };
const item = { id: 5, nome: "Pessoa de Teste", email: "pessoa@example.com", ativo: true };

describe("perfis nos contratos reais de usuários", () => {
  it('aceita o cadastro oficial sem senha e descarta senha recebida fora do contrato', () => {
    const dados = { ...cadastro, perfil: 'Administrador' };
    expect(cadastroUsuarioSchema.parse(dados)).toEqual(dados);
    expect(cadastroUsuarioSchema.parse({ ...dados, senha: 'NaoDeveSerEnviada123' })).toEqual(dados);
  });
  it.each(["Administrador", "Engenharia", "Financeiro", "InstaladorCampo"])("aceita %s em cadastro, item e página", perfil => {
    expect(cadastroUsuarioSchema.parse({ ...cadastro, perfil }).perfil).toBe(perfil);
    expect(usuarioItemSchema.parse({ ...item, perfil }).perfil).toBe(perfil);
    expect(usuariosRespostaSchema.parse({ page: 1, pageSize: 20, total: 1, itens: [{ ...item, perfil }] }).itens[0].perfil).toBe(perfil);
  });
  it.each(["Outro", "EngenhariaObras", "", null])("rejeita %j sem normalização implícita nos DTOs de gestão", perfil => {
    expect(cadastroUsuarioSchema.safeParse({ ...cadastro, perfil }).success).toBe(false);
    expect(usuarioItemSchema.safeParse({ ...item, perfil }).success).toBe(false);
    expect(usuariosRespostaSchema.safeParse({ page: 1, pageSize: 20, total: 1, itens: [{ ...item, perfil }] }).success).toBe(false);
  });
});
