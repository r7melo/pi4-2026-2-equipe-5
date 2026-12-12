import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, Pencil, Trash2, Users } from 'lucide-react';
import type { Programacao } from '@/shared/types/programacoes';
import type { IntegranteTemporal, AlteracaoEquipeTemporal } from '@/shared/types/equipeTemporal';
import {
  chaveIntegranteProgramacao,
  detectarConflitosProgramacoes,
  formatarConflitoIntegrante,
  formatarOcupacoesInstalador,
  type ResumoObraConflito,
  type MapaConflitosCronograma,
} from '@/shared/lib/conflitosCronograma';
import { useHojeOperacional } from "@/shared/hooks/useHojeOperacional";
import {
  resumirPainelTemporal, situacaoParticipacao, periodoParticipacaoValido,
  prepararPessoasPrevistas, prepararParticipacao, prepararRemocao,
} from '../lib/regrasPainelTemporal';
import { formatarDataBR } from '@/shared/lib/datas/br';
import { capturarSessaoOperacional, sessaoOperacionalVigente } from '@/shared/lib/sessaoOperacao';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { cn } from '@/shared/lib/utils';
import { useAlterarEquipeTemporal, useDisponibilidade, mensagemEquipe } from '../hooks/useEquipeTemporal';
import { ConfirmDialog } from '@/shared/components/feedback/ConfirmDialog';
import FeedbackErro from '@/shared/components/feedback/FeedbackErro';
import FeedbackLoading from '@/shared/components/feedback/FeedbackLoading';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ComboboxPesquisavel, type OpcaoCombobox } from '@/shared/components/ui/ComboboxPesquisavel';
import { DatePickerBR } from '@/shared/components/ui/DatePickerBR';
import { DateRangePickerBR } from '@/shared/components/ui/DateRangePickerBR';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { IconActionButton } from '@/shared/components/ui/IconActionButton';
import { AvatarIniciais } from '@/shared/components/ui/AvatarIniciais';

export interface PainelEquipeTemporalProps {
  programacao: Programacao | null;
  canEdit: boolean;
  podeEditar?: () => boolean;
  variante?: 'cronograma' | 'kanban';
  programacoes?: readonly Programacao[];
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>;
  mapaConflitosPreparado?: MapaConflitosCronograma;
}

export function PainelEquipeTemporal({
  programacao: p,
  canEdit,
  podeEditar,
  variante = 'cronograma',
  programacoes,
  obrasPorId,
  mapaConflitosPreparado,
}: PainelEquipeTemporalProps) {
  const prefixo = useId();
  const cliente = useQueryClient();
  const [previstas, setPrevistas] = useState(String(p?.equipe?.pessoasPrevistas ?? 1));
  const [usuarioId, setUsuarioId] = useState('');
  const [entrada, setEntrada] = useState(() => p?.dataInicio ?? '');
  const [saida, setSaida] = useState(() => p?.dataFim ?? '');
  const [edicao, setEdicao] = useState<IntegranteTemporal | null>(null);
  const [remocao, setRemocao] = useState<IntegranteTemporal | null>(null);
  const [saidaRemocao, setSaidaRemocao] = useState('');
  const [erro, setErro] = useState('');
  const hoje = useHojeOperacional();
  const [sucesso, setSucesso] = useState('');
  const [origem, setOrigem] = useState({ id: p?.id, inicio: p?.dataInicio, fim: p?.dataFim, previstas: p?.equipe?.pessoasPrevistas });
  type Campo = 'previstas' | 'entrada' | 'saida' | 'usuarioId' | 'saidaRemocao';
  const [sujos, setSujos] = useState<Record<Campo, boolean>>({ previstas: false, entrada: false, saida: false, usuarioId: false, saidaRemocao: false });
  const versoes = useRef<Record<Campo, number>>({ previstas: 0, entrada: 0, saida: 0, usuarioId: 0, saidaRemocao: 0 });
  const contextoMontado = useRef({ id: p?.id, vivo: false });
  const operacaoParticipacao = useRef<{ id: number | undefined; sessao: number; alteracao: AlteracaoEquipeTemporal } | null>(null);
  useLayoutEffect(() => {
    contextoMontado.current = { id: p?.id, vivo: true };
    return () => { contextoMontado.current.vivo = false; };
  }, [p?.id]);
  function editarCampo(campo: Campo, valor: string) {
    ({ previstas: setPrevistas, entrada: setEntrada, saida: setSaida, usuarioId: setUsuarioId, saidaRemocao: setSaidaRemocao })[campo](valor);
    versoes.current[campo]++;
    setSujos(atual => ({ ...atual, [campo]: true }));
  }
  function descartarCampos(campos: Campo[]) {
    campos.forEach(campo => { versoes.current[campo]++; });
    setSujos(atual => Object.assign({}, atual, Object.fromEntries(campos.map(campo => [campo, false]))));
  }
  const painel = useMemo(() => p?.equipe ? resumirPainelTemporal(p) : null, [p]);

  const verificarPermissao = useCallback(() => {
    if (!canEdit) return false;
    if (podeEditar) return podeEditar();
    const perfil = useAuthStore.getState().usuario?.perfil?.nomePerfil;
    return canEdit && (perfil === 'Administrador' || perfil === 'Engenharia');
  }, [podeEditar, canEdit]);

  const mutacao = useAlterarEquipeTemporal(p?.id ?? 0, verificarPermissao);

  const equipe = p?.equipe;
  const consulta = useDisponibilidade(
    entrada,
    saida,
    Boolean(p && equipe && canEdit && periodoParticipacaoValido(p, entrada, saida))
  );

  const opcoesInstaladores = useMemo<OpcaoCombobox[]>(() => {
    if (!consulta.data || !equipe) return [];
    return consulta.data
      .filter(i => !equipe.integrantes.some(m => m.usuarioId === i.usuarioId))
      .map(i => ({
        valor: String(i.usuarioId),
        rotulo: i.nome,
        badge: i.ocupado ? 'Ocupado' : 'Livre',
        badgeVariante: i.ocupado ? 'warning' : 'success',
        subtitulo: i.ocupado && i.ocupacoes.length > 0
          ? formatarOcupacoesInstalador(i.ocupacoes, obrasPorId)
          : undefined,
      }));
  }, [consulta.data, equipe, obrasPorId]);

  const mapaConflitos = useMemo(
    () => mapaConflitosPreparado ?? (programacoes?.length ? detectarConflitosProgramacoes(programacoes, obrasPorId) : null),
    [mapaConflitosPreparado, programacoes, obrasPorId],
  );

  const conflitoSelecionado = useMemo(() => {
    if (!consulta.data || !p) return null;
    const alvoId = edicao ? edicao.usuarioId : Number(usuarioId);
    if (!Number.isSafeInteger(alvoId) || alvoId <= 0) return null;
    const inst = consulta.data.find(i => i.usuarioId === alvoId);
    if (!inst) return null;
    const outras = edicao
      ? inst.ocupacoes.filter(o => o.obraId !== p.obraId)
      : inst.ocupacoes;
    if (!outras.length) return null;
    return {
      nome: inst.nome,
      detalhe: formatarOcupacoesInstalador(outras, obrasPorId),
    };
  }, [consulta.data, edicao, p, usuarioId, obrasPorId]);

  const nome = (campo: string) => `${prefixo}-${campo}`;
  const isKanban = variante === 'kanban';

  if (p && (origem.id !== p.id || origem.inicio !== p.dataInicio || origem.fim !== p.dataFim || origem.previstas !== p.equipe?.pessoasPrevistas)) {
    const mudouId = origem.id !== p.id;
    if (mudouId) {
      setPrevistas(String(p.equipe?.pessoasPrevistas ?? 1)); setEntrada(p.dataInicio); setSaida(p.dataFim);
      setUsuarioId(''); setSaidaRemocao('');
      setSujos({ previstas: false, entrada: false, saida: false, usuarioId: false, saidaRemocao: false });
    }
    if (mudouId || origem.inicio !== p.dataInicio || origem.fim !== p.dataFim) {
      setEdicao(null); setRemocao(null);
      if (!mudouId) setErro('O período da programação mudou. Confira as datas antes de salvar.');
    }
    setOrigem({ id: p.id, inicio: p.dataInicio, fim: p.dataFim, previstas: p.equipe?.pessoasPrevistas });
  }
  if (p) {
    if (!sujos.previstas && previstas !== String(p.equipe?.pessoasPrevistas ?? 1)) setPrevistas(String(p.equipe?.pessoasPrevistas ?? 1));
    if (!sujos.entrada && entrada !== p.dataInicio) setEntrada(p.dataInicio);
    if (!sujos.saida && saida !== p.dataFim) setSaida(p.dataFim);
  }
  for (const alvo of [edicao, remocao]) {
    if (!alvo || !p?.equipe) continue;
    const atual = p.equipe.integrantes.find(i => i.usuarioId === alvo.usuarioId);
    if (!atual || atual.dataEntrada !== alvo.dataEntrada || atual.dataSaida !== alvo.dataSaida) {
      const operacao = operacaoParticipacao.current;
      const enviada = operacao?.alteracao;
      const confirmaPropriaEscrita = operacao?.id === p.id && sessaoOperacionalVigente(operacao.sessao) &&
        enviada && enviada.tipo !== 'previstas' && enviada.usuarioId === alvo.usuarioId &&
        (enviada.tipo === 'datas'
          ? atual?.dataEntrada === enviada.dataEntrada && atual?.dataSaida === enviada.dataSaida
          : enviada.tipo === 'remover' && (enviada.dataSaida
            ? atual?.dataEntrada === alvo.dataEntrada && atual?.dataSaida === enviada.dataSaida : !atual));
      // O GET autoritativo pode chegar antes do await da escrita; só seu resultado exato pertence a ela.
      if (confirmaPropriaEscrita) continue;
      if (alvo === edicao) setEdicao(null);
      if (alvo === remocao) setRemocao(null);
      setErro('A participação mudou. Confira os dados antes de editar novamente.');
    }
  }

  if (!p) {
    return (
      <section
        className={cn('space-y-2.5 text-xs', isKanban && 'pt-3 border-t border-border-subtle')}
        aria-labelledby={nome('titulo')}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
            <h3 id={nome('titulo')} className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Equipe da programação
            </h3>
          </div>
          <Badge>Sem programação</Badge>
        </div>
        <p className="text-xs text-muted-foreground rounded-lg bg-surface-subtle px-3.5 py-2.5">
          Nenhuma equipe temporal vinculada no cronograma.
        </p>
      </section>
    );
  }

  if (!equipe) return <FeedbackErro mensagem="Equipe temporal não informada pelo servidor." />;
  const { resumo, diasFaltantes, equipeCompleta } = painel!;
  const vinculoIniciado = remocao ? situacaoParticipacao(remocao, hoje).iniciada : false;

  async function salvar(alteracao: AlteracaoEquipeTemporal) {
    const sessao = capturarSessaoOperacional();
    const idOrigem = p?.id;
    const enviadas = { ...versoes.current };
    const campos: Campo[] = alteracao.tipo === 'previstas' ? ['previstas']
      : alteracao.tipo === 'remover' ? ['saidaRemocao'] : ['entrada', 'saida', 'usuarioId'];
    const avisoConflito =
      (alteracao.tipo === 'incluir' || alteracao.tipo === 'datas') && conflitoSelecionado
        ? `${conflitoSelecionado.nome} (${conflitoSelecionado.detalhe}).`
        : '';
    setErro(''); setSucesso('');
    const operacao = { id: idOrigem, sessao, alteracao };
    operacaoParticipacao.current = operacao;
    try {
      if (!await mutacao.salvar(alteracao)) return;
      const perfilAtual = useAuthStore.getState().usuario?.perfil?.nomePerfil;
      if (!sessaoOperacionalVigente(sessao) || !contextoMontado.current.vivo || contextoMontado.current.id !== idOrigem ||
          (perfilAtual !== 'Administrador' && perfilAtual !== 'Engenharia')) return;
      const limpos = campos.filter(campo => versoes.current[campo] === enviadas[campo]);
      setSujos(atual => Object.assign({}, atual, Object.fromEntries(limpos.map(campo => [campo, false]))));
      if (avisoConflito) {
        toast.warning('Conflito de agenda', { description: avisoConflito });
      }
      setSucesso('Equipe atualizada.');
      if (alteracao.tipo === 'incluir' || alteracao.tipo === 'datas') {
        if (limpos.includes('usuarioId')) setUsuarioId('');
        if (limpos.includes('entrada') && limpos.includes('saida')) setEdicao(null);
      }
      if (alteracao.tipo === 'remover' && limpos.includes('saidaRemocao')) { setRemocao(null); setSaidaRemocao(''); }
    } catch (falha) {
      const perfilAtual = useAuthStore.getState().usuario?.perfil?.nomePerfil;
      if (sessaoOperacionalVigente(sessao) && contextoMontado.current.vivo && contextoMontado.current.id === idOrigem &&
          (perfilAtual === 'Administrador' || perfilAtual === 'Engenharia')) { setErro(mensagemEquipe(falha, cliente)); void consulta.refetch(); }
    } finally {
      if (operacaoParticipacao.current === operacao) operacaoParticipacao.current = null;
    }
  }

  function enviarValidacao(resultado: ReturnType<typeof prepararPessoasPrevistas>) {
    if (!resultado.ok) { setErro(resultado.mensagem); return; }
    void salvar(resultado.alteracao);
  }

  const campoDataClass =
    'w-full h-9 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface px-2.5 text-xs tabular-nums text-foreground disabled:opacity-60';

  return <section className={cn('space-y-3 text-xs', isKanban && 'pt-3 border-t border-border-subtle')} aria-labelledby={nome('titulo')}>
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
        <h3 id={nome('titulo')} className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Equipe da programação
        </h3>
      </div>
      <Badge
        variante={equipeCompleta ? 'success' : 'warning'}
        className="tabular-nums"
      >
        {resumo.vinculadas}/{equipe.pessoasPrevistas} vinculadas
      </Badge>
    </div>

    <p className="text-xs text-muted-foreground">
      Cobertura mínima: <strong className="font-medium text-foreground">{resumo.minima}</strong> · Faltam até <strong className="font-medium text-foreground">{resumo.faltantes}</strong> · Esforço útil: <strong className="font-medium text-foreground">{resumo.esforcoUtil} pessoa-dia</strong>
      {resumo.esforcoUtil !== equipe.pessoaDia && ` (servidor informou ${equipe.pessoaDia})`}
    </p>

    {diasFaltantes.length > 0 && (
      <div
        className="rounded-lg border border-warning-border bg-warning-light/60 px-2.5 py-2 space-y-1.5"
        title={diasFaltantes.map(d => `${formatarDataBR(d.data)} (-${d.faltantes})`).join(' · ')}
      >
        <p className="text-[11px] font-medium text-warning">
          Dias úteis sem cobertura completa ({diasFaltantes.length})
        </p>
        <div className="flex flex-wrap gap-1">
          {diasFaltantes.slice(0, 8).map(d => (
            <span
              key={d.data}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums bg-surface border border-warning-border text-warning"
            >
              {formatarDataBR(d.data).slice(0, 5)} (-{d.faltantes})
            </span>
          ))}
          {diasFaltantes.length > 8 && (
            <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-warning tabular-nums">
              +{diasFaltantes.length - 8} dias
            </span>
          )}
        </div>
      </div>
    )}

    {equipe.integrantes.length === 0 ? <EmptyState titulo="Equipe sem integrantes" descricao="Complete a equipe quando os instaladores estiverem disponíveis." /> :
      <ul className="rounded-lg bg-surface-subtle border border-border-subtle divide-y divide-border-subtle">
        {equipe.integrantes.map(i => {
          const encerrada = situacaoParticipacao(i, hoje).encerrada;
          const conflitosInt = mapaConflitos?.porIntegranteNaProgramacao.get(
            chaveIntegranteProgramacao(p.id, i.usuarioId),
          );
          const textoConflitoInt = conflitosInt?.length ? formatarConflitoIntegrante(conflitosInt) : '';
          return (
          <li key={i.usuarioId} className={cn('px-3 py-2.5 flex items-center justify-between gap-3', encerrada && 'opacity-75')}>
            <div className="flex items-center gap-2.5 min-w-0">
              <AvatarIniciais nome={i.nome} fallback="?" letras={1} size="sm" tone="surface" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{i.nome}</p>
                  {encerrada && (
                    <Badge variante="neutral" tamanho="xs" comBorda className="shrink-0">
                      Encerrada
                    </Badge>
                  )}
                  {textoConflitoInt && (
                    <Badge variante="warning" tamanho="xs" comBorda className="shrink-0">
                      Em conflito
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground tabular-nums flex items-center gap-1">
                  <CalendarDays className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{formatarDataBR(i.dataEntrada)} a {formatarDataBR(i.dataSaida)}</span>
                </p>
                {textoConflitoInt && (
                  <p className="text-[11px] text-warning tabular-nums mt-0.5">
                    ⚠ Conflito com {textoConflitoInt}
                  </p>
                )}
              </div>
            </div>
            {canEdit && (
              <div className="flex items-center gap-1 shrink-0">
                <IconActionButton
                  size="md"
                  disabled={mutacao.isPending || mutacao.incerta}
                  onClick={() => {
                    if (!verificarPermissao()) return;
                    setEdicao(i);
                    editarCampo('entrada', i.dataEntrada);
                    editarCampo('saida', i.dataSaida);
                    setErro('');
                  }}
                  label={`Editar datas de ${i.nome}`}
                  title="Editar datas"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </IconActionButton>
                <IconActionButton
                  size="md"
                  tone="destructive"
                  disabled={mutacao.isPending || mutacao.incerta}
                  onClick={() => {
                    if (!verificarPermissao()) return;
                    setRemocao(i);
                    editarCampo('saidaRemocao', '');
                    setErro('');
                  }}
                  label={`Remover ou encerrar ${i.nome}`}
                  title="Remover ou encerrar"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </IconActionButton>
              </div>
            )}
          </li>
          );
        })}
      </ul>}

    {canEdit && <>
      <form className="flex items-end gap-2 pt-1" onSubmit={e => { e.preventDefault(); enviarValidacao(prepararPessoasPrevistas(previstas)); }}>
        <div className="flex-1 min-w-0">
          <label htmlFor={nome('previstas')} className="block text-[11px] font-medium text-muted-foreground mb-1">
            Pessoas previstas
          </label>
          <input id={nome('previstas')} name="pessoasPrevistas" className={campoDataClass} type="number" min="1" step="1" required value={previstas} disabled={mutacao.isPending || mutacao.incerta} onChange={e => editarCampo('previstas', e.target.value)} />
        </div>
        <Button
          type="submit"
          variant="outline"
          size="sm"
          disabled={mutacao.isPending || mutacao.incerta}
          className="h-9 text-foreground bg-surface hover:bg-muted border-border-subtle shadow-none shrink-0"
        >
          Salvar pessoas previstas
        </Button>
      </form>

      <form className="space-y-2.5 border-t border-border-subtle pt-3" onSubmit={e => {
        e.preventDefault();
        enviarValidacao(prepararParticipacao({
          programacao: p, entrada, saida, usuarioId, edicao,
          disponibilidade: consulta.data, consultaConfirmada: consulta.isSuccess && !consulta.isFetching,
        }));
      }}>
        <p className="text-xs font-semibold text-foreground">{edicao ? `Editar datas: ${edicao.nome}` : 'Incluir integrante'}</p>
        <div className="space-y-1">
          <label htmlFor={nome('periodo')} className="block text-[11px] font-medium text-muted-foreground">
            Período (Entrada – Saída)
          </label>
          <DateRangePickerBR
            id={nome('periodo')}
            variante="campo"
            align="end"
            className="w-full h-9"
            disabled={mutacao.isPending || mutacao.incerta}
            dataInicial={entrada}
            dataFinal={saida}
            onChange={(inicio, fim) => {
              editarCampo('entrada', inicio);
              editarCampo('saida', fim);
              editarCampo('usuarioId', '');
              setErro('');
            }}
            ariaLabel="Período do integrante"
          />
        </div>
        {!edicao && <div>
          <label htmlFor={nome('instalador')} className="block text-[11px] font-medium text-muted-foreground mb-1">Instalador</label>
          <ComboboxPesquisavel
            id={nome('instalador')}
            listboxAriaLabel="Instaladores disponíveis"
            placeholder={entrada && saida ? 'Pesquisar instalador...' : 'Informe Entrada e Saída válidas'}
            opcoes={opcoesInstaladores}
            valorSelecionado={usuarioId}
            direcao="cima"
            compacto={false}
            desabilitado={mutacao.isPending || mutacao.incerta || consulta.isFetching || !consulta.isSuccess}
            onSelecionar={val => { editarCampo('usuarioId', val); setErro(''); }}
          />
        </div>}
        {consulta.isLoading && <FeedbackLoading mensagem="Consultando disponibilidade..." />}
        {consulta.isError && <FeedbackErro mensagem="Não foi possível consultar disponibilidade." onTentarNovamente={() => void consulta.refetch()} />}
        {conflitoSelecionado && (
          <p className="text-[11px] text-warning bg-warning-light border border-warning-border rounded-md px-2.5 py-1.5 tabular-nums">
            Conflito de agenda: {conflitoSelecionado.nome} ({conflitoSelecionado.detalhe}).
          </p>
        )}
        <div className="flex items-center gap-2">
          <Button
            type="submit"
            size="sm"
            disabled={mutacao.isPending || mutacao.incerta}
            className="h-9 px-3.5 font-semibold shadow-none"
          >
            {edicao ? 'Salvar datas' : 'Adicionar integrante'}
          </Button>
          {edicao && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-foreground-secondary border-border-subtle hover:bg-surface-subtle shadow-none"
              onClick={() => {
                setEdicao(null);
                descartarCampos(['entrada', 'saida', 'usuarioId']);
                setUsuarioId('');
                setEntrada(p.dataInicio);
                setSaida(p.dataFim);
                setErro('');
              }}
            >
              Cancelar edição
            </Button>
          )}
        </div>
      </form>
      {mutacao.incerta && <div role="alert" className="text-xs text-warning space-y-1"><p>A alteração pode ter sido processada. Consulte os dados antes de repetir.</p><button type="button" className="underline cursor-pointer" onClick={() => { void mutacao.reconciliar().catch(f => setErro(mensagemEquipe(f, cliente))); }}>Consultar equipe novamente</button></div>}
    </>}
    {erro && <p role="alert" className="text-xs text-destructive font-medium">{erro}</p>}
    {sucesso && <p role="status" className="text-xs text-success font-medium">{sucesso}</p>}
    <ConfirmDialog
      isOpen={Boolean(remocao)}
      titulo={vinculoIniciado ? 'Encerrar participação' : 'Remover integrante'}
      descricao={vinculoIniciado ? 'Informe a saída para preservar os dias trabalhados.' : 'Antes da entrada o vínculo será removido. Você também pode informar uma saída se o servidor já considerar o vínculo iniciado.'}
      labelConfirmar={vinculoIniciado ? 'Encerrar participação' : 'Remover integrante'}
      confirmarBloqueado={mutacao.isPending || mutacao.incerta || (vinculoIniciado && !saidaRemocao)}
      onClose={() => { if (!mutacao.isPending) setRemocao(null); }}
      onConfirm={() => {
        if (remocao) enviarValidacao(prepararRemocao(remocao, saidaRemocao, hoje));
      }}
      conteudo={
        <div className="space-y-2 text-left">
          <label htmlFor={nome('encerrar')} className="block text-xs font-medium text-foreground-secondary">
            Data de saída{vinculoIniciado ? ' (obrigatória)' : ' (opcional)'}
          </label>
          <DatePickerBR
            id={nome('encerrar')}
            valor={saidaRemocao}
            onChange={iso => { editarCampo('saidaRemocao', iso); setErro(''); }}
            onLimpar={!vinculoIniciado ? () => { editarCampo('saidaRemocao', ''); setErro(''); } : undefined}
          />
          {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}
        </div>
      }
    />
  </section>;
}
