import { useComentariosKanban } from '@/features/kanban/hooks/useComentariosKanban';
import type { TipoComentario } from '@/features/kanban/types/comentarios';
import { lazy, Suspense, useMemo, useCallback, useState, useSyncExternalStore } from "react";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { carregarPaginaEquipes } from './carregarCronograma';
import KanbanPage from "@/features/kanban/pages/Kanban";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";

import { AcoesInstalacao } from "./AcoesInstalacao";
import type { RenderizarAcoesObra } from "@/shared/types/acoesObra";
import { useExcluirObra } from "@/features/obras/hooks/useExcluirObra";
import { useProgramacoes } from "@/features/cronograma/hooks/useProgramacoes";
import {
  useObraDetalhe,
  useHistoricoObra,
  useEditarObra,
} from "@/features/obras/hooks/useObraDetalhe";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import {
  podeAlterarStatusEmEdicaoCadastral,
  podeGerenciarCadastroMaterial,
} from "@/shared/constants/statusLogistico";
import { useMateriais } from "@/features/materiais/hooks/useMateriais";
import { useCatalogoOperacionalObras } from "./hooks/useCatalogoOperacionalObras";
import { usePreCarregarGaveta } from "./hooks/usePreCarregarGaveta";
import { useMateriaisKanban } from "./hooks/useMateriaisKanban";
import { PainelMateriaisObra } from "@/features/materiais/components/PainelMateriaisObra";
import { PainelEquipeTemporal } from "@/features/cronograma/components/PainelEquipeTemporal";
import KanbanTaskDrawer from "@/features/kanban/components/KanbanTaskDrawer";
import { calcularStatusGargalo } from "@/features/kanban/components/kanbanUtils";
import { useHojeOperacional } from "@/shared/hooks/useHojeOperacional";
import type {
  DrawerKanbanSlotProps,
  ObraDetalheKanban,
  HistoricoItemKanban,
  ComentarioItemKanban,
  EditarObraKanbanPayload,
  EquipeAlocadaResumo,
} from "@/features/kanban/types/gavetaKanban";
import type { ObraGanttResumo } from "@/features/cronograma/types/visaoCronograma";
import type { ObraKanbanCard } from "@/features/kanban/types/kanban";

const EquipesPage = lazy(carregarPaginaEquipes);

const renderizarAcoesInstalacao: RenderizarAcoesObra = (obraId) => (
  <AcoesInstalacao obraId={obraId} />
);
const renderizarAcoesGavetaKanban: RenderizarAcoesObra = obraId => <AcoesInstalacao obraId={obraId} somenteIcone />;

function KanbanDrawerConcreto({
  card,
  obras,
  isOpen,
  onClose,
  onMoverCard,
  renderizarAcoesObra,
}: DrawerKanbanSlotProps & { obras: ObraKanbanCard[] }) {
  const hojeCivil = useHojeOperacional();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const cardEfetivo = useMemo(() => {
    if (!card) return null;
    return obras.find((o) => Number(o.id) === Number(card.id)) ?? card;
  }, [card, obras]);

  const obraId = cardEfetivo?.id ? Number(cardEfetivo.id) : 0;
  const isAtivo = isOpen && obraId > 0;
  const idConsulta = isAtivo ? obraId : 0;

  const { data: detalhe, isLoading: loadingDetalhe, isError: erroDetalhe } = useObraDetalhe(idConsulta);
  const { data: historico, isLoading: loadingHistorico } = useHistoricoObra(idConsulta);
  const { consulta: consultaComentarios, mutacao: alterarComentario } = useComentariosKanban(idConsulta);
  const { data: comentarios, isLoading: loadingComentarios } = consultaComentarios;
  const { data: programacoes } = useProgramacoes();

  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeGerenciarMateriais = podeGerenciarCadastroMaterial(perfil);
  const podeAlterarStatusDrawer = podeAlterarStatusEmEdicaoCadastral(perfil);
  const { data: materiaisDrawer, isError: erroMateriaisDrawer } = useMateriais(idConsulta);
  const statusMaterial = useMemo(() => erroMateriaisDrawer ? undefined : calcularStatusGargalo(materiaisDrawer), [materiaisDrawer, erroMateriaisDrawer]);

  const editarObraMutacao = useEditarObra();
  const excluirObraMutacao = useExcluirObra();

  const alocacao = useMemo(() => {
    if (!obraId || !programacoes) return null;
    return programacoes.find((p) => Number(p.obraId) === obraId) || null;
  }, [obraId, programacoes]);

  const equipeAlocada: EquipeAlocadaResumo | null = useMemo(() => {
    if (!alocacao?.equipe) return null;
    const integrantes = alocacao.equipe.integrantes;
    const pessoasPrevistas = alocacao.equipe.pessoasPrevistas;
    const pessoasAlocadas = alocacao.equipe.pessoasAlocadas ?? integrantes.length;
    const pessoasFaltantes =
      alocacao.equipe.pessoasFaltantes ?? Math.max(0, pessoasPrevistas - pessoasAlocadas);
    return {
      id: alocacao.id,
      nome: `${pessoasAlocadas}/${pessoasPrevistas} pessoas vinculadas`,
      pessoasPrevistas,
      pessoasAlocadas,
      pessoasFaltantes,
      dataInicio: alocacao.dataInicio,
      dataFim: alocacao.dataFim,
      integrantes,
    };
  }, [alocacao]);

  const temAlocacaoAtiva = useMemo(() => {
    if (!obraId || !programacoes) return false;

    return programacoes.some((p) => {
      if (Number(p.obraId) !== obraId) return false;
      const fimStr = p.dataFim ?? "";
      return fimStr >= hojeCivil;
    });
  }, [obraId, programacoes, hojeCivil]);

  const detalheMapeado: ObraDetalheKanban | undefined = useMemo(() => {
    if (!detalhe) return undefined;
    return {
      id: detalhe.id,
      status: detalhe.status,
      subStatusPosObra: detalhe.subStatusPosObra ?? null,
      clienteNome: detalhe.cliente?.nome ?? cardEfetivo?.clienteNome,
      dataInicioEstimada: detalhe.dataInicioEstimada,
      dataFimEstimada: detalhe.dataFimEstimada ?? cardEfetivo?.dataFimEstimada ?? "",
      dataInicioReal: detalhe.dataInicioReal,
      dataFimReal: detalhe.dataFimReal,
      endereco: detalhe.endereco !== undefined ? detalhe.endereco : cardEfetivo?.endereco,
      quantidadePaineis: detalhe.quantidadePaineis !== undefined ? detalhe.quantidadePaineis : cardEfetivo?.quantidadePaineis,
      quantidadeInversores: detalhe.quantidadeInversores,
      valorTotal: detalhe.valorObra,
      categoria: detalhe.categoria !== undefined ? detalhe.categoria : cardEfetivo?.categoria,
      observacoes: detalhe.descricao ?? cardEfetivo?.observacoes ?? "",
      descricao: detalhe.descricao,
    };
  }, [detalhe, cardEfetivo]);

  const historicoMapeado: HistoricoItemKanban[] = useMemo(() => {
    if (!historico) return [];
    return historico.map((h) => ({
      id: h.id,
      dataAlteracao: h.dataAlteracao,
      usuarioNome: h.usuario?.nome || "Sistema",
      tipoAcao: h.tipoAcao,
      statusAnterior: h.statusAnterior,
      statusNovo: h.statusNovo,
      observacao: h.observacao,
    }));
  }, [historico]);

  const comentariosMapeados: ComentarioItemKanban[] = useMemo(() => {
    if (!comentarios) return [];
    return comentarios.map((c) => ({
      id: c.id,
      dataHora: c.dataRegistro,
      usuarioNome: c.usuario?.nome || "Colaborador",
      texto: c.descricao,
      tipo: c.tipo,
    }));
  }, [comentarios]);

  const handleSalvarObra = useCallback(
    async (id: number, payload: EditarObraKanbanPayload) => {
      await editarObraMutacao.mutateAsync({
        id,
        payload: {
          endereco: payload.endereco,
          quantidadePaineis: payload.quantidadePaineis,
          quantidadeInversores: payload.quantidadeInversores,
          dataFimEstimada: payload.dataFimEstimada,
          descricao: payload.descricao,
        },
      });
    },
    [editarObraMutacao]
  );

  const handleAdicionarComentario = useCallback(
    async (_id: number, texto: string, tipo: TipoComentario = "Cartao") => {
      await alterarComentario.mutateAsync({ acao: "criar", descricao: texto, tipo });
    },
    [alterarComentario]
  );

  const handleExcluirObra = useCallback(
    async (id: number) => {
      await excluirObraMutacao.mutateAsync(id);
    },
    [excluirObraMutacao]
  );

  const renderAbaMateriais = useCallback(
    (idObra: number) => (
      <PainelMateriaisObra
        key={idObra}
        obraId={idObra}
        somenteLeitura={!podeGerenciarMateriais}
        podeAlterarStatus={podeAlterarStatusDrawer}
      />
    ),
    [podeGerenciarMateriais, podeAlterarStatusDrawer]
  );

  const obrasResumoConflito = useMemo(
    () =>
      new Map(
        obras.map((o) => [
          Number(o.id),
          { nome: o.clienteNome || o.nome, status: o.status },
        ]),
      ),
    [obras],
  );

  const renderSecaoEquipe = useCallback(
    (canEdit: boolean) => (
      <PainelEquipeTemporal
        key={`${sessao}-${alocacao?.id ?? "sem-prog"}`}
        programacao={alocacao}
        canEdit={canEdit}
        variante="kanban"
        programacoes={programacoes}
        obrasPorId={obrasResumoConflito}
      />
    ),
    [sessao, alocacao, programacoes, obrasResumoConflito]
  );

  const focoRetorno = useCallback(() => {
    if (obraId > 0) {
      window.dispatchEvent(new CustomEvent('kanban:focarobra', { detail: obraId }));
      const cardEl = document.querySelector<HTMLElement>(`[data-card-id="${obraId}"]`);
      if (cardEl && cardEl.isConnected) return cardEl;
    }
    return document.querySelector<HTMLElement>("[data-kanban-board]") || null;
  }, [obraId]);

  return (
    <KanbanTaskDrawer
      card={cardEfetivo}
      isOpen={isOpen}
      onClose={onClose}
      onMoverCard={onMoverCard}
      renderizarAcoesObra={renderizarAcoesObra}
      detalheObra={detalheMapeado}
      carregandoDetalhe={loadingDetalhe}
      erroDetalhe={erroDetalhe}
      equipeAlocada={equipeAlocada}
      temAlocacaoAtiva={temAlocacaoAtiva}
      historico={historicoMapeado}
      carregandoHistorico={loadingHistorico}
      comentarios={comentariosMapeados}
      carregandoComentarios={loadingComentarios}
      onSalvarObra={handleSalvarObra}
      isSalvandoObra={editarObraMutacao.isPending}
      onExcluirObra={handleExcluirObra}
      isExcluindoObra={excluirObraMutacao.isPending}
      onAdicionarComentario={handleAdicionarComentario}
      isEnviandoComentario={alterarComentario.isPending}
      onEditarComentario={async (id, texto) => { await alterarComentario.mutateAsync({ acao: "editar", id, descricao: texto }); }}
      onExcluirComentario={async id => { await alterarComentario.mutateAsync({ acao: "excluir", id }); }}
      erroComentarios={consultaComentarios.error}
      onRecarregarComentarios={() => { void consultaComentarios.refetch(); }}
      focoRetorno={focoRetorno}
      totalMateriais={materiaisDrawer?.length ?? 0}
      statusMaterial={statusMaterial}
      renderAbaMateriais={renderAbaMateriais}
      renderSecaoEquipe={renderSecaoEquipe}
    />
  );
}

export function Kanban() {
  const prepararGaveta = usePreCarregarGaveta();
  const hojeCivil = useHojeOperacional();
  const { data: obrasData, isLoading: loadingObras, isError: erroObras, refetch: refetchObras, progresso, isFetching } = useCatalogoOperacionalObras("kanban");
  const { data: programacoes } = useProgramacoes();
  const excluirObraMutacao = useExcluirObra();

  const obras: ObraKanbanCard[] = useMemo(() => {
    if (!obrasData?.itens) return [];
    return obrasData.itens.map((o) => ({
      id: o.id,
      clienteNome: o.clienteNome,
      categoria: o.categoria,
      status: o.status,
      subStatusPosObra: o.subStatusPosObra ?? null,
      dataFimEstimada: o.dataFimEstimada,
      dataFimReal: o.dataFimReal,
      nome: o.nome,
      cidade: o.cidade,
      uf: o.uf,
      progressoGeral: o.progressoGeral,
      valorTotal: o.valorTotal,
      quantidadePaineis: o.quantidadePaineis,
      endereco: o.endereco,
      observacoes: o.observacoes,
      atualizadoPor: o.atualizadoPor,
      prazoContratualDias: o.prazoContratualDias,
    }));
  }, [obrasData]);

  const [visiveis, setVisiveis] = useState<number[]>([]);
  const [candidatosMateriais, setCandidatosMateriais] = useState<number[] | null>(null);
  const idsAtuais = useMemo(() => new Set(obras.map(o => o.id)), [obras]);
  const visiveisAtuais = useMemo(() => visiveis.filter(id => idsAtuais.has(id)), [visiveis, idsAtuais]);
  const candidatosAtuais = useMemo(() => candidatosMateriais?.filter(id => idsAtuais.has(id)) ?? null, [candidatosMateriais, idsAtuais]);
  const { mapaMateriais, resumo, erroMateriais, pendentes, tentarNovamente } = useMateriaisKanban(visiveisAtuais, candidatosAtuais);
  const alocacoesAtivasSet = useMemo(() => {
    if (!programacoes) return new Set<number>();

    const set = new Set<number>();
    for (const p of programacoes) {
      if (!p.obraId) continue;
      const fimStr = p.dataFim ?? "";
      if (fimStr >= hojeCivil) {
        set.add(Number(p.obraId));
      }
    }
    return set;
  }, [programacoes, hojeCivil]);

  const handleExcluirObra = useCallback(
    async (obraId: number) => {
      await excluirObraMutacao.mutateAsync(obraId);
    },
    [excluirObraMutacao]
  );

  const renderDrawer = useCallback(
    (props: DrawerKanbanSlotProps) => <KanbanDrawerConcreto {...props} obras={obras} />,
    [obras]
  );

  return (
    <KanbanPage
        onIntencaoAbrirObra={prepararGaveta}
      obras={obras}
      onObraIdsVisiveisChange={setVisiveis} onCandidatosMateriaisChange={setCandidatosMateriais}
      resumoMateriais={resumo} materiaisPendentes={candidatosMateriais ? pendentes : 0} progressoObras={progresso} atualizandoObras={isFetching}
      carregandoObras={loadingObras}
      erroObras={erroObras}
      onRecarregarObras={() => void refetchObras()}
      mapaMateriais={mapaMateriais}
      erroMateriais={erroMateriais}
      onRecarregarMateriais={tentarNovamente}
      alocacoesAtivasSet={alocacoesAtivasSet}
      onExcluirObra={handleExcluirObra}
      renderDrawer={renderDrawer}
      renderizarAcoesObra={renderizarAcoesGavetaKanban}
    />
  );
}

export function Equipes() {
  const catalogo = useCatalogoOperacionalObras("cronograma");
  const { data: obrasData, isLoading: loadingObras } = catalogo;

  const obras: ObraGanttResumo[] | undefined = useMemo(() => {
    if (!obrasData?.itens) return undefined;
    return obrasData.itens.map((o) => ({
      id: o.id,
      clienteNome: o.clienteNome,
      categoria: o.categoria,
      status: o.status,
      subStatusPosObra: o.subStatusPosObra ?? null,
      atualizadoPor: o.atualizadoPor,
      quantidadePaineis: o.quantidadePaineis,
      dataFimEstimada: o.dataFimEstimada,
    }));
  }, [obrasData]);

  return (
    <Suspense fallback={<FeedbackLoading mensagem="Carregando cronograma..." />}><EquipesPage
      renderizarAcoesObra={renderizarAcoesInstalacao}
      obras={obras}
      carregandoObras={loadingObras}
      erroObras={catalogo.error}
      aoRecarregarObras={() => { void catalogo.refetch(); }}
      sincronizandoObras={catalogo.isFetching}
      podeUsarCatalogo={catalogo.podeUsar}
    /></Suspense>
  );
}
