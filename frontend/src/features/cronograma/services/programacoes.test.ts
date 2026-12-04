import { afterEach, describe, expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import { api } from "@/shared/api/api";
import { capturarSessaoOperacional, sincronizarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import type { CriarProgramacaoPayload, Programacao } from "@/shared/types/programacoes";
import { criarProgramacao } from "./programacoes";

function iniciarSessaoTeste(tokenSuffix: string): number {
  sincronizarSessaoOperacional({
    token: `token-teste-${tokenSuffix}`,
    usuario: {
      id: 1,
      perfil: { nomePerfil: "Administrador" },
    },
    expiresAt: "2099-01-01T00:00:00Z",
  });
  return capturarSessaoOperacional();
}

function criarProgramacaoFixture(id: number, usuarioId: number, prioridade = 2): Programacao {
  return {
    id,
    obraId: 302,
    equipe: { pessoasPrevistas: 1, pessoasAlocadas: 1, pessoasFaltantes: 0, pessoaDia: 4, integrantes: [{ usuarioId, nome: "Instalador", dataEntrada: "2026-10-06", dataSaida: "2026-10-09" }] },
    dataInicio: "2026-10-06",
    dataFim: "2026-10-09",
    prioridade,
    duracaoEstimadaDias: 4,
  };
}

describe("Transporte de criação da programação", () => {
  const adapterOriginal = api.defaults.adapter;
  afterEach(() => { api.defaults.adapter = adapterOriginal; });
  it("criarProgramacao envia politica401: 'sessao' e sessao403", async () => {
    const sessao = iniciarSessaoTeste("politica401");
    const requisicoes: { url?: string; method?: string; politica401?: string; sessao403?: number }[] = [];
    const adapterEspiao: AxiosAdapter = async (config) => {
      requisicoes.push({
        url: config.url,
        method: config.method,
        politica401: config.politica401,
        sessao403: config.sessao403,
      });
      return {
        data: criarProgramacaoFixture(701, 2),
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };
    api.defaults.adapter = adapterEspiao;

    const payload: CriarProgramacaoPayload = {
      obraId: 302,
      pessoasPrevistas: 1, integrantesIds: [2],
      dataInicio: "2026-10-06",
      dataFim: "2026-10-09",
      prioridade: 2,
    };

    await criarProgramacao(payload, sessao);

    expect(requisicoes).toHaveLength(1);
    expect(requisicoes[0]).toMatchObject({
      method: "post",
      politica401: "sessao",
      sessao403: sessao,
    });
  });
});
