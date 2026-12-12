import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { opcoesConsultaHomologacoes } from "./useObras";
import { obterHomologacaoObra } from "../services/obras";
import type { DadosHomologacao } from "../types/obras";
import { exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";

vi.mock("../services/obras", () => ({ obterHomologacaoObra: vi.fn(), listarObras: vi.fn(), criarObra: vi.fn() }));
vi.mock("@/shared/lib/sessaoOperacao", async importar => ({
  ...await importar<typeof import("@/shared/lib/sessaoOperacao")>(),
  exigirSessaoOperacional: vi.fn(),
}));
afterEach(() => vi.clearAllMocks());

function leituras() {
  const pendentes: { id: number; resolver: () => void }[] = [];
  let ativas = 0, maximo = 0;
  vi.mocked(obterHomologacaoObra).mockImplementation(id => {
    ativas++; maximo = Math.max(maximo, ativas);
    return new Promise<DadosHomologacao>(resolve => pendentes.push({ id, resolver: () => {
      ativas--; resolve({ obraId: id, parecerAcesso: "Aprovado" });
    } }));
  });
  return { pendentes, maximo: () => maximo };
}

it("limita o lote a quatro leituras, elimina IDs repetidos e mantém o cache individual", async () => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const fila = leituras();
  try {
    const leitura = cliente.fetchQuery(opcoesConsultaHomologacoes(cliente, 1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 1]));
    await vi.waitFor(() => expect(fila.pendentes).toHaveLength(4));
    fila.pendentes.slice(0, 4).forEach(p => p.resolver());
    await vi.waitFor(() => expect(fila.pendentes).toHaveLength(8));
    fila.pendentes.slice(4, 8).forEach(p => p.resolver());
    await vi.waitFor(() => expect(fila.pendentes).toHaveLength(9));
    fila.pendentes[8].resolver();
    expect(Object.keys(await leitura)).toHaveLength(9);
    expect(fila.maximo()).toBe(4);
    expect(cliente.getQueryData(["homologacao", 9])).toEqual({ obraId: 9, parecerAcesso: "Aprovado" });
  } finally { cliente.clear(); }
});

it("cancelar o lote impede a fila restante e não publica respostas tardias no cache individual", async () => {
  const cliente = new QueryClient(); const fila = leituras();
  try {
    const leitura = cliente.fetchQuery(opcoesConsultaHomologacoes(cliente, 1, [1, 2, 3, 4, 5])).catch(erro => erro);
    await vi.waitFor(() => expect(fila.pendentes).toHaveLength(4));
    await cliente.cancelQueries({ queryKey: ["homologacoes"] });
    fila.pendentes.forEach(p => p.resolver()); await leitura;
    await Promise.resolve();
    expect(obterHomologacaoObra).toHaveBeenCalledTimes(4);
    expect(cliente.getQueryData(["homologacao", 1])).toBeUndefined();
  } finally { cliente.clear(); }
});

it("fallback coletivo de falha preserva o parecer individual confirmado", async () => {
  const cliente = new QueryClient();
  const anterior = { obraId: 1, parecerAcesso: "Aprovado" };
  cliente.setQueryData(["homologacao", 1], anterior);
  vi.mocked(obterHomologacaoObra).mockRejectedValueOnce(new Error("Indisponível"));
  try {
    const resultado = await cliente.fetchQuery(opcoesConsultaHomologacoes(cliente, 1, [1]));
    expect(resultado[1]).toEqual({ obraId: 1, parecerAcesso: "Pendente" });
    expect(cliente.getQueryData(["homologacao", 1])).toEqual(anterior);
  } finally { cliente.clear(); }
});

it("lote da composição mantém resultados individuais, fallback e apenas IDs solicitados", async () => {
  const cliente = new QueryClient();
  try {
    const carregar = vi.fn().mockResolvedValue({ 1: { obraId: 1, parecerAcesso: 'Aprovado' }, 99: { obraId: 99, parecerAcesso: 'Reprovado' } });
    const resultado = await cliente.fetchQuery(opcoesConsultaHomologacoes(cliente, 1, [1, 2, 1], carregar));
    expect(resultado).toEqual({ 1: { obraId: 1, parecerAcesso: 'Aprovado' }, 2: { obraId: 2, parecerAcesso: 'Pendente' } });
    expect(carregar).toHaveBeenCalledOnce();
    expect(obterHomologacaoObra).not.toHaveBeenCalled();
    expect(cliente.getQueryData(['homologacao', 1])).toEqual(resultado[1]);
    expect(cliente.getQueryData(['homologacao', 2])).toBeUndefined();
    expect(cliente.getQueryData(['homologacao', 99])).toBeUndefined();
  } finally { cliente.clear(); }
});

it.each(['cancelamento', 'sessao'])("lote tardio após %s não publica cache individual", async motivo => {
  const cliente = new QueryClient();
  let resolver!: (valor: Record<number, DadosHomologacao>) => void;
  const carregar = vi.fn(() => new Promise<Record<number, DadosHomologacao>>(resolve => { resolver = resolve; }));
  try {
    const consulta = cliente.fetchQuery({ ...opcoesConsultaHomologacoes(cliente, 1, [1], carregar), retry: false }).catch(erro => erro);
    await vi.waitFor(() => expect(carregar).toHaveBeenCalledOnce());
    if (motivo === 'cancelamento') await cliente.cancelQueries({ queryKey: ['homologacoes'] });
    else vi.mocked(exigirSessaoOperacional).mockImplementationOnce(() => { throw new Error('Sessão anterior'); });
    resolver({ 1: { obraId: 1, parecerAcesso: 'Aprovado' } });
    await consulta; await Promise.resolve();
    expect(cliente.getQueryData(['homologacao', 1])).toBeUndefined();
  } finally { cliente.clear(); }
});
