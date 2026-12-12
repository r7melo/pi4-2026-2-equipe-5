import { useState, useEffect, useMemo, useRef, useId } from "react";
import { Loader2, AlertTriangle } from "lucide-react";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import { formatarDataBR } from "@/shared/lib/datas/br";
import { formatarResumoConflito } from "@/shared/lib/conflitosCronograma";
import { prepararRevisaoReagendamento, ErroRevisaoReagendamento } from "../../lib/revisaoReagendamento";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import {
  dataCivilValida,
  proximoDiaUtilCivil,
} from "@/shared/lib/datas/civil";
import {
  capturarSessaoOperacional,
  sessaoOperacionalVigente,
} from "@/shared/lib/sessaoOperacao";
import type { FormularioReagendamentoProps } from "@/features/cronograma/types/gavetaGantt";

export function FormularioReagendamento({
  tarefaId,
  dataInicio,
  canEdit,
  programacoes,
  obrasPorId,
  podeEditar,
  onReagendar,
  reagendamentoBloqueado = false,
  reagendamentoFase = "livre",
  avisoReagendamento = null,
}: FormularioReagendamentoProps) {
  const [dataInicioRascunho, setDataInicioRascunho] = useState(dataInicio);
  const [edicaoLocal, setEdicaoLocal] = useState({ versao: 0, suja: false });
  const [erroDataInicio, setErroDataInicio] = useState<string | null>(null);
  const [avisoAjuste, setAvisoAjuste] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [salvandoLocal, setSalvandoLocal] = useState(false);
  const [revisao, setRevisao] = useState<{ inicio: string; aceite: string | null; desatualizada?: boolean } | null>(null);
  const idAceite = useId();
  let planoRevisao: ReturnType<typeof prepararRevisaoReagendamento> | null = null;
  if (revisao) {
    try { planoRevisao = prepararRevisaoReagendamento(programacoes, tarefaId, revisao.inicio); }
    catch { /* Uma base alterada não pode ser confirmada sem nova projeção válida. */ }
  }
  const confirmado = Boolean(planoRevisao && revisao?.aceite === planoRevisao.assinatura);
  if (revisao?.aceite && (!planoRevisao || revisao.aceite !== planoRevisao.assinatura)) {
    setRevisao({ ...revisao, aceite: null, desatualizada: true });
  }
  const [prevTarefaInfo, setPrevTarefaInfo] = useState(() => ({
    id: tarefaId,
    dataInicio,
  }));

  const avisoConflitoProjetado = useMemo(() => {
    if (!dataInicioRascunho || !dataCivilValida(dataInicioRascunho)) return "";
    const normalizada = proximoDiaUtilCivil(dataInicioRascunho);
    if (normalizada === dataInicio) return "";
    try {
      const plano = prepararRevisaoReagendamento(programacoes, tarefaId, normalizada, obrasPorId);
      return formatarResumoConflito(plano.projecao.conflitos);
    } catch {
      return "";
    }
  }, [dataInicioRascunho, dataInicio, programacoes, tarefaId, obrasPorId]);

  const inputDataInicioRef = useRef<HTMLInputElement>(null);
  const operacaoContador = useRef<number>(0);
  const envioEmAndamento = useRef(false);

  if (tarefaId !== prevTarefaInfo.id) {
    setPrevTarefaInfo({
      id: tarefaId,
      dataInicio,
    });
    setDataInicioRascunho(dataInicio);
    setErroDataInicio(null);
    setAvisoAjuste(null);
    setMensagemSucesso(null);
    setSalvandoLocal(false);
    setRevisao(null);
    setEdicaoLocal(atual => ({ versao: atual.versao + 1, suja: false }));
  } else if (dataInicio !== prevTarefaInfo.dataInicio) {
    setPrevTarefaInfo({
      id: tarefaId,
      dataInicio,
    });
    if (!revisao && !edicaoLocal.suja) setDataInicioRascunho(dataInicio);
  }
  if (!edicaoLocal.suja && !revisao && dataInicioRascunho !== dataInicio) setDataInicioRascunho(dataInicio);

  useEffect(() => {
    const contador = operacaoContador;
    return () => {
      contador.current += 1;
      envioEmAndamento.current = false;
    };
  }, []);

  const handleDataChange = (iso: string) => {
    setEdicaoLocal(atual => ({ versao: atual.versao + 1, suja: true }));
    setRevisao(null);
    setMensagemSucesso(null);

    if (!iso) {
      setDataInicioRascunho("");
      setAvisoAjuste(null);
      setErroDataInicio("Data inicial é obrigatória.");
      return;
    }

    if (!dataCivilValida(iso)) {
      setDataInicioRascunho(iso);
      setAvisoAjuste(null);
      setErroDataInicio("Data inicial inválida. Use o formato dd/mm/aaaa.");
      return;
    }

    setErroDataInicio(null);
    const normalizada = proximoDiaUtilCivil(iso);
    if (normalizada !== iso) {
      setDataInicioRascunho(normalizada);
      setAvisoAjuste("Data ajustada para a próxima segunda-feira útil.");
    } else {
      setDataInicioRascunho(iso);
      setAvisoAjuste(null);
    }
  };

  async function enviar(dataFinal: string, assinaturaRevisada?: string) {
    if (!canEdit || !onReagendar || envioEmAndamento.current || reagendamentoBloqueado ||
        reagendamentoFase !== "livre" || podeEditar?.() === false) return;
    envioEmAndamento.current = true;
    setRevisao(null);
    setSalvandoLocal(true);
    setErroDataInicio(null);
    setMensagemSucesso(null);
    const operacaoAtual = ++operacaoContador.current;
    const sessaoOrigem = capturarSessaoOperacional();
    const tarefaIdOrigem = tarefaId;
    const versaoEnviada = edicaoLocal.versao;

    try {
      const sucesso = await onReagendar(tarefaIdOrigem, dataFinal, assinaturaRevisada);
      if (!sessaoOperacionalVigente(sessaoOrigem) || operacaoContador.current !== operacaoAtual) {
        return;
      }
      if (sucesso === true) {
        setEdicaoLocal(atual => atual.versao === versaoEnviada ? { ...atual, suja: false } : atual);
        setMensagemSucesso("Data inicial atualizada com sucesso.");
      } else if (sucesso === false) {
        setErroDataInicio("Não foi possível atualizar a data inicial.");
      }
    } catch (erro) {
      if (sessaoOperacionalVigente(sessaoOrigem) && operacaoContador.current === operacaoAtual) {
        if (erro instanceof ErroRevisaoReagendamento) {
          setRevisao({ inicio: dataFinal, aceite: null, desatualizada: true });
          setErroDataInicio(erro.message);
        } else setErroDataInicio("Não foi possível atualizar a data inicial.");
      }
    } finally {
      if (sessaoOperacionalVigente(sessaoOrigem) && operacaoContador.current === operacaoAtual) {
        envioEmAndamento.current = false;
        setSalvandoLocal(false);
      }
    }
  }

  const handleSubmitReagendamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !onReagendar || envioEmAndamento.current || revisao || reagendamentoBloqueado || reagendamentoFase !== "livre" || podeEditar?.() === false) {
      return;
    }

    if (!dataInicioRascunho || dataInicioRascunho.trim() === "") {
      setErroDataInicio("Data inicial é obrigatória.");
      inputDataInicioRef.current?.focus();
      return;
    }

    if (!dataCivilValida(dataInicioRascunho)) {
      setErroDataInicio("Data inicial inválida. Use o formato dd/mm/aaaa.");
      inputDataInicioRef.current?.focus();
      return;
    }

    const dataFinal = proximoDiaUtilCivil(dataInicioRascunho);
    if (dataFinal !== dataInicioRascunho) {
      setDataInicioRascunho(dataFinal);
      setAvisoAjuste("Data ajustada para a próxima segunda-feira útil.");
    }

    if (dataFinal === dataInicio) {
      setErroDataInicio(null);
      setAvisoAjuste(null);
      setMensagemSucesso("Data inicial já está definida para este dia.");
      return;
    }

    try {
      const plano = prepararRevisaoReagendamento(programacoes, tarefaId, dataFinal);
      setErroDataInicio(null);
      if (plano.exigeConfirmacao) {
        setRevisao({ inicio: dataFinal, aceite: null });
        return;
      }
      await enviar(dataFinal);
    } catch {
      setErroDataInicio("Essa data não permite manter a duração da alocação. Escolha outra data.");
    }
  };

  return (
    <>
    <form onSubmit={handleSubmitReagendamento} className="pt-1 space-y-2">
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="gantt-input-data-inicio"
            className="text-[11px] font-medium text-muted-foreground block mb-1"
          >
            Novo início (dia útil)
          </label>
          <DatePickerBR
            ref={inputDataInicioRef}
            id="gantt-input-data-inicio"
            valor={dataInicioRascunho}
            invalido={Boolean(erroDataInicio)}
            disabled={!canEdit || salvandoLocal || reagendamentoBloqueado || reagendamentoFase !== "livre"}
            desabilitarFinsDeSemana
            ariaDescribedBy={
              erroDataInicio
                ? "gantt-data-inicio-hint gantt-data-inicio-erro"
                : "gantt-data-inicio-hint"
            }
            onChange={handleDataChange}
          />
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={
              !onReagendar ||
              salvandoLocal ||
              reagendamentoBloqueado ||
              reagendamentoFase !== "livre"
            }
            className="h-9 px-3.5 text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary-hover rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {salvandoLocal || reagendamentoFase === "salvando" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />
                <span>Salvando...</span>
              </>
            ) : reagendamentoFase === "sincronizando" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />
                <span>Sincronizando...</span>
              </>
            ) : (
              <span>Reagendar</span>
            )}
          </button>
        )}
      </div>

      <p id="gantt-data-inicio-hint" className="text-[11px] text-muted-foreground">
        Sábados e domingos ajustam automaticamente para a segunda-feira seguinte.
      </p>

      {avisoAjuste && !erroDataInicio && (
        <p
          role="status"
          aria-live="polite"
          className="text-[11px] font-medium text-info flex items-center gap-1"
        >
          <span>{avisoAjuste}</span>
        </p>
      )}

      {erroDataInicio && (
        <p
          id="gantt-data-inicio-erro"
          role="alert"
          aria-live="assertive"
          className="text-[11px] font-medium text-destructive flex items-center gap-1"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{erroDataInicio}</span>
        </p>
      )}

      {mensagemSucesso && !erroDataInicio && (
        <p
          role="status"
          aria-live="polite"
          className="text-[11px] font-medium text-success flex items-center gap-1"
        >
          <span>{mensagemSucesso}</span>
        </p>
      )}

      {avisoConflitoProjetado && !erroDataInicio && (
        <AlertBanner
          variante="warning"
          icone={<AlertTriangle className="w-4 h-4" />}
          className="p-2.5 border-transparent"
        >
          <span className="font-semibold">Conflito de agenda:</span> {avisoConflitoProjetado}.
        </AlertBanner>
      )}

      {avisoReagendamento && (
        <AlertBanner
          variante="warning"
          icone={<AlertTriangle className="w-4 h-4" />}
          className="p-2.5 border-transparent"
        >
          {avisoReagendamento}
        </AlertBanner>
      )}

      {(salvandoLocal || reagendamentoFase !== "livre") && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-xs text-info"
        >
          {reagendamentoFase === "recuperacao" ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" />
              <span className="text-warning">Em recuperação. Aguardando sincronização com o servidor...</span>
            </>
          ) : reagendamentoFase === "sincronizando" ? (
            <>
              <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin shrink-0" />
              <span>Sincronizando cronograma com o servidor...</span>
            </>
          ) : (
            <>
              <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin shrink-0" />
              <span>Salvando nova data da alocação...</span>
            </>
          )}
        </div>
      )}
    </form>
    <ConfirmDialog
      isOpen={Boolean(revisao)}
      titulo="Revisar participações parciais"
      descricao="O reagendamento desloca os vínculos abaixo. Confira as novas datas antes de confirmar."
      labelConfirmar="Confirmar reagendamento"
      variant="warning"
      confirmarBloqueado={!confirmado || reagendamentoBloqueado || reagendamentoFase !== "livre" || !canEdit || podeEditar?.() === false}
      onClose={() => { setRevisao(null); setErroDataInicio(null); }}
      onConfirm={() => {
        if (!revisao || !planoRevisao || !confirmado) return;
        void enviar(revisao.inicio, planoRevisao.assinatura);
      }}
      conteudo={<div className="w-full space-y-3 text-sm text-left">
        {planoRevisao?.projecao.alteradas.map(p => <div key={p.id}>
          <strong>Obra {p.obraId}</strong>
          {p.equipe.integrantes.map(i => <p key={i.usuarioId}>
            {i.nome}: {formatarDataBR(i.dataEntrada)} a {formatarDataBR(i.dataSaida)}
          </p>)}
        </div>)}
        {(!planoRevisao || revisao?.desatualizada) &&
          <p role="alert">O cronograma mudou. Revise novamente as participações antes de confirmar.</p>}
        <div className="flex items-center gap-2 min-h-12">
          <input id={idAceite} name="revisaoParciais" type="checkbox" checked={confirmado}
            onChange={e => {
              const aceite = e.target.checked && planoRevisao ? planoRevisao.assinatura : null;
              setRevisao(atual => atual ? { ...atual, aceite, desatualizada: false } : null);
            }} />
          <label htmlFor={idAceite}>Revisei as datas de participação</label>
        </div>
      </div>}
    />
    </>
  );
}
