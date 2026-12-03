import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { CustosObra } from "@/shared/types/relatorios";
import { capturarSessaoOperacional, deveExibirErroLocal, erroDaSessaoAnterior, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { calcularPreviaMargem, validarEConstruirPayloadCustos, type ValoresLancamentoCustos } from "../lib/lancamentoCustos";
import { extrairMensagemErroApi, MENSAGEM_ERRO_ENVIO_CUSTOS } from "../lib/errosFinanceiro";
import { useAtualizarCustosObra } from "./useCustosObra";

export function useLancamentoCustos(obraId: number, custos: CustosObra | null | undefined, onClose: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const montado = useRef(false);
  const tentativa = useRef(0);
  const ocupado = useRef(false);
  const mutacao = useAtualizarCustosObra(obraId);
  const formulario = useForm<ValoresLancamentoCustos>({
    defaultValues: {
      valorObra: custos?.valorObra != null ? String(custos.valorObra) : "",
      custoMaoObra: custos?.custoMaoObra != null ? String(custos.custoMaoObra) : "",
      custoInsumos: custos?.custoInsumos != null ? String(custos.custoInsumos) : "",
      dataConfirmacaoPagamento: custos?.dataConfirmacaoPagamento ?? "",
    },
  });
  const valores = useWatch({ control: formulario.control });
  const previa = calcularPreviaMargem(obraId, valores);

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; tentativa.current += 1; ocupado.current = false; };
  }, []);

  function fechar() {
    if (!ocupado.current) onClose();
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado.current) return;
    // O resolver do formulário é assíncrono: reservar antes dele impede dois POSTs no mesmo turno.
    ocupado.current = true;
    const id = ++tentativa.current;
    const sessao = capturarSessaoOperacional();
    const origem = contextoDemonstracao();
    const vigente = () => montado.current && tentativa.current === id && sessaoOperacionalVigente(sessao) && contextoDemonstracaoVigente(origem);
    try {
      await formulario.handleSubmit(async dados => {
        if (!vigente()) return;
        setErro(null);
        const validacao = validarEConstruirPayloadCustos(dados, custos);
        if (!validacao.ok) { setErro(validacao.erro); return; }
        setSalvando(true);
        try {
          await mutacao.mutateAsync(validacao.payload, undefined, sessao);
          if (!vigente()) return;
          toast.success("Custos e valores da obra atualizados com sucesso!");
          onClose();
        } catch (falha) {
          if (!vigente() || erroDaSessaoAnterior(falha)) return;
          if (!deveExibirErroLocal(falha)) { onClose(); return; }
          setErro(extrairMensagemErroApi(falha, MENSAGEM_ERRO_ENVIO_CUSTOS));
        }
      })(evento);
    } finally {
      if (tentativa.current === id) {
        ocupado.current = false;
        if (montado.current) setSalvando(false);
      }
    }
  }

  return { formulario, previa, erro, salvando, fechar, enviar: (evento: FormEvent<HTMLFormElement>) => { void enviar(evento); } };
}
