import { prepararRevisaoReagendamento, ErroRevisaoReagendamento } from "./revisaoReagendamento";
import { describe, expect, it, vi } from "vitest";
import {
  criarCoordenadorEscritasCronograma,
  type CacheCronogramaAdapter,
  type ServicosCronogramaAdapter,
} from "./coordenadorEscritasCronograma";
import type { Programacao, ReordenarProgramacaoResposta } from "@/shared/types/programacoes";
import type { EquipeTemporal } from "@/shared/types/equipeTemporal";

function criarProgramacao(
  id: number,
  dataInicio: string,
  dataFim: string,
  integrantesIds: number[],
): Programacao {
  return {
    id,
    obraId: 300 + id,
    dataInicio,
    dataFim,
    prioridade: id,
    duracaoEstimadaDias: 3,
    equipe: {
      pessoasPrevistas: Math.max(1, integrantesIds.length),
      pessoasAlocadas: integrantesIds.length,
      pessoasFaltantes: 0,
      pessoaDia: integrantesIds.length * 3,
      integrantes: integrantesIds.map((usuarioId) => ({
        usuarioId,
        nome: `Instalador ${usuarioId}`,
        dataEntrada: dataInicio,
        dataSaida: dataFim,
      })),
    },
  };
}

function criarAmbienteTeste(iniciais: Programacao[], sessaoInicial = 1) {
  let sessaoAtual = sessaoInicial;
  const dadosPorSessao = new Map<number, Programacao[]>([[sessaoInicial, iniciais]]);
  const invalidacoes: string[][] = [];
  const mensagensInfo: string[] = [];
  const mensagensSucesso: string[] = [];
  const errosNotificados: unknown[] = [];
  const avisos: { titulo: string; descricao?: string }[] = [];

  const cache: CacheCronogramaAdapter = {
    lerProgramacoes: (sessao) => dadosPorSessao.get(sessao),
    atualizarProgramacoes: (sessao, updater) => {
      const proximo = updater(dadosPorSessao.get(sessao));
      if (proximo) dadosPorSessao.set(sessao, proximo);
    },
    cancelarConsulta: vi.fn(async () => {}),
    buscarProgramacoesAutoritativas: vi.fn(async (sessao) => dadosPorSessao.get(sessao) ?? []),
    invalidarRelacionadas: vi.fn((chaves) => {
      invalidacoes.push([...chaves]);
    }),
  };

  const servicos: ServicosCronogramaAdapter = {
    reordenar: vi.fn(async (id, novaDataInicio): Promise<ReordenarProgramacaoResposta> => ({
      id,
      novaDataInicio,
      novaDataFim: "2026-12-07",
      programacoesAfetadas: [],
    })),
    criar: vi.fn(async (payload) =>
      criarProgramacao(99, payload.dataInicio, "2026-12-03", payload.integrantesIds ?? []),
    ),
    alterarEquipe: vi.fn(async (): Promise<EquipeTemporal> => ({
      pessoasPrevistas: 2,
      pessoasAlocadas: 1,
      pessoasFaltantes: 1,
      pessoaDia: 3,
      integrantes: [],
    })),
  };

  const coordenador = criarCoordenadorEscritasCronograma({
    cache,
    sessao: {
      capturarSessao: () => sessaoAtual,
      sessaoVigente: (s) => s === sessaoAtual,
    },
    servicos,
    feedback: {
      info: (m) => mensagensInfo.push(m),
      sucesso: (m) => mensagensSucesso.push(m),
      erro: (e) => errosNotificados.push(e),
      aviso: (titulo, descricao) => avisos.push({ titulo, descricao }),
    },
  });

  return {
    coordenador,
    cache,
    servicos,
    invalidacoes,
    mensagensInfo,
    mensagensSucesso,
    errosNotificados,
    avisos,
    mudarSessao: (nova: number) => {
      sessaoAtual = nova;
      coordenador.sincronizarSessao();
    },
    lerCache: (s = sessaoAtual) => dadosPorSessao.get(s),
  };
}

describe("CoordenadorEscritasCronograma", () => {
  const avisoApi = { usuarioId: 10, nome: 'Ana', obraConflitanteId: 999, obraConflitanteNome: 'Cliente fora do cache', dataInicio: '2026-12-01', dataFim: '2026-12-03' };
  it('preserva os avisos para recuperação posterior e os publica uma só vez', async () => {
    const a = criarAmbienteTeste([criarProgramacao(1, '2026-12-01', '2026-12-03', [10])]);
    vi.mocked(a.servicos.alterarEquipe).mockResolvedValueOnce({ ...a.lerCache()![0].equipe, avisosConflito: [avisoApi] });
    vi.mocked(a.cache.buscarProgramacoesAutoritativas).mockRejectedValueOnce(new Error('GET indisponível'));
    await expect(a.coordenador.alterarEquipe(1, { tipo: 'incluir', usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' })).rejects.toThrow();
    expect(a.avisos).toEqual([]);
    expect(a.coordenador.lerEstado().bloqueado).toBe(true);
    expect(await a.coordenador.reconciliar()).toBe(true);
    expect(a.avisos).toEqual([{ titulo: 'Conflito de agenda', descricao: 'Ana — Cliente fora do cache (01/12–03/12)' }]);
    expect(await a.coordenador.reconciliar()).toBe(false);
    expect(a.avisos).toHaveLength(1);
  });
  it('descarta avisos pendentes ao trocar de sessão durante recuperação', async () => {
    const a = criarAmbienteTeste([criarProgramacao(1, '2026-12-01', '2026-12-03', [10])]);
    vi.mocked(a.servicos.alterarEquipe).mockResolvedValueOnce({ ...a.lerCache()![0].equipe, avisosConflito: [avisoApi] });
    vi.mocked(a.cache.buscarProgramacoesAutoritativas).mockRejectedValueOnce(new Error('GET indisponível'));
    await expect(a.coordenador.alterarEquipe(1, { tipo: 'datas', usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' })).rejects.toThrow();
    a.mudarSessao(2);
    expect(await a.coordenador.reconciliar()).toBe(false);
    expect(a.avisos).toEqual([]);
  });
  it.each(['incluir', 'datas'] as const)('mostra aviso autoritativo uma única vez ao %s, após reconciliar', async tipo => {
    const a = criarAmbienteTeste([criarProgramacao(1, '2026-12-01', '2026-12-03', [10])]);
    vi.mocked(a.servicos.alterarEquipe).mockResolvedValueOnce({ ...a.lerCache()![0].equipe, avisosConflito: [avisoApi] });
    let resolver!: (v: Programacao[]) => void;
    vi.mocked(a.cache.buscarProgramacoesAutoritativas).mockImplementationOnce(() => new Promise(r => { resolver = r; }));
    const operacao = a.coordenador.alterarEquipe(1, { tipo, usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' });
    await vi.waitFor(() => expect(resolver).toBeTypeOf('function'));
    expect(a.avisos).toEqual([]);
    resolver(a.lerCache()!);
    expect(await operacao).toBe(true);
    expect(a.avisos).toEqual([{ titulo: 'Conflito de agenda', descricao: 'Ana — Cliente fora do cache (01/12–03/12)' }]);
    expect(a.coordenador.lerEstado().bloqueado).toBe(false);
  });
  it('respeita lista vazia da API mesmo com conflito na previsão local', async () => {
    const a = criarAmbienteTeste([criarProgramacao(1, '2026-12-01', '2026-12-03', [10]), criarProgramacao(2, '2026-12-01', '2026-12-03', [10])]);
    vi.mocked(a.servicos.alterarEquipe).mockResolvedValueOnce({ ...a.lerCache()![0].equipe, avisosConflito: [] });
    expect(await a.coordenador.alterarEquipe(1, { tipo: 'datas', usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' })).toBe(true);
    expect(a.avisos).toEqual([]);
  });
  it('descarta avisos da sessão antiga e mantém recuperação quando o GET falha', async () => {
    const a = criarAmbienteTeste([criarProgramacao(1, '2026-12-01', '2026-12-03', [10])]);
    vi.mocked(a.servicos.alterarEquipe).mockResolvedValue({ ...a.lerCache()![0].equipe, avisosConflito: [avisoApi] });
    vi.mocked(a.cache.buscarProgramacoesAutoritativas).mockRejectedValueOnce(new Error('GET indisponível'));
    const alteracao = { tipo: 'datas' as const, usuarioId: 10, dataEntrada: '2026-12-01', dataSaida: '2026-12-03' };
    await expect(a.coordenador.alterarEquipe(1, alteracao)).rejects.toThrow();
    expect(a.coordenador.lerEstado().fase).toBe('recuperacao');
    expect(a.avisos).toEqual([]);
    expect(await a.coordenador.reconciliar()).toBe(true);
    expect(a.avisos).toHaveLength(1);
    vi.mocked(a.servicos.alterarEquipe).mockImplementationOnce(async () => { a.mudarSessao(2); return { ...criarProgramacao(1, '2026-12-01', '2026-12-03', [10]).equipe, avisosConflito: [avisoApi] }; });
    expect(await a.coordenador.alterarEquipe(1, alteracao)).toBe(false);
    expect(a.avisos).toHaveLength(1);
  });
  it("garante exclusividade por sessão e libera após concluir", async () => {
    const { coordenador, servicos } = criarAmbienteTeste([
      criarProgramacao(1, "2026-12-01", "2026-12-03", [10]),
    ]);

    let resolver!: (v: EquipeTemporal) => void;
    vi.mocked(servicos.alterarEquipe).mockImplementationOnce(
      () => new Promise<EquipeTemporal>((r) => { resolver = r; }),
    );

    const p1 = coordenador.alterarEquipe(1, { tipo: "previstas", pessoasPrevistas: 2 });
    expect(coordenador.lerEstado().bloqueado).toBe(true);

    // Segunda escrita concorrente deve ser recusada imediatamente
    const p2 = await coordenador.programarObra({ obraId: 302, dataInicio: "2026-12-02", pessoasPrevistas: 1 });
    expect(p2).toBeNull();
    expect(servicos.criar).not.toHaveBeenCalled();

    resolver({ pessoasPrevistas: 2, pessoasAlocadas: 1, pessoasFaltantes: 1, pessoaDia: 3, integrantes: [] });
    expect(await p1).toBe(true);
    expect(coordenador.lerEstado().fase).toBe("livre");
  });

  it("reseta estado e ignora respostas obsoletas quando a sessão muda no meio do voo", async () => {
    const { coordenador, servicos, mudarSessao } = criarAmbienteTeste(
      [criarProgramacao(1, "2026-12-01", "2026-12-03", [10])],
      10,
    );

    let rejeitar!: (e: unknown) => void;
    vi.mocked(servicos.alterarEquipe).mockImplementationOnce(
      () => new Promise<EquipeTemporal>((_, rej) => { rejeitar = rej; }),
    );

    const p = coordenador.alterarEquipe(1, { tipo: "previstas", pessoasPrevistas: 3 });
    expect(coordenador.lerEstado().bloqueado).toBe(true);

    mudarSessao(11);
    expect(coordenador.lerEstado()).toMatchObject({ sessao: 11, fase: "livre", bloqueado: false });

    rejeitar(new Error("Falha de rede na sessão antiga"));
    expect(await p).toBe(false);
    expect(coordenador.lerEstado()).toMatchObject({ sessao: 11, fase: "livre", aviso: null });
  });

  it("reagendar: aplica otimista, confirma 200, reconcilia e notifica sucesso", async () => {
    const { coordenador, cache, mensagensInfo, lerCache } = criarAmbienteTeste([
      criarProgramacao(1, "2026-12-01", "2026-12-03", [10]),
    ]);

    const resp = await coordenador.reagendar(1, "2026-12-03");
    expect(resp?.novaDataInicio).toBe("2026-12-03");
    expect(lerCache()?.[0].dataInicio).toBe("2026-12-03");
    expect(cache.buscarProgramacoesAutoritativas).toHaveBeenCalledTimes(1);
    expect(mensagensInfo).toEqual(["Alocação reagendada com sucesso"]);
    expect(coordenador.lerEstado().fase).toBe("livre");
  });

  it("reagendar: em 409 faz rollback otimista, reconcilia e relança erro", async () => {
    const { coordenador, servicos, cache, lerCache, errosNotificados } = criarAmbienteTeste([
      criarProgramacao(1, "2026-12-01", "2026-12-03", [10]),
    ]);

    const erro409 = Object.assign(new Error("Conflito de agenda"), { status: 409 });
    vi.mocked(servicos.reordenar).mockRejectedValueOnce(erro409);

    await expect(coordenador.reagendar(1, "2026-12-03")).rejects.toBe(erro409);
    expect(lerCache()?.[0].dataInicio).toBe("2026-12-01");
    expect(errosNotificados).toHaveLength(1);
    expect(cache.buscarProgramacoesAutoritativas).toHaveBeenCalledTimes(1);
    expect(coordenador.lerEstado().fase).toBe("livre");
  });

  it("reagendar: em falha 500 + GET falho entra em recuperacao e só libera após reconciliar()", async () => {
    const { coordenador, servicos, cache } = criarAmbienteTeste([
      criarProgramacao(1, "2026-12-01", "2026-12-03", [10]),
    ]);

    vi.mocked(servicos.reordenar).mockRejectedValueOnce(Object.assign(new Error("Erro interno"), { status: 500 }));
    vi.mocked(cache.buscarProgramacoesAutoritativas).mockRejectedValueOnce(new Error("timeout"));

    const resp = await coordenador.reagendar(1, "2026-12-03");
    expect(resp).toBeNull();
    expect(coordenador.lerEstado().fase).toBe("recuperacao");
    expect(coordenador.lerEstado().emRecuperacao).toBe(true);
    expect(coordenador.lerEstado().aviso).toBeTruthy();

    // Novas escritas ficam bloqueadas enquanto em recuperação
    expect(await coordenador.alterarEquipe(1, { tipo: "previstas", pessoasPrevistas: 2 })).toBe(false);

    // Reconciliação com sucesso libera o coordenador
    expect(await coordenador.reconciliar()).toBe(true);
    expect(coordenador.lerEstado()).toMatchObject({ fase: "livre", aviso: null, bloqueado: false });
  });

  it("programarObra: falha na pré-validação volta para livre sem chamar POST", async () => {
    const { coordenador, servicos } = criarAmbienteTeste([]);

    await expect(
      coordenador.programarObra(
        { obraId: 301, dataInicio: "2026-12-01", pessoasPrevistas: 2 },
        async () => { throw new Error("Disponibilidade mudou"); },
      ),
    ).rejects.toThrow("Disponibilidade mudou");

    expect(servicos.criar).not.toHaveBeenCalled();
    expect(coordenador.lerEstado().fase).toBe("livre");
  });

  it("alterarEquipe: 400 volta a livre, 500 entra em recuperacao e reconciliar() deduplica GET", async () => {
    const { coordenador, servicos, cache } = criarAmbienteTeste([
      criarProgramacao(1, "2026-12-01", "2026-12-03", [10]),
    ]);

    vi.mocked(servicos.alterarEquipe).mockRejectedValueOnce(Object.assign(new Error("Inválido"), { status: 400 }));
    await expect(
      coordenador.alterarEquipe(1, { tipo: "previstas", pessoasPrevistas: 0 }),
    ).rejects.toBeTruthy();
    expect(coordenador.lerEstado().fase).toBe("livre");

    vi.mocked(servicos.alterarEquipe).mockRejectedValueOnce(Object.assign(new Error("Indisponível"), { status: 503 }));
    await expect(
      coordenador.alterarEquipe(1, { tipo: "previstas", pessoasPrevistas: 2 }),
    ).rejects.toBeTruthy();
    expect(coordenador.lerEstado().fase).toBe("recuperacao");

    let resolverGet!: (v: Programacao[]) => void;
    vi.mocked(cache.buscarProgramacoesAutoritativas).mockImplementationOnce(
      () => new Promise<Programacao[]>((r) => { resolverGet = r; }),
    );
    const r1 = coordenador.reconciliar();
    const r2 = coordenador.reconciliar();
    await Promise.resolve();
    resolverGet([]);
    expect(await Promise.all([r1, r2])).toEqual([true, true]);
    expect(cache.buscarProgramacoesAutoritativas).toHaveBeenCalledTimes(1);
    expect(coordenador.lerEstado().fase).toBe("livre");
  });
  it("reagendamento parcial sem aceite não envia PUT nem aplica otimista", async () => {
    const p = criarProgramacao(1, "2026-12-01", "2026-12-03", [10]);
    p.equipe.integrantes[0].dataEntrada = "2026-12-02";
    const ambiente = criarAmbienteTeste([p]);
    await expect(ambiente.coordenador.reagendar(1, "2026-12-03")).rejects.toBeInstanceOf(ErroRevisaoReagendamento);
    expect(ambiente.servicos.reordenar).not.toHaveBeenCalled();
    expect(ambiente.lerCache()?.[0].dataInicio).toBe("2026-12-01");
    expect(ambiente.coordenador.lerEstado().fase).toBe("livre");
  });

  it("aceite vigente envia uma única escrita com o payload de data atual", async () => {
    const p = criarProgramacao(1, "2026-12-01", "2026-12-03", [10]);
    p.equipe.integrantes[0].dataEntrada = "2026-12-02";
    const ambiente = criarAmbienteTeste([p]);
    const assinaturaRevisada = prepararRevisaoReagendamento([p], 1, "2026-12-03").assinatura;
    const primeira = ambiente.coordenador.reagendar(1, "2026-12-03", { assinaturaRevisada });
    expect(await ambiente.coordenador.reagendar(1, "2026-12-03", { assinaturaRevisada })).toBeNull();
    await primeira;
    expect(ambiente.servicos.reordenar).toHaveBeenCalledExactlyOnceWith(1, "2026-12-03", 1);
  });

  it.each(["vinculo", "cadeia"])("reconfere %s após cancelar consulta e recusa aceite antigo", async mudanca => {
    const p = criarProgramacao(1, "2026-12-01", "2026-12-03", [10]);
    p.equipe.integrantes[0].dataEntrada = "2026-12-02";
    const ambiente = criarAmbienteTeste([p]);
    const assinaturaRevisada = prepararRevisaoReagendamento([p], 1, "2026-12-03").assinatura;
    vi.mocked(ambiente.cache.cancelarConsulta).mockImplementationOnce(async () => {
      if (mudanca === "vinculo") {
        ambiente.cache.atualizarProgramacoes(1, () => [{
          ...p, equipe: { ...p.equipe, integrantes: [{ ...p.equipe.integrantes[0], dataEntrada: "2026-12-01" }] },
        }]);
      } else ambiente.cache.atualizarProgramacoes(1, () => [p, criarProgramacao(2, "2026-12-07", "2026-12-09", [10])]);
    });
    await expect(ambiente.coordenador.reagendar(1, "2026-12-03", { assinaturaRevisada })).rejects.toBeInstanceOf(ErroRevisaoReagendamento);
    expect(ambiente.servicos.reordenar).not.toHaveBeenCalled();
    expect(ambiente.lerCache()?.[0].dataInicio).toBe("2026-12-01");
    expect(ambiente.coordenador.lerEstado().fase).toBe("livre");
  });

  it("reconfere a guarda após a espera e cancela sem PUT ao perder permissão ou epoch", async () => {
    const ambiente = criarAmbienteTeste([criarProgramacao(1, "2026-12-01", "2026-12-03", [10])]);
    let permitido = true;
    vi.mocked(ambiente.cache.cancelarConsulta).mockImplementationOnce(async () => { permitido = false; });
    expect(await ambiente.coordenador.reagendar(1, "2026-12-03", { podeEnviar: () => permitido })).toBeNull();
    expect(ambiente.servicos.reordenar).not.toHaveBeenCalled();
    expect(ambiente.coordenador.lerEstado().fase).toBe("livre");
  });

  it("mudança de sessão durante a espera impede o envio do reagendamento", async () => {
    const ambiente = criarAmbienteTeste([criarProgramacao(1, "2026-12-01", "2026-12-03", [10])]);
    vi.mocked(ambiente.cache.cancelarConsulta).mockImplementationOnce(async () => { ambiente.mudarSessao(2); });
    expect(await ambiente.coordenador.reagendar(1, "2026-12-03")).toBeNull();
    expect(ambiente.servicos.reordenar).not.toHaveBeenCalled();
    expect(ambiente.coordenador.lerEstado()).toMatchObject({ sessao: 2, fase: "livre" });
  });

});
