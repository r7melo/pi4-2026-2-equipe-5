import { useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { formatarDataBR } from '@/shared/lib/datas/br';
import {
  formatarAvisosConflitoApi,
  formatarOcupacoesInstalador,
  type ResumoObraConflito,
} from '@/shared/lib/conflitosCronograma';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/shared/components/ui/Modal';
import { AlertBanner } from '@/shared/components/ui/AlertBanner';
import { Button } from '@/shared/components/ui/Button';
import { DatePickerBR } from '@/shared/components/ui/DatePickerBR';
import { ComboboxPesquisavel, type OpcaoCombobox } from '@/shared/components/ui/ComboboxPesquisavel';
import { dataCivilValida, diaUtilCivil, dataFimDiasUteisCivil } from '@/shared/lib/datas/civil';
import { deveExibirErroLocal, statusHttp } from '@/shared/lib/sessaoOperacao';
import { mensagemEquipe, useDisponibilidade } from '../hooks/useEquipeTemporal';
import { useEscritasCronograma } from '../hooks/useEscritasCronograma';
import { DisponibilidadeEquipe } from './DisponibilidadeEquipe';
import type { ObraGanttResumo } from '../types/visaoCronograma';

export function ProgramarObraModal({ obras, obrasPorId, onClose, podeEditar, podeProgramarObra, podeConcluirOperacao }: { obras: ObraGanttResumo[]; obrasPorId?: ReadonlyMap<number, ResumoObraConflito>; onClose: () => void; podeEditar: () => boolean; podeProgramarObra?: (obraId: number) => boolean; podeConcluirOperacao?: () => boolean }) {
  const prefixo = useId();
  const [obraId, setObraId] = useState('');
  const [inicio, setInicio] = useState('');
  const [previstas, setPrevistas] = useState('1');
  const [integrantes, setIntegrantes] = useState<number[]>([]);
  const [erro, setErro] = useState('');
  const cliente = useQueryClient();
  const escritas = useEscritasCronograma();
  const incerta = escritas.emRecuperacao;
  const executando = escritas.bloqueado && !incerta;

  const opcoesObras = useMemo<OpcaoCombobox[]>(() =>
    obras.map(o => ({
      valor: String(o.id),
      rotulo: o.clienteNome || 'Obra sem cliente',
      subtitulo: `${o.quantidadePaineis ?? 0} painéis`,
    })),
  [obras]);

  const obra = obras.find(o => Number(o.id) === Number(obraId));
  const dias = Math.max(1, Math.ceil((obra?.quantidadePaineis ?? 0) / 9));
  let fim = '';
  if (inicio && dataCivilValida(inicio) && diaUtilCivil(inicio)) {
    try { fim = dataFimDiasUteisCivil(inicio, dias); } catch { /* Limite de calendário: envio impedido. */ }
  }
  const inicioInvalidoTexto = Boolean(inicio && (!dataCivilValida(inicio) || !diaUtilCivil(inicio)));
  const disponibilidade = useDisponibilidade(inicio, fim, false);
  const ocupadosSelecionados = useMemo(
    () => (disponibilidade.data ?? []).filter(i => i.ocupado && integrantes.includes(i.usuarioId)),
    [disponibilidade.data, integrantes],
  );
  const nome = (campo: string) => `${prefixo}-${campo}`;

  return <Modal tamanho="lg" isOpen onClose={onClose} fecharBloqueado={executando} titulo="Programar obra" subtitulo="Defina a quantidade de pessoas e complete a equipe agora ou depois.">
    <form className="p-5 space-y-4 text-xs" onSubmit={e => {
      e.preventDefault();
      if (escritas.bloqueado || !podeEditar()) return;
      if (!obra?.quantidadePaineis || !fim || !Number.isSafeInteger(Number(previstas)) || Number(previstas) < 1) { setErro('Confira obra com painéis, início em dia útil (dd/mm/aaaa) e pessoas previstas.'); return; }
      setErro('');
      let ocupadosConfirmados: { nome: string; periodos: string }[] = [];
      void escritas
        .programarObra(
          { obraId: Number(obraId), dataInicio: inicio, pessoasPrevistas: Number(previstas), integrantesIds: integrantes },
          async () => {
            if (integrantes.length) {
              const resultado = await disponibilidade.refetch();
              if (!resultado.isSuccess || integrantes.some(id => !resultado.data?.some(i => i.usuarioId === id))) {
                throw new Error('A disponibilidade mudou. Confira os instaladores antes de confirmar.');
              }
              ocupadosConfirmados = (resultado.data ?? [])
                .filter(i => i.ocupado && integrantes.includes(i.usuarioId))
                .map(i => ({
                  nome: i.nome,
                  periodos: formatarOcupacoesInstalador(i.ocupacoes, obrasPorId),
                }));
            }
            if (!podeEditar() || podeProgramarObra?.(Number(obraId)) === false) {
              throw new Error('Edição indisponível neste contexto.');
            }
          },
        )
        .then(criada => {
          if (criada && (podeConcluirOperacao?.() ?? podeEditar())) {
            const detalhesConflito = criada.avisosConflito?.length
              ? formatarAvisosConflitoApi(criada.avisosConflito, obrasPorId)
              : ocupadosConfirmados.length > 0
                ? ocupadosConfirmados.map(i => `${i.nome}: ${i.periodos}`).join('; ')
                : '';
            if (detalhesConflito) {
              toast.warning('Conflito de agenda', { description: `${detalhesConflito}.` });
            }
            onClose();
          }
        })
        .catch(falha => {
          if (!deveExibirErroLocal(falha)) return;
          setErro(mensagemEquipe(falha, cliente));
          if (statusHttp(falha) === 409) void disponibilidade.refetch();
        });
    }}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:h-[312px]">
        <div className="space-y-3 min-w-0">
          <div>
            <label htmlFor={nome('obra')} className="block text-[11px] font-semibold text-muted-foreground mb-1">
              Obra apta para instalação
            </label>
            <ComboboxPesquisavel
              id={nome('obra')}
              listboxAriaLabel="Obras aptas para programação"
              placeholder="Pesquisar obra pelo cliente..."
              opcoes={opcoesObras}
              valorSelecionado={obraId}
              desabilitado={executando}
              compacto={false}
              onSelecionar={val => { setObraId(val); setIntegrantes([]); setErro(''); }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label htmlFor={nome('inicio')} className="block text-[11px] font-semibold text-muted-foreground mb-1">
                Início (dia útil)
              </label>
              <DatePickerBR
                id={nome('inicio')}
                valor={inicio}
                disabled={executando}
                desabilitarFinsDeSemana
                onChange={iso => { setInicio(iso); setIntegrantes([]); setErro(''); }}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor={nome('previstas')} className="block text-[11px] font-semibold text-muted-foreground mb-1">
                Pessoas previstas
              </label>
              <input
                id={nome('previstas')}
                name="pessoasPrevistas"
                type="number"
                min="1"
                step="1"
                required
                value={previstas}
                disabled={executando}
                className="w-full h-9 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface px-2.5 text-xs tabular-nums text-foreground disabled:opacity-60"
                onChange={e => setPrevistas(e.target.value)}
              />
            </div>
          </div>
          <div
            className={
              inicioInvalidoTexto
                ? 'min-h-[56px] rounded-lg bg-destructive-light px-3 py-2 text-xs text-destructive font-medium flex flex-col justify-center'
                : 'min-h-[56px] rounded-lg bg-surface-subtle px-3 py-2 text-xs text-foreground-muted flex flex-col justify-center'
            }
          >
            {inicioInvalidoTexto ? (
              <span>Informe um dia útil válido (segunda a sexta) no formato dd/mm/aaaa.</span>
            ) : fim ? (
              <span>
                Término estimado: <strong className="font-semibold text-foreground">{formatarDataBR(fim)}</strong> · O servidor confirma a duração ao programar.
              </span>
            ) : (
              <span className="text-muted-foreground">
                Término estimado calculado automaticamente ao informar obra e dia útil.
              </span>
            )}
          </div>
          {ocupadosSelecionados.length > 0 ? (
            <div className="rounded-lg border border-warning-border bg-warning-light px-3 py-2 text-warning space-y-1">
              <p className="font-semibold flex items-center gap-1.5 text-xs">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Conflito de agenda</span>
              </p>
              <p className="text-[11px] leading-relaxed tabular-nums">
                {ocupadosSelecionados
                  .map(i => `${i.nome}: ${formatarOcupacoesInstalador(i.ocupacoes, obrasPorId)}`)
                  .join('; ')}.
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Você pode programar sem integrantes e completar a equipe depois.
            </p>
          )}
        </div>

        <div className="flex flex-col min-w-0 min-h-0 md:h-full md:border-l md:border-border-subtle md:pl-5">
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Equipe da instalação
            </span>
            {integrantes.length > 0 ? (
              <button
                type="button"
                disabled={executando}
                onClick={() => { setIntegrantes([]); setErro(''); }}
                className="text-[11px] font-medium text-info hover:underline cursor-pointer disabled:opacity-50"
              >
                Limpar seleção
              </button>
            ) : (
              <span className="text-[11px] text-muted-foreground">Opcional agora</span>
            )}
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {!fim && (
              <div className="flex-1 min-h-[140px] flex items-center justify-center text-center rounded-lg bg-surface-subtle border border-dashed border-border-strong p-4 text-xs text-muted-foreground leading-relaxed">
                Escolha a obra e a data de início para consultar os instaladores disponíveis no período.
              </div>
            )}
            {fim && (
              <DisponibilidadeEquipe
                key={`${obraId}-${inicio}-${fim}`}
                inicio={inicio}
                fim={fim}
                selecionados={integrantes}
                onChange={setIntegrantes}
                desabilitado={executando || incerta}
                obrasPorId={obrasPorId}
              />
            )}
          </div>
        </div>
      </div>

      {erro && disponibilidade.data?.filter(i => i.ocupado && integrantes.includes(i.usuarioId)).map(i => (
        <p key={i.usuarioId} className="text-xs text-warning">
          {i.nome}: {i.ocupacoes.map(o => `${formatarDataBR(o.dataInicio)} a ${formatarDataBR(o.dataFim)}`).join('; ')}
        </p>
      ))}
      {erro && <p role="alert" className="text-xs text-destructive font-medium">{erro}</p>}
      {incerta && (
        <AlertBanner variante="warning" className="px-3 py-2 border-transparent">
          <div className="space-y-1">
            <p>A operação pode ter sido processada. Consulte o cronograma antes de programar novamente.</p>
            <button
              type="button"
              className="underline font-medium cursor-pointer"
              onClick={() => { void escritas.reconciliar(); }}
            >
              Consultar cronograma novamente
            </button>
          </div>
        </AlertBanner>
      )}

      <div className="-mx-5 -mb-5 px-5 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 px-3.5 text-foreground hover:bg-muted shadow-none"
          disabled={executando}
          onClick={onClose}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={executando || incerta}
          className="h-9 px-4 font-semibold shadow-none"
        >
          {executando ? 'Programando...' : 'Confirmar programação'}
        </Button>
      </div>
    </form>
  </Modal>;
}
