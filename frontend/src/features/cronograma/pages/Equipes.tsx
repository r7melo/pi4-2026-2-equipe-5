import { dataCivilParaGantt } from "../lib/datasGantt";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useIsMutating } from '@tanstack/react-query';
import { Plus, Share2 } from 'lucide-react';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import FeedbackLoading from '@/shared/components/feedback/FeedbackLoading';
import FeedbackErro from '@/shared/components/feedback/FeedbackErro';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { SearchInput } from '@/shared/components/ui/SearchInput';
import { TooltipTexto } from '@/shared/components/ui/TooltipTexto';
import { useModoDisplay } from '@/shared/contexts/ModoDisplayContext';
import { BotaoModoDisplay } from '@/shared/components/display/BotaoModoDisplay';
import { podeVerModo } from '@/shared/lib/podeVerModo';
import { capturarSessaoOperacional, sessaoOperacionalVigente } from '@/shared/lib/sessaoOperacao';
import { temVinculosParciais } from '@/shared/lib/equipeTemporal';
import { obraAptaParaProgramar } from '@/shared/lib/programacaoObra';
import { useSessaoCronograma } from '../hooks/useEquipeTemporal';
import { useProgramacoes, useReordenarProgramacao } from '../hooks/useProgramacoes';
import { useGanttStore } from '../stores/useGanttStore';
import { useGanttFiltros } from '../hooks/useGanttFiltros';
import { useEquipesOverlays } from '../hooks/useEquipesOverlays';
import { ErroRevisaoReagendamento } from '../lib/revisaoReagendamento';
import { useProjecaoCronograma } from '../hooks/useProjecaoCronograma';
import { useHojeOperacional } from "@/shared/hooks/useHojeOperacional";
import { criarArmazenamentoEstadoVisual } from '../lib/estadoVisualGantt';
import { GanttDhtmlxWrapper } from '../components/GanttDhtmlxWrapper';
import { GanttToolbar } from '../components/GanttToolbar';
import { GanttFilterDrawer } from '../components/GanttFilterDrawer';
import { GanttCompartilharModal } from '../components/GanttCompartilharModal';
import { GanttConflitosModal } from '../components/GanttConflitosModal';
import { ProgramarObraModal } from '../components/ProgramarObraModal';
import { ProgramacaoDrawer } from '../components/ProgramacaoDrawer';
import { OcupacaoInstaladores } from '../components/OcupacaoInstaladores';
import type { ObraGanttResumo, MapaHomologacoesGantt } from '../types/visaoCronograma';
import '../components/gantt.css';
import '../components/cronograma-ui.css';

export interface EquipesProps {
  renderizarAcoesObra?: (obraId: number) => ReactNode;
  obras?: ObraGanttResumo[]; carregandoObras?: boolean; mapaHomologacoes?: MapaHomologacoesGantt;
  erroObras?: Error | null; aoRecarregarObras?: () => void; sincronizandoObras?: boolean;
  podeUsarCatalogo?: (obraId?: number) => boolean;
}
export default function Equipes({ obras, carregandoObras = false, mapaHomologacoes, renderizarAcoesObra, erroObras, aoRecarregarObras, sincronizandoObras = false, podeUsarCatalogo }: EquipesProps = {}) {
  const modo = useModoDisplay();
  const epoch = modo.lerEpoch();
  const sessao = useSessaoCronograma();
  const perfil = useAuthStore(s => s.usuario?.perfil.nomePerfil);
  const canEdit = perfil === 'Administrador' || perfil === 'Engenharia';
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const podeInteragir = useCallback(() => montado.current && sessaoOperacionalVigente(sessao) && modo.podeInteragir(epoch), [modo, epoch, sessao]);
  const consulta = useProgramacoes();
  const reagendamento = useReordenarProgramacao();
  const [visao, setVisao] = useState('gantt');
  const [aviso, setAviso] = useState('');
  const [dataFoco, setDataFoco] = useState<Date | null>(null);
  const [tarefaFoco, setTarefaFoco] = useState<{ id: number; token: number; sessao: number } | null>(null);
  const [mostrarGrade, setMostrarGrade] = useState(() => window.innerWidth >= 768);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );
  const [cabecalhoAmplo, setCabecalhoAmplo] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1280px)').matches : true
  );
  const buscaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const mqCabecalho = window.matchMedia('(min-width: 1280px)');
    const sync = () => setIsDesktop(mq.matches);
    const syncCabecalho = () => setCabecalhoAmplo(mqCabecalho.matches);
    sync();
    syncCabecalho();
    mq.addEventListener('change', sync);
    mqCabecalho.addEventListener('change', syncCabecalho);
    return () => {
      mq.removeEventListener('change', sync);
      mqCabecalho.removeEventListener('change', syncCabecalho);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || modo.ativo || visao !== 'gantt') return;
      const alvo = e.target as HTMLElement | null;
      if (
        alvo &&
        (alvo.tagName === 'INPUT' ||
          alvo.tagName === 'TEXTAREA' ||
          alvo.tagName === 'SELECT' ||
          alvo.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      buscaInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modo.ativo, visao]);

  const zoom = useGanttStore(s => s.nivelZoom);
  const setZoom = useGanttStore(s => s.setNivelZoom);
  const salvarFiltros = useGanttStore(s => s.salvarFiltros);
  const overlays = useEquipesOverlays(epoch, sessao, podeInteragir);
  const filtros = useGanttFiltros({ podeUsarInterface: podeInteragir });
  const armazenamento = useMemo(() => criarArmazenamentoEstadoVisual(sessao), [sessao]);
  const mutacoesAtivas = useIsMutating({ mutationKey: ["programacoes"] });
  const mutacaoEmVoo = reagendamento.bloqueado || mutacoesAtivas > 0;
  const baseDisponivel = !carregandoObras && !sincronizandoObras && !erroObras;
  const baseAtual = useRef({ baseDisponivel, podeUsarCatalogo, obras });
  useLayoutEffect(() => { baseAtual.current = { baseDisponivel, podeUsarCatalogo, obras }; }, [baseDisponivel, podeUsarCatalogo, obras]);
  const podeConcluirOperacao = useCallback(() => {
    const perfilAtual = useAuthStore.getState().usuario?.perfil.nomePerfil;
    return (perfilAtual === 'Administrador' || perfilAtual === 'Engenharia') && podeInteragir();
  }, [podeInteragir]);
  const podeEnviar = useCallback((obraId?: number) => {
    if (!podeConcluirOperacao()) return false;
    const atual = baseAtual.current;
    if (atual.podeUsarCatalogo) return atual.podeUsarCatalogo(obraId);
    if (!atual.baseDisponivel) return false;
    if (obraId === undefined) return true;
    const obra = atual.obras?.find(o => Number(o.id) === obraId);
    return Boolean(obra && obraAptaParaProgramar(obra));
  }, [podeConcluirOperacao]);
  const podeEditar = useCallback(() => !reagendamento.bloqueado && podeEnviar(), [reagendamento.bloqueado, podeEnviar]);
  const hojeCivil = useHojeOperacional();
  const projecao = useProjecaoCronograma({
    programacoes: consulta.data, obras, homologacoesMap: mapaHomologacoes,
    filtros: filtros.filtros, hojeCivil, modoApresentacao: modo.ativo,
  }, sessao);
  const overlayAtivo = overlays.ativo;
  const selecionada = overlayAtivo.tipo === 'programacao'
    ? consulta.data?.find(p => p.id === overlayAtivo.id)
    : undefined;
  const parcial = (id: number) => temVinculosParciais(consulta.data ?? [], id);
  const aoReordenar = (id: number, inicio: string) => {
    if (!podeEditar() || mutacoesAtivas) return;
    if (parcial(id)) { setAviso('Há participações parciais nesta programação. Abra a programação para revisar as datas antes de reagendar.'); return; }
    setAviso(''); reagendamento.mutate({ id, novaDataInicio: inicio, confirmacao: { podeEnviar: () => podeEnviar() } });
  };
  const aoReagendar = async (id: number, inicio: string, assinaturaRevisada?: string) => {
    if (!podeEditar() || mutacoesAtivas) return null;
    const origem = capturarSessaoOperacional();
    try { const resposta = await reagendamento.mutateAsync({ id, novaDataInicio: inicio, confirmacao: { assinaturaRevisada, podeEnviar: () => podeEnviar() } }); return sessaoOperacionalVigente(origem) && resposta ? true : null; }
    catch (erro) { if (erro instanceof ErroRevisaoReagendamento && sessaoOperacionalVigente(origem)) throw erro; return sessaoOperacionalVigente(origem) ? false : null; }
  };
  const alternadorVisao = (compactoMobile = false) => (
    <SegmentedControl
      opcoes={[
        { valor: 'gantt', rotulo: compactoMobile ? 'Gantt' : 'Programações' },
        { valor: 'ocupacao', rotulo: 'Ocupação' },
      ]}
      valor={visao}
      onChange={setVisao}
      ariaLabel="Visualização do cronograma"
      tamanho="xs"
    />
  );

  return <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
    <PageHeader
      title="Cronograma de Equipes"
      ocultarMenuLateral={modo.ativo}
      badge={!modo.ativo && cabecalhoAmplo ? alternadorVisao(false) : undefined}
      extraRow={
        !modo.ativo && !cabecalhoAmplo ? (
          <div className="w-full flex items-center gap-1.5 pt-1.5 border-t border-border-subtle/60">
            {alternadorVisao(!isDesktop)}
            {visao === 'gantt' && (
              <SearchInput
                ref={buscaInputRef}
                tamanho="xs"
                className="flex-1 min-w-0"
                valor={filtros.filtros.termoBusca ?? ''}
                onChange={termo => filtros.atualizarFiltros(f => ({ ...f, termoBusca: termo }))}
                placeholder="Buscar obra ou instalador..."
                ariaLabel="Buscar obra ou instalador"
              />
            )}
          </div>
        ) : undefined
      }
    >
      {!modo.ativo && cabecalhoAmplo && visao === 'gantt' && (
        <SearchInput
          ref={buscaInputRef}
          tamanho="xs"
          className="w-48"
          valor={filtros.filtros.termoBusca ?? ''}
          onChange={termo => filtros.atualizarFiltros(f => ({ ...f, termoBusca: termo }))}
          placeholder="Buscar obra ou instalador (/)"
          ariaLabel="Buscar obra ou instalador"
        />
      )}
      {podeVerModo(perfil) && modo.elegivelParaModo && <BotaoModoDisplay compacto />}
      {!modo.ativo && canEdit && Boolean(consulta.data?.length) && (
        <TooltipTexto texto="Compartilhar cronograma">
          <button
            type="button"
            onClick={() => overlays.abrir({ tipo: 'compartilhar' })}
            aria-label="Compartilhar cronograma"
            className="controle-compacto w-7 h-7 inline-flex items-center justify-center rounded-md border border-border-strong bg-surface hover:bg-surface-subtle text-foreground-muted cursor-pointer shrink-0 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </TooltipTexto>
      )}
      {!modo.ativo && canEdit && (
        <button
          type="button"
          disabled={mutacaoEmVoo || !baseDisponivel}
          onClick={() => { if (podeEditar()) overlays.abrir({ tipo: 'programar' }); }}
          className="controle-compacto h-7 px-2.5 inline-flex items-center gap-1 rounded-md bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Programar obra</span>
        </button>
      )}
    </PageHeader>
    {visao === 'gantt' && Boolean(consulta.data?.length) && (
      <GanttToolbar
        variante="subbar"
        nivelAtual={zoom}
        onMudarNivel={setZoom}
        onHoje={() => setDataFoco(dataCivilParaGantt(hojeCivil))}
        mostrarGrade={mostrarGrade}
        onToggleGrade={() => setMostrarGrade(v => !v)}
        dataFiltroInicio={filtros.filtros.dataInicioDe ?? ''}
        onDataInicioChange={
          isDesktop
            ? v => filtros.atualizarFiltros(f => ({ ...f, dataInicioDe: v || undefined }))
            : undefined
        }
        dataFiltroFim={filtros.filtros.dataFimAte ?? ''}
        onDataFimChange={
          isDesktop
            ? v => filtros.atualizarFiltros(f => ({ ...f, dataFimAte: v || undefined }))
            : undefined
        }
        onLimparDatas={
          isDesktop
            ? () => filtros.atualizarFiltros(f => ({ ...f, dataInicioDe: undefined, dataFimAte: undefined }))
            : undefined
        }
        onAbrirFiltros={() => overlays.abrir({ tipo: 'filtros' })}
        totalFiltrosAtivos={projecao.totalFiltrosAtivos}
        totalConflitos={projecao.totalConflitos}
        onAbrirConflitos={() => overlays.abrir({ tipo: 'conflitos' })}
        modoAtivo={modo.ativo}
      />
    )}
    {!modo.ativo && visao === 'ocupacao' ? <OcupacaoInstaladores key={sessao} /> : <>
      {(aviso || reagendamento.aviso) && <div role="alert" className="px-3 py-2 text-warning bg-warning-light text-sm">{aviso || reagendamento.aviso}{reagendamento.aviso && <button type="button" className="min-h-12 px-3 underline" onClick={() => void reagendamento.recuperar()}>Consultar novamente</button>}</div>}
      {erroObras ? <FeedbackErro mensagem={erroObras.message} onTentarNovamente={aoRecarregarObras} /> : consulta.isLoading || carregandoObras ? <FeedbackLoading mensagem="Carregando cronograma..." /> : consulta.isError ? <FeedbackErro mensagem={consulta.error.message} onTentarNovamente={() => void consulta.refetch()} /> : !consulta.data?.length ? <EmptyState titulo="Nenhuma programação encontrada" descricao="Programe uma obra apta para iniciar o cronograma." /> :
        <div className="flex-1 min-h-0 p-2 relative">
          {!projecao.tarefas.length ? <EmptyState titulo="Nenhuma alocação encontrada para os filtros aplicados" acao={{ label: 'Limpar filtros', onClick: () => filtros.atualizarFiltros({}) }} /> :
            <GanttDhtmlxWrapper key={`${sessao}-${modo.ativo ? 'display' : 'operacao'}`} tarefas={projecao.tarefas} hojeCivil={hojeCivil} canDrag={canEdit && baseDisponivel && !modo.ativo && !mutacaoEmVoo} janelaDatas={modo.ativo ? undefined : (projecao.janela ?? undefined)} nivelZoom={zoom} focarData={dataFoco} focarTarefa={tarefaFoco?.sessao === sessao ? tarefaFoco : null} mostrarGrade={mostrarGrade}
              modo={modo.ativo ? 'apresentacao' : 'operacao'} epochInteracao={epoch} onReorder={aoReordenar} onSelectTask={modo.ativo ? undefined : id => { if (podeInteragir()) { setAviso(''); overlays.abrir({ tipo: 'programacao', id }); } }} obterEstadoVisual={armazenamento.obterEstadoVisual} salvarEstadoVisual={armazenamento.salvarEstadoVisual} />}
        </div>}
    </>}
    {!modo.ativo && <>
      {canEdit && overlayAtivo.tipo === 'programar' && <ProgramarObraModal key={sessao} obras={projecao.obrasAptas} obrasPorId={projecao.obrasConflito} podeEditar={podeEditar} podeProgramarObra={podeEnviar} podeConcluirOperacao={podeConcluirOperacao} onClose={overlays.fechar} />}
      {selecionada && <ProgramacaoDrawer key={`${sessao}-${selecionada.id}`} programacao={selecionada} programacoes={consulta.data ?? []} obrasPorId={projecao.obrasConflito} obra={obras?.find(o => Number(o.id) === selecionada.obraId)} homologacao={mapaHomologacoes?.[selecionada.obraId]}
        canEdit={canEdit} podeEditar={podeEditar} onClose={overlays.fechar} onReagendar={aoReagendar} bloqueado={mutacaoEmVoo} fase={reagendamento.fase} aviso={reagendamento.aviso} renderizarAcoesObra={renderizarAcoesObra} mapaConflitos={projecao.mapaConflitos} />}
      {overlayAtivo.tipo === 'conflitos' && (
        <GanttConflitosModal
          conflitos={projecao.conflitos}
          onClose={overlays.fechar}
          onFocar={(id) => {
            overlays.fechar();
            if (!projecao.programacoesVisiveis.some(p => p.id === id)) {
              filtros.atualizarFiltros({});
            }
            setTarefaFoco({ id, token: Date.now(), sessao });
          }}
        />
      )}
      {canEdit && <GanttCompartilharModal isOpen={overlayAtivo.tipo === 'compartilhar'} podeInteragir={podeEditar} onClose={overlays.fechar} />}
      <GanttFilterDrawer aberto={overlayAtivo.tipo === 'filtros'} onFechar={overlays.fechar} filtrosAtuais={filtros.filtros} onAplicarFiltros={filtros.atualizarFiltros} instaladoresDisponiveis={projecao.instaladoresDisponiveis} onSalvarVisaoFavorita={salvarFiltros} />
    </>}
  </div>;
}
