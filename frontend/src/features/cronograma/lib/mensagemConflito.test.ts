import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { mensagemCronograma } from "./mensagemConflito";

const mensagem = "Beatriz Instaladora já está na equipe da obra 303 de 2026-10-02 a 2026-10-06. O período pedido vai de 2026-10-05 a 2026-10-07.";
const erro = { response: { status: 409, data: { error: { code: "SCHEDULE_CONFLICT", message: mensagem } } } };

describe("nome da obra nos conflitos do cronograma", () => {
  it("usa o nome da obra e preserva instalador, períodos e erro original", () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["obras", { pageSize: 1000 }], { itens: [{ id: 303, nome: "Instalação Aurora", clienteNome: "Cliente Aurora" }] });
    expect(mensagemCronograma(erro, cliente, "Falha")).toBe(mensagem.replace("obra 303", 'obra "Instalação Aurora"'));
    expect(erro.response.data.error.message).toBe(mensagem);
    cliente.clear();
  });

  it("usa o cliente que identifica a obra quando a API não fornece nome separado", () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["obras"], { itens: [{ id: 303, clienteNome: "Residencial Ipês" }] });
    expect(mensagemCronograma(erro, cliente, "Falha")).toContain('obra "Residencial Ipês"');
    cliente.clear();
  });

  it("mantém a referência recebida se a obra não está nas listagens carregadas", () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["obras", "select"], { itens: [{ id: 30, clienteNome: "Outra obra" }] });
    expect(mensagemCronograma(erro, cliente, "Falha")).toBe(mensagem);
    cliente.clear();
  });

  it("altera só conflitos de agenda, sem mudar erros de permissão ou validação", () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["obras"], { itens: [{ id: 303, nome: "Aurora" }] });
    const permissao = { response: { status: 403, data: { error: { code: "ACCESS_DENIED", message: "Sem acesso à obra 303." } } } };
    expect(mensagemCronograma(permissao, cliente, "Falha")).toBe("Sem acesso à obra 303.");
    expect(mensagemCronograma(null, cliente, "Falha")).toBe("Falha");
    expect(mensagemCronograma(new Error("Sem conexão"), cliente, "Falha")).toBe("Sem conexão");
    cliente.clear();
  });

  it("resolve várias obras sem confundir identificadores ou interpretar o nome como substituição", () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["obras"], { itens: [{ id: 30, nome: "Obra Curta" }, { id: 303, nome: "Solar $&" }] });
    const falha = { response: { status: 409, data: { error: { code: "SCHEDULE_CONFLICT", message: "Obra 303 conflita com a obra 30." } } } };
    expect(mensagemCronograma(falha, cliente, "Falha")).toBe('Obra "Solar $&" conflita com a obra "Obra Curta".');
    cliente.clear();
  });
});
