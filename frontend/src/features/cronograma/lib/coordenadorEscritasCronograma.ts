import type {
  CriarProgramacaoPayload,
  Programacao,
  ReordenarProgramacaoResposta,
} from "@/shared/types/programacoes";
import type { AlteracaoEquipeTemporal, AvisoConflitoAgenda, EquipeTemporal } from "@/shared/types/equipeTemporal";
import { proximoDiaUtilCivil } from "@/shared/lib/datas/civil";
import {
  detectarConflitosProgramacoes,
  formatarAvisosConflitoApi,
  formatarResumoConflito,
  type ResumoObraConflito,
} from "@/shared/lib/conflitosCronograma";
import { prepararRevisaoReagendamento, ErroRevisaoReagendamento } from "./revisaoReagendamento";
import { statusHttp } from "@/shared/lib/sessaoOperacao";

export type FaseEscritaCronograma = "livre" | "salvando" | "sincronizando" | "recuperacao";

export type ChaveRelacionadaCronograma = "ocupacao" | "disponibilidade" | "obras";

export interface EstadoEscritasCronograma {
  readonly sessao: number;
  readonly fase: FaseEscritaCronograma;
  readonly aviso: string | null;
  readonly bloqueado: boolean;
  readonly emRecuperacao: boolean;
}

export interface CacheCronogramaAdapter {
  lerProgramacoes: (sessao: number) => Programacao[] | undefined;
  atualizarProgramacoes: (
    sessao: number,
    updater: (atual: Programacao[] | undefined) => Programacao[] | undefined,
  ) => void;
  cancelarConsulta: (sessao: number) => Promise<void>;
  buscarProgramacoesAutoritativas: (sessao: number) => Promise<Programacao[]>;
  invalidarRelacionadas: (chaves: readonly ChaveRelacionadaCronograma[]) => void;
  lerObrasResumo?: () => ReadonlyMap<number, ResumoObraConflito>;
}

export interface SessaoCronogramaAdapter {
  capturarSessao: () => number;
  sessaoVigente: (sessao: number) => boolean;
}

export interface ServicosCronogramaAdapter {
  reordenar: (
    id: number,
    novaDataInicio: string,
    sessao: number,
  ) => Promise<ReordenarProgramacaoResposta>;
  criar: (payload: CriarProgramacaoPayload, sessao: number) => Promise<Programacao>;
  alterarEquipe: (
    id: number,
    alteracao: AlteracaoEquipeTemporal,
    sessao: number,
  ) => Promise<EquipeTemporal>;
}

export interface FeedbackCronogramaAdapter {
  sucesso?: (msg: string) => void;
  info?: (msg: string) => void;
  aviso?: (titulo: string, descricao?: string) => void;
  erro?: (erro: unknown, fallback: string) => void;
}

export interface DependenciasCoordenadorEscritas {
  cache: CacheCronogramaAdapter;
  sessao: SessaoCronogramaAdapter;
  servicos: ServicosCronogramaAdapter;
  feedback?: FeedbackCronogramaAdapter;
}

export interface ConfirmacaoReagendamento {
  readonly assinaturaRevisada?: string;
  readonly podeEnviar?: () => boolean;
}

export interface CoordenadorEscritasCronograma {
  readonly lerEstado: () => EstadoEscritasCronograma;
  readonly assinar: (ouvinte: () => void) => () => void;
  readonly sincronizarSessao: () => void;
  readonly reagendar: (
    id: number,
    novaDataInicio: string,
    confirmacao?: ConfirmacaoReagendamento,
  ) => Promise<ReordenarProgramacaoResposta | null>;
  readonly programarObra: (
    payload: CriarProgramacaoPayload,
    preValidacao?: () => Promise<void>,
  ) => Promise<Programacao | null>;
  readonly alterarEquipe: (
    id: number,
    alteracao: AlteracaoEquipeTemporal,
  ) => Promise<boolean>;
  readonly reconciliar: () => Promise<boolean>;
}

interface IdentidadeOperacao {
  readonly sessao: number;
  readonly operacao: number;
}

interface SnapshotParticipante {
  readonly id: number;
  readonly dataInicioOriginal: string;
  readonly dataFimOriginal: string;
  readonly versaoConfirmadaCapturada: number;
  readonly dataInicioOtimista: string;
  readonly dataFimOtimista: string;
}

const AVISO_REAGENDAMENTO_INCERTO =
  "O reagendamento pode ter sido processado. Consulte novamente para conferir o estado atual.";
const AVISO_ALTERACAO_INCERTA =
  "Uma alteração pode ter sido processada. Consulte o cronograma para liberar novas escritas.";
const AVISO_RECONCILIACAO_FALHOU =
  "O salvamento foi enviado, mas não foi possível atualizar os dados. Consulte novamente.";

function criarEstado(
  sessao: number,
  fase: FaseEscritaCronograma,
  aviso: string | null,
): EstadoEscritasCronograma {
  return Object.freeze({
    sessao,
    fase,
    aviso,
    bloqueado: fase !== "livre",
    emRecuperacao: fase === "recuperacao",
  });
}

export function criarCoordenadorEscritasCronograma(
  deps: DependenciasCoordenadorEscritas,
): CoordenadorEscritasCronograma {
  const { cache, sessao: ambienteSessao, servicos, feedback } = deps;

  let contadorOperacao = 0;
  let contadorVersao = 0;
  let operacaoAtiva: number | null = null;
  let reconciliacaoEmVoo: { origem: IdentidadeOperacao; promessa: Promise<boolean> } | null = null;
  let avisoEquipePendente: {
    origem: IdentidadeOperacao;
    programacaoId: number;
    usuarioId: number;
    avisos: readonly AvisoConflitoAgenda[] | null | undefined;
  } | null = null;
  const versoesPorId = new Map<number, number>();
  const assinantes = new Set<() => void>();

  let estadoAtual: EstadoEscritasCronograma = criarEstado(
    ambienteSessao.capturarSessao(),
    "livre",
    null,
  );

  function notificar(): void {
    for (const ouvinte of assinantes) {
      ouvinte();
    }
  }

  function redefinirSessao(novaSessao: number, deveNotificar: boolean): void {
    operacaoAtiva = null;
    reconciliacaoEmVoo = null;
    avisoEquipePendente = null;
    versoesPorId.clear();
    estadoAtual = criarEstado(novaSessao, "livre", null);
    if (deveNotificar) {
      notificar();
    }
  }

  function obterSessaoSincronizada(deveNotificar = false): number {
    const sessaoReal = ambienteSessao.capturarSessao();
    if (sessaoReal !== estadoAtual.sessao) {
      redefinirSessao(sessaoReal, deveNotificar);
    }
    return estadoAtual.sessao;
  }

  function operacaoVigente(origem: IdentidadeOperacao): boolean {
    obterSessaoSincronizada(false);
    return (
      ambienteSessao.sessaoVigente(origem.sessao) &&
      estadoAtual.sessao === origem.sessao &&
      operacaoAtiva === origem.operacao
    );
  }

  function pertenceAoContexto(origem: IdentidadeOperacao): boolean {
    obterSessaoSincronizada(false);
    return (
      ambienteSessao.sessaoVigente(origem.sessao) &&
      estadoAtual.sessao === origem.sessao
    );
  }

  function reservar(): IdentidadeOperacao | null {
    const sessaoAtiva = obterSessaoSincronizada(true);
    if (!ambienteSessao.sessaoVigente(sessaoAtiva) || estadoAtual.fase !== "livre") {
      return null;
    }
    contadorOperacao += 1;
    operacaoAtiva = contadorOperacao;
    estadoAtual = criarEstado(sessaoAtiva, "salvando", null);
    notificar();
    return { sessao: sessaoAtiva, operacao: operacaoAtiva };
  }

  function mudarFase(
    origem: IdentidadeOperacao,
    fase: FaseEscritaCronograma,
    aviso?: string | null,
  ): void {
    if (!operacaoVigente(origem)) return;
    const proximoAviso = aviso === undefined ? estadoAtual.aviso : aviso;
    estadoAtual = criarEstado(origem.sessao, fase, proximoAviso);
    notificar();
  }

  function liberar(origem: IdentidadeOperacao, limparAviso = true): void {
    if (!operacaoVigente(origem)) return;
    avisoEquipePendente = null;
    operacaoAtiva = null;
    estadoAtual = criarEstado(
      origem.sessao,
      "livre",
      limparAviso ? null : estadoAtual.aviso,
    );
    notificar();
  }

  function versaoConfirmada(id: number): number {
    return versoesPorId.get(id) ?? 0;
  }

  function confirmarVersoes(origem: IdentidadeOperacao, ids: readonly number[]): void {
    if (!operacaoVigente(origem)) return;
    contadorVersao += 1;
    for (const id of ids) {
      versoesPorId.set(id, contadorVersao);
    }
  }

  async function reconciliarOperacao(
    origem: IdentidadeOperacao,
    opcoes?: {
      mensagemSucesso?: string;
      invalidar?: readonly ChaveRelacionadaCronograma[];
      avisoFallback?: string;
    },
  ): Promise<boolean> {
    if (!operacaoVigente(origem)) return false;

    if (
      reconciliacaoEmVoo &&
      reconciliacaoEmVoo.origem.sessao === origem.sessao &&
      reconciliacaoEmVoo.origem.operacao === origem.operacao
    ) {
      return reconciliacaoEmVoo.promessa;
    }

    mudarFase(origem, "sincronizando");

    const promessa = (async (): Promise<boolean> => {
      try {
        await cache.cancelarConsulta(origem.sessao);
        if (!operacaoVigente(origem)) return false;

        const dados = await cache.buscarProgramacoesAutoritativas(origem.sessao);
        if (!operacaoVigente(origem)) return false;

        if (Array.isArray(dados)) {
          const avisoEquipe = consumirAvisoEquipe(origem, dados);
          if (opcoes?.invalidar?.length) {
            cache.invalidarRelacionadas(opcoes.invalidar);
          }
          if (opcoes?.mensagemSucesso) {
            feedback?.info?.(opcoes.mensagemSucesso);
          }
          liberar(origem, true);
          if (avisoEquipe && pertenceAoContexto(origem)) feedback?.aviso?.('Conflito de agenda', avisoEquipe);
          return true;
        }

        mudarFase(
          origem,
          "recuperacao",
          estadoAtual.aviso ?? opcoes?.avisoFallback ?? AVISO_RECONCILIACAO_FALHOU,
        );
        return false;
      } catch {
        if (operacaoVigente(origem)) {
          mudarFase(
            origem,
            "recuperacao",
            estadoAtual.aviso ?? opcoes?.avisoFallback ?? AVISO_RECONCILIACAO_FALHOU,
          );
        }
        return false;
      } finally {
        if (
          reconciliacaoEmVoo &&
          reconciliacaoEmVoo.origem.sessao === origem.sessao &&
          reconciliacaoEmVoo.origem.operacao === origem.operacao
        ) {
          reconciliacaoEmVoo = null;
        }
      }
    })();

    reconciliacaoEmVoo = { origem, promessa };
    return promessa;
  }

  function consumirAvisoEquipe(origem: IdentidadeOperacao, programacoes: Programacao[]): string | undefined {
    const pendente = avisoEquipePendente;
    if (!pendente || pendente.origem.sessao !== origem.sessao || pendente.origem.operacao !== origem.operacao) return;
    avisoEquipePendente = null;
    if (pendente.avisos != null) {
      return pendente.avisos.length ? formatarAvisosConflitoApi(pendente.avisos, cache.lerObrasResumo?.()) : undefined;
    }
    const conflitos = detectarConflitosProgramacoes(programacoes, cache.lerObrasResumo?.())
      .porIntegranteNaProgramacao.get(`${pendente.programacaoId}:${pendente.usuarioId}`);
    return conflitos?.length ? formatarResumoConflito(conflitos) : undefined;
  }

  async function reagendar(
    id: number,
    novaDataInicio: string,
    confirmacao?: ConfirmacaoReagendamento,
  ): Promise<ReordenarProgramacaoResposta | null> {
    if (confirmacao?.podeEnviar?.() === false) return null;
    const origem = reservar();
    if (!origem) return null;

    await cache.cancelarConsulta(origem.sessao);
    if (!operacaoVigente(origem)) return null;
    if (confirmacao?.podeEnviar?.() === false) { liberar(origem, true); return null; }

    const cacheAtual = cache.lerProgramacoes(origem.sessao);
    if (!cacheAtual || !Array.isArray(cacheAtual)) {
      liberar(origem, true);
      throw new Error("Alocações não encontradas no cache.");
    }

    const alvo = cacheAtual.find((p) => p.id === id);
    if (!alvo) {
      liberar(origem, true);
      throw new Error("Alocação não encontrada no cronograma.");
    }

    if (!novaDataInicio) {
      liberar(origem, true);
      throw new Error("Nova data inicial não informada.");
    }

    let inicioNormalizado: string;
    try {
      inicioNormalizado = proximoDiaUtilCivil(novaDataInicio);
    } catch (erroNorm) {
      liberar(origem, true);
      throw erroNorm;
    }

    if (alvo.dataInicio === inicioNormalizado) {
      liberar(origem, true);
      return {
        id: alvo.id,
        novaDataInicio: alvo.dataInicio,
        novaDataFim: alvo.dataFim,
        programacoesAfetadas: [],
      };
    }

    let revisao: ReturnType<typeof prepararRevisaoReagendamento>;
    try {
      revisao = prepararRevisaoReagendamento(cacheAtual, id, inicioNormalizado);
    } catch (erroProj) {
      liberar(origem, true);
      throw erroProj;
    }

    const projecao = revisao.projecao;
    if ((revisao.exigeConfirmacao && !confirmacao?.assinaturaRevisada) ||
        (confirmacao?.assinaturaRevisada !== undefined && confirmacao.assinaturaRevisada !== revisao.assinatura)) {
      liberar(origem, true);
      throw new ErroRevisaoReagendamento();
    }

    if (
      projecao.alteradas.length === 1 &&
      projecao.afetadas.length === 0 &&
      projecao.principal.dataInicio === alvo.dataInicio
    ) {
      liberar(origem, true);
      return {
        id: alvo.id,
        novaDataInicio: alvo.dataInicio,
        novaDataFim: alvo.dataFim,
        programacoesAfetadas: [],
      };
    }

    const mapaSnapshots = new Map<number, SnapshotParticipante>();
    for (const alterado of projecao.alteradas) {
      const original = cacheAtual.find((p) => p.id === alterado.id);
      if (original) {
        mapaSnapshots.set(alterado.id, {
          id: alterado.id,
          dataInicioOriginal: original.dataInicio,
          dataFimOriginal: original.dataFim,
          versaoConfirmadaCapturada: versaoConfirmada(alterado.id),
          dataInicioOtimista: alterado.dataInicio,
          dataFimOtimista: alterado.dataFim,
        });
      }
    }

    const mapaOtimista = new Map(projecao.alteradas.map((a) => [a.id, a]));
    cache.atualizarProgramacoes(origem.sessao, (antigo) => {
      if (!antigo) return antigo;
      return antigo.map((item) => {
        const alterado = mapaOtimista.get(item.id);
        if (!alterado) return item;
        return {
          ...item,
          dataInicio: alterado.dataInicio,
          dataFim: alterado.dataFim,
        };
      });
    });

    let putIniciado = false;
    let resposta200: ReordenarProgramacaoResposta;

    try {
      if (!operacaoVigente(origem)) return null;
      putIniciado = true;
      resposta200 = await servicos.reordenar(id, inicioNormalizado, origem.sessao);
    } catch (erroPut) {
      if (!operacaoVigente(origem)) return null;

      const status = statusHttp(erroPut);
      const ehRecusaHttp =
        status === 400 || status === 403 || status === 404 || status === 409;

      if (ehRecusaHttp) {
        cache.atualizarProgramacoes(origem.sessao, (antigo) => {
          if (!antigo) return antigo;
          return antigo.map((item) => {
            const snap = mapaSnapshots.get(item.id);
            if (!snap) return item;
            if (versaoConfirmada(item.id) !== snap.versaoConfirmadaCapturada) {
              return item;
            }
            if (
              item.dataInicio === snap.dataInicioOtimista &&
              item.dataFim === snap.dataFimOtimista
            ) {
              return {
                ...item,
                dataInicio: snap.dataInicioOriginal,
                dataFim: snap.dataFimOriginal,
              };
            }
            return item;
          });
        });

        feedback?.erro?.(erroPut, "Erro ao reordenar alocação. Posição revertida.");

        if (status === 409) {
          await reconciliarOperacao(origem);
        } else {
          liberar(origem, true);
        }
        throw erroPut;
      }

      if (status === 401) {
        liberar(origem, true);
        throw erroPut;
      }

      if (putIniciado) {
        mudarFase(origem, "sincronizando", AVISO_REAGENDAMENTO_INCERTO);
        await reconciliarOperacao(origem, { avisoFallback: AVISO_REAGENDAMENTO_INCERTO });
        return null;
      }

      liberar(origem, true);
      throw erroPut;
    }

    if (!operacaoVigente(origem)) return null;

    const mapaNovasDatas = new Map<number, { dataInicio: string; dataFim: string }>();
    mapaNovasDatas.set(resposta200.id, {
      dataInicio: resposta200.novaDataInicio,
      dataFim: resposta200.novaDataFim,
    });
    for (const af of resposta200.programacoesAfetadas) {
      mapaNovasDatas.set(af.id, {
        dataInicio: af.novaDataInicio,
        dataFim: af.novaDataFim,
      });
    }

    cache.atualizarProgramacoes(origem.sessao, (antigo) => {
      if (!antigo) return antigo;
      return antigo.map((item) => {
        const novas = mapaNovasDatas.get(item.id);
        if (!novas) return item;
        const snap = mapaSnapshots.get(item.id);
        if (snap && versaoConfirmada(item.id) !== snap.versaoConfirmadaCapturada) {
          return item;
        }
        return {
          ...item,
          dataInicio: novas.dataInicio,
          dataFim: novas.dataFim,
        };
      });
    });

    cache.invalidarRelacionadas(["ocupacao", "disponibilidade"]);
    confirmarVersoes(origem, [
      resposta200.id,
      ...resposta200.programacoesAfetadas.map((a) => a.id),
    ]);

    const totalAfetadas = resposta200.programacoesAfetadas?.length || 0;
    const mensagemSucesso =
      totalAfetadas > 0
        ? `Cronograma atualizado. ${totalAfetadas} alocação(ões) subsequente(s) ajustada(s) automaticamente.`
        : "Alocação reagendada com sucesso";

    const sincSucesso = await reconciliarOperacao(origem, { mensagemSucesso });
    if (sincSucesso && pertenceAoContexto(origem)) {
      if (resposta200.avisosConflito?.length) {
        feedback?.aviso?.(
          "Conflito de agenda",
          formatarAvisosConflitoApi(resposta200.avisosConflito, cache.lerObrasResumo?.()),
        );
      } else {
        const reconciliadas = cache.lerProgramacoes(origem.sessao);
        if (reconciliadas?.length) {
          const mapa = detectarConflitosProgramacoes(reconciliadas, cache.lerObrasResumo?.());
          const idsAlvo = [
            resposta200.id,
            ...resposta200.programacoesAfetadas.map((a) => a.id),
          ];
          const conflitosAlvo = idsAlvo.flatMap((alvoId) => mapa.porProgramacao.get(alvoId) ?? []);
          if (conflitosAlvo.length > 0) {
            feedback?.aviso?.("Conflito de agenda", formatarResumoConflito(conflitosAlvo));
          }
        }
      }
      return resposta200;
    }
    return null;
  }

  async function programarObra(
    payload: CriarProgramacaoPayload,
    preValidacao?: () => Promise<void>,
  ): Promise<Programacao | null> {
    const origem = reservar();
    if (!origem) return null;

    let enviou = false;
    let confirmouCriacao = false;

    try {
      if (preValidacao) {
        await preValidacao();
      }
      if (!operacaoVigente(origem)) return null;

      enviou = true;
      const criada = await servicos.criar(payload, origem.sessao);
      confirmouCriacao = true;
      if (!operacaoVigente(origem)) return null;

      const sincOk = await reconciliarOperacao(origem, {
        invalidar: ["ocupacao", "disponibilidade", "obras"],
        avisoFallback: AVISO_ALTERACAO_INCERTA,
      });
      if (sincOk) {
        feedback?.sucesso?.("Alocação criada com sucesso no cronograma!");
        return criada;
      }
      throw new Error(AVISO_ALTERACAO_INCERTA);
    } catch (erro) {
      if (!operacaoVigente(origem)) return null;
      const status = statusHttp(erro);
      const incerto =
        confirmouCriacao || (enviou && (status === undefined || status >= 500));
      if (incerto) {
        mudarFase(origem, "recuperacao", AVISO_ALTERACAO_INCERTA);
      } else {
        liberar(origem, true);
      }
      throw erro;
    }
  }

  async function alterarEquipe(
    id: number,
    alteracao: AlteracaoEquipeTemporal,
  ): Promise<boolean> {
    const origem = reservar();
    if (!origem) return false;

    let confirmouEscrita = false;

    try {
      const resposta = await servicos.alterarEquipe(id, alteracao, origem.sessao);
      confirmouEscrita = true;
      if (!operacaoVigente(origem)) return false;
      if (alteracao.tipo === 'incluir' || alteracao.tipo === 'datas') {
        avisoEquipePendente = { origem, programacaoId: id, usuarioId: alteracao.usuarioId, avisos: resposta.avisosConflito };
      }

      const sincOk = await reconciliarOperacao(origem, {
        invalidar: ["ocupacao", "disponibilidade", "obras"],
        avisoFallback: AVISO_ALTERACAO_INCERTA,
      });
      if (!sincOk) {
        throw new Error(AVISO_ALTERACAO_INCERTA);
      }
      return true;
    } catch (erro) {
      if (!operacaoVigente(origem)) return false;
      const status = statusHttp(erro);
      const incerto =
        confirmouEscrita || status === undefined || status >= 500;
      if (incerto) {
        mudarFase(origem, "recuperacao", AVISO_ALTERACAO_INCERTA);
      } else {
        liberar(origem, true);
        cache.invalidarRelacionadas(["ocupacao", "disponibilidade"]);
      }
      throw erro;
    }
  }

  async function reconciliar(): Promise<boolean> {
    const sessaoAtual = obterSessaoSincronizada(true);
    if (operacaoAtiva === null || !ambienteSessao.sessaoVigente(sessaoAtual)) {
      return false;
    }
    if (
      reconciliacaoEmVoo &&
      reconciliacaoEmVoo.origem.sessao === sessaoAtual &&
      reconciliacaoEmVoo.origem.operacao === operacaoAtiva
    ) {
      return reconciliacaoEmVoo.promessa;
    }
    if (estadoAtual.fase !== "recuperacao") {
      return false;
    }
    const origem: IdentidadeOperacao = {
      sessao: sessaoAtual,
      operacao: operacaoAtiva,
    };
    return reconciliarOperacao(origem, {
      invalidar: ["ocupacao", "disponibilidade", "obras"],
    });
  }

  return {
    lerEstado: () => {
      obterSessaoSincronizada(false);
      return estadoAtual;
    },
    assinar: (ouvinte) => {
      assinantes.add(ouvinte);
      return () => {
        assinantes.delete(ouvinte);
      };
    },
    sincronizarSessao: () => {
      obterSessaoSincronizada(true);
    },
    reagendar,
    programarObra,
    alterarEquipe,
    reconciliar,
  };
}
