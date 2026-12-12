import { cadastrarObraCenario, detalheCenario, editarDetalheCenario, registrarDatasReais } from "../dados/detalhes";
import { resolverUsuarioAutenticadoMock } from "../core/auth";
import type MockAdapter from "axios-mock-adapter";
import { extrairQueryParams, extrairDados } from "../core/http";
import { obterObrasArmazenadas, obterPaginaObrasArmazenadas, atualizarStatusObraArmazenada } from "../dados/obras";
import type { StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";
import { COLUNAS_KANBAN } from "@/shared/constants/kanbanStatus";
import { adicionarHistoricoArmazenado } from "../dados/registros";
import type { EditarObraPayload } from "@/shared/types/obras";
import { obterProgramacoesArmazenadas } from "../dados/programacoes";
import { excluirObraArmazenada } from "../dados/operacoesObras";

export function registrarObras(mock: MockAdapter): void {
  // --- ROTAS DE OBRAS ---
  
  // GET /obras — Rota #12 (Admin, Engenharia e Financeiro. Instalador: 403)
  mock.onGet(/\/obras\/?(\?.*)?$/).reply((config) => {
    const auth = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (auth && auth.perfil.nomePerfil === "InstaladorCampo") {
      return [403, { error: { code: "ACCESS_DENIED", message: "Instalador não possui acesso à lista geral de obras." } }];
    }

    const params = extrairQueryParams(config);
  
    const page = params.page === undefined ? 1 : Number(params.page);
    const pageSize = params.pageSize === undefined ? 200 : Number(params.pageSize);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1) {
      return [400, { error: { code: 'INVALID_PARAMETER', message: 'Página e tamanho devem ser inteiros positivos.' } }];
    }
  
    return [
      200,
      {
        page,
        pageSize,
        ...obterPaginaObrasArmazenadas(page, pageSize, params.status, params.clienteNome),
      },
    ];
  });
  
  // POST /obras — Rota #13 (Admin e Engenharia)
  mock.onPost(/\/obras\/?(\?.*)?$/).reply(config => {
    const operador = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!operador) return [401];
    if (!["Administrador", "Engenharia"].includes(operador.perfil.nomePerfil)) {
      return [403, { error: { code: "ACCESS_DENIED", message: "Você não possui permissão para cadastrar obras." } }];
    }
    try {
      const detalhe = cadastrarObraCenario(extrairDados<unknown>(config.data), operador);
      return [201, { id: detalhe.id, status: detalhe.status, clienteId: detalhe.cliente.id, categoria: detalhe.categoria, quantidadePaineis: detalhe.quantidadePaineis, quantidadeInversores: detalhe.quantidadeInversores, endereco: detalhe.endereco, descricao: detalhe.descricao, dataInicioEstimada: detalhe.dataInicioEstimada, dataFimEstimada: detalhe.dataFimEstimada, prazoContratualDias: detalhe.pagamento.prazoContratualDias, criadoEm: new Date().toISOString() }];
    } catch (erro) {
      return [400, { error: { code: "INVALID_BODY", message: erro instanceof Error ? erro.message : "Confira os dados da obra." } }];
    }
  });

  // PATCH /obras/:id/status — Rota #17 (Admin e Engenharia)
  mock.onPatch(/\/obras\/\d+\/status\/?(\?.*)?$/).reply((config) => {
    try {
      const operador = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
      if (!operador) return [401];
      if (!["Administrador", "Engenharia"].includes(operador.perfil.nomePerfil)) {
        return [403, { error: { code: "ACCESS_DENIED", message: "Você não possui permissão para mover cartões no Kanban." } }];
      }

      const match = config.url?.match(/\/obras\/(\d+)\/status/);
      const id = match ? Number(match[1]) : 0;
      const { statusNovo, subStatusPosObra, observacao } = extrairDados<{
        statusNovo?: StatusObra;
        subStatusPosObra?: SubStatusPosObra | null;
        observacao?: string;
      }>(config.data);
  
      if (!statusNovo || !COLUNAS_KANBAN.some((c) => c.id === statusNovo)) {
        return [400, { error: { code: "MISSING_STATUS", message: "Novo status inválido ou não informado" } }];
      }
      if (subStatusPosObra != null && subStatusPosObra !== "Assistencia" && subStatusPosObra !== "AssistenciaConcluida") {
        return [400, { error: { code: "INVALID_SUBSTATUS", message: "Sub-status pós-obra inválido" } }];
      }
  
      const obrasAntes = obterObrasArmazenadas();
      const obraAntes = obrasAntes.find((o) => Number(o.id) === id);
  
      if (!obraAntes) {
        return [404, { error: { code: "OBRA_NOT_FOUND", message: `Obra ${id} não encontrada` } }];
      }
  
      const statusAnterior = obraAntes.status;
      const subStatusEfetivo: SubStatusPosObra | null = statusNovo === "Concluido" ? (subStatusPosObra ?? null) : null;
      const apenasSubStatus = statusAnterior === "Concluido" && statusNovo === "Concluido";
      const transicaoParaConclusao = statusAnterior !== "Concluido" && statusNovo === "Concluido";
  
      const obraAtualizada = atualizarStatusObraArmazenada(id, statusNovo, operador.nome, subStatusEfetivo);
      registrarDatasReais(id, statusNovo, subStatusEfetivo);
  
      if (!obraAtualizada) {
        return [404, { error: { code: "OBRA_NOT_FOUND", message: `Obra ${id} não encontrada` } }];
      }
  
      if (apenasSubStatus) {
        const rotuloSubStatus = subStatusEfetivo === "Assistencia"
          ? "Assistência Técnica"
          : subStatusEfetivo === "AssistenciaConcluida"
          ? "Assistência Técnica Concluída"
          : "Concluído";
        adicionarHistoricoArmazenado(
          id,
          null,
          null,
          observacao || `Pós-obra atualizado para ${rotuloSubStatus}.`,
          { id: operador.id, nome: operador.nome },
          "MudancaSubStatus"
        );
      } else {
        adicionarHistoricoArmazenado(
          id,
          statusAnterior,
          statusNovo,
          observacao || `Status alterado de ${statusAnterior} para ${statusNovo}.`,
          { id: operador.id, nome: operador.nome }
        );
      }
  
      return [
        200,
        {
          id,
          statusAnterior,
          statusNovo,
          subStatusPosObra: subStatusEfetivo,
          dataAlteracao: new Date().toISOString(),
          emailNotificacaoEnviado: transicaoParaConclusao,
        },
      ];
    } catch {
      return [400, { error: { code: "INVALID_BODY", message: "Erro ao processar movimentação de status" } }];
    }
  });
  
  // GET /obras/:id — Rota #14
  mock.onGet(/\/obras\/\d+\/?(\?.*)?$/).reply(config => {
    const id = Number(config.url?.match(/\/obras\/(\d+)/)?.[1]);
    const detalhe = detalheCenario(id);
    return detalhe ? [200, detalhe] : [404, { error: { code: "OBRA_NOT_FOUND", message: "Obra não encontrada." } }];
  });

  // PUT /obras/:id — Rota #15 (Admin e Engenharia)
  mock.onPut(/\/obras\/\d+\/?$/).reply(config => {
    const operador = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!operador) return [401];
    if (!["Administrador", "Engenharia"].includes(operador.perfil.nomePerfil)) {
      return [403, { error: { code: "ACCESS_DENIED", message: "Você não possui permissão para editar obras." } }];
    }
    const id = Number(config.url?.match(/\/obras\/(\d+)/)?.[1]);
    try {
      const detalhe = editarDetalheCenario(id, extrairDados<EditarObraPayload>(config.data));
      return detalhe ? [200, detalhe] : [404, { error: { code: "OBRA_NOT_FOUND", message: "Obra não encontrada." } }];
    } catch { return [400, { error: { code: "INVALID_BODY", message: "Confira os dados da obra." } }]; }
  });
}

export function registrarExclusaoObra(mock: MockAdapter): void {
  // DELETE /obras/:id — Rota #16 (Admin e Engenharia)
  mock.onDelete(/\/obras\/\d+\/?(\?.*)?$/).reply((config) => {
    const operador = resolverUsuarioAutenticadoMock(config.headers?.Authorization);
    if (!operador) return [401];
    if (!["Administrador", "Engenharia"].includes(operador.perfil.nomePerfil)) {
      return [403, { error: { code: "ACCESS_DENIED", message: "Você não possui permissão para excluir obras." } }];
    }

    const match = config.url?.match(/\/obras\/(\d+)/);
    const id = match ? Number(match[1]) : NaN;
    if (isNaN(id)) {
      return [400, { error: { code: "INVALID_PARAMETER", message: "ID de obra inválido" } }];
    }
  
    const obras = obterObrasArmazenadas();
    const obra = obras.find((o) => Number(o.id) === id);
    if (!obra) {
      return [404, { error: { code: "OBRA_NOT_FOUND", message: `Obra ${id} não encontrada` } }];
    }
  
    // Regra de Negócio: Obra em execução não pode ser apagada
    if (obra.status === "EmAndamento") {
      return [
        400,
        {
          error: {
            code: "OBRA_EM_EXECUCAO",
            message: "Obras com status Em Andamento não podem ser apagadas.",
          },
        },
      ];
    }
  
    // Regra de Negócio: Obra com alocação no Gantt não pode ser apagada
    const programacoes = obterProgramacoesArmazenadas();
    const temAlocacao = programacoes.some((p) => Number(p.obraId) === id);
    if (temAlocacao) {
      return [
        400,
        {
          error: {
            code: "OBRA_ALOCADA",
            message: "Esta obra possui equipe e cronograma agendado no Gantt. É necessário desalocá-la antes da exclusão.",
          },
        },
      ];
    }
  
    const sucesso = excluirObraArmazenada(id);
    if (!sucesso) {
      return [404, { error: { code: "OBRA_NOT_FOUND", message: "Erro ao excluir obra mockada" } }];
    }
  
    return [204];
  });
}
