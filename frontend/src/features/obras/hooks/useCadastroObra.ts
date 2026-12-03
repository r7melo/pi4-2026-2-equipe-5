import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast as sonnerToast } from "sonner";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { capturarSessaoOperacional, erroDaSessaoAnterior, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { novaObraSchema, type NovaObraFormData, type NovaObraInput, type CriarObraPayload } from "../types/obrasCadastro";
import type { ClienteCadastro } from "../types/clientes";
import { useCriarObra } from "./useObras";
import { useClientes } from "./useClientes";

export function useCadastroObra() {
  const navigate = useNavigate();
  const criarObraMutation = useCriarObra();
  const [redirecionando, setRedirecionando] = useState(false);
  const catalogo = useClientes();
  const listaClientes = catalogo.data ?? [];
  const catalogoAplicado = useRef(false);
  const montadoRef = useRef(true);
  const enviandoRef = useRef(false);
  const timerNavegacaoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      enviandoRef.current = false;
      if (timerNavegacaoRef.current !== null) {
        clearTimeout(timerNavegacaoRef.current);
        timerNavegacaoRef.current = null;
      }
    };
  }, []);

  const formulario = useForm<NovaObraInput, unknown, NovaObraFormData>({
    resolver: zodResolver(novaObraSchema),
    mode: "onBlur",
    defaultValues: {
      clienteId: undefined,
      clienteNome: "",
      cidade: "",
      endereco: "",
      categoria: "Residencial",
      quantidadePaineis: undefined,
      quantidadeInversores: 1,
      descricao: "",
      dataInicioEstimada: "",
      dataFimEstimada: "",
      prazoContratualDias: 30,
    },
  });
  const { setValue, setError, clearErrors, control } = formulario;
  const clienteId = useWatch({ control, name: "clienteId" });
  const clienteIdSelecionado = typeof clienteId === "number" ? clienteId : undefined;
  const aplicarCliente = useCallback((cliente: ClienteCadastro, validar: boolean) => {
    setValue("clienteNome", cliente.nome, { shouldValidate: validar });
    setValue("cidade", cliente.cidade ?? "", { shouldValidate: validar });
    setValue("endereco", cliente.endereco ?? "", { shouldValidate: validar });
  }, [setValue]);

  useEffect(() => {
    const primeiro = catalogo.data?.[0];
    if (!primeiro || catalogoAplicado.current) return;
    catalogoAplicado.current = true;
    setValue("clienteId", primeiro.id);
    aplicarCliente(primeiro, false);
  }, [catalogo.data, setValue, aplicarCliente]);

  function selecionarCliente(id: number) {
    const idValido = Number.isFinite(id) && id > 0 ? id : undefined;
    setValue("clienteId", idValido, { shouldValidate: true });
    const cliente = listaClientes.find((item) => item.id === idValido);
    if (cliente) {
      aplicarCliente(cliente, true);
      clearErrors(["cidade", "endereco"]);
    }
  }

  const onSubmit = async (dados: NovaObraFormData) => {
    if (!dados.endereco?.trim()) {
      setError("endereco", {
        type: "manual",
        message: "Informe o endereço da obra",
      });
      return;
    }
    const origem = contextoDemonstracao();
    const sessao = capturarSessaoOperacional();
    try {
      const payload: CriarObraPayload = {
        clienteId: dados.clienteId,
        endereco: dados.endereco?.trim() || "",
        categoria: dados.categoria,
        quantidadePaineis: Number(dados.quantidadePaineis),
        quantidadeInversores: Number(dados.quantidadeInversores ?? 1),
        descricao: dados.descricao?.trim() || undefined,
        dataInicioEstimada: dados.dataInicioEstimada,
        dataFimEstimada: dados.dataFimEstimada,
        prazoContratualDias: Number(dados.prazoContratualDias),
      };

      await criarObraMutation.mutateAsync(payload, undefined, sessao);
      if (
        !montadoRef.current ||
        !sessaoOperacionalVigente(sessao) ||
        !contextoDemonstracaoVigente(origem)
      ) {
        enviandoRef.current = false;
        return;
      }

      setRedirecionando(true);
      sonnerToast.success("Obra cadastrada com sucesso!");

      if (timerNavegacaoRef.current !== null) {
        clearTimeout(timerNavegacaoRef.current);
      }
      timerNavegacaoRef.current = setTimeout(() => {
        timerNavegacaoRef.current = null;
        if (
          !montadoRef.current ||
          !sessaoOperacionalVigente(sessao) ||
          !contextoDemonstracaoVigente(origem)
        ) {
          if (montadoRef.current) {
            enviandoRef.current = false;
            setRedirecionando(false);
          }
          return;
        }
        void navigate("/kanban");
      }, 700);
    } catch (erro: unknown) {
      enviandoRef.current = false;
      if (
        !montadoRef.current ||
        !contextoDemonstracaoVigente(origem) ||
        !sessaoOperacionalVigente(sessao) ||
        erroDaSessaoAnterior(erro)
      ) {
        return;
      }
      console.error("Falha ao criar obra:", erro);
      const errObj = erro as { response?: { data?: { error?: { message?: string } } } };
      const mensagem =
        errObj?.response?.data?.error?.message ||
        (erro instanceof Error ? erro.message : "Erro ao cadastrar obra. Tente novamente.");
      sonnerToast.error(mensagem);
    }
  };
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviandoRef.current || redirecionando) return;
    // Reservar antes do resolver evita duas execuções concorrentes de isSubmitting no React Hook Form.
    enviandoRef.current = true;
    try {
      await formulario.handleSubmit(onSubmit)(evento);
    } finally {
      if (timerNavegacaoRef.current === null) enviandoRef.current = false;
    }
  }

  return {
    catalogo, clientes: listaClientes, formulario, selecionarCliente, clienteIdSelecionado,
    enviar: (evento: FormEvent<HTMLFormElement>) => { void enviar(evento); },
    ocupado: formulario.formState.isSubmitting || redirecionando,
  };
}
