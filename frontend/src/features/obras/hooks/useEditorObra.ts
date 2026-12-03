import { useEffect, useRef, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { dataCivilValida } from "@/shared/lib/datas/civil";
import { capturarSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import type { ObraDetalhe } from "@/shared/types/obras";
import { editarObraFormSchema, mapearValoresFormularioObra, mapearPayloadEdicaoObra, type EditarObraFormData } from "../lib/editarObraFormulario";
import { useEditarObra } from "./useObraDetalhe";

export function useEditorObra(obra: ObraDetalhe, onSalvo: () => void) {
  const mutacao = useEditarObra();
  const montado = useRef(false);
  const enviando = useRef(false);
  const formulario = useForm<EditarObraFormData>({
    resolver: zodResolver(editarObraFormSchema),
    defaultValues: mapearValoresFormularioObra(obra),
  });
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  async function salvar(dados: EditarObraFormData) {
    for (const campo of ["dataInicioEstimada", "dataFimEstimada"] as const) {
      const valor = dados[campo]?.trim();
      if (valor && !dataCivilValida(valor)) {
        formulario.setError(campo, { type: "manual", message: "Informe uma data válida no formato dd/mm/aaaa" });
        formulario.setFocus(campo);
        return;
      }
    }
    const sessao = capturarSessaoOperacional();
    try {
      await mutacao.mutateAsync({ id: obra.id, payload: mapearPayloadEdicaoObra(dados) }, undefined, sessao);
      if (montado.current && sessaoOperacionalVigente(sessao)) onSalvo();
    } catch {
      // A mutação apresenta a falha; o rascunho desta sessão permanece disponível.
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando.current) return;
    // O resolver do React Hook Form é assíncrono; reservar antes dele mantém isSubmitting de uma só execução.
    enviando.current = true;
    try {
      await formulario.handleSubmit(salvar)(evento);
    } finally {
      enviando.current = false;
    }
  }

  return {
    formulario,
    salvando: formulario.formState.isSubmitting,
    enviar: (evento: FormEvent<HTMLFormElement>) => { void enviar(evento); },
  };
}
