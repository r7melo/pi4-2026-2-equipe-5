import { useId, useRef, useState, type FormEvent } from "react";
import { formatarCpfCnpj, formatarTelefone } from "@/shared/lib/validacoesDocumento";
import type { Cliente } from "@/shared/types/clientes";
import { validarFormularioCliente, type CampoValidacaoCliente } from "../lib/validacaoCliente";
import { useCriarCliente, useEditarCliente } from "./useClientes";
import { extrairMensagemErroCliente } from "../services/clientes";

interface EditorClienteProps {
  clienteEdicao?: Cliente;
  onClose: () => void;
  onSucesso?: (mensagem: string) => void;
}

export function useEditorCliente({ clienteEdicao, onClose, onSucesso }: EditorClienteProps) {
  const emEdicao = Boolean(clienteEdicao);
  const criarMutation = useCriarCliente();
  const editarMutation = useEditarCliente();
  const emSubmissaoRef = useRef(false);

  const [dados, setDados] = useState(() => ({
    nome: clienteEdicao?.nome ?? "",
    cpfCnpj: clienteEdicao?.cpfCnpj ? formatarCpfCnpj(clienteEdicao.cpfCnpj) : "",
    cidade: clienteEdicao?.cidade ?? "",
    endereco: clienteEdicao?.endereco ?? "",
    telefone: clienteEdicao?.telefone ? formatarTelefone(clienteEdicao.telefone) : "",
    email: clienteEdicao?.email ?? "",
  }));
  const [erroCampo, setErroCampo] = useState<{
    campo?: CampoValidacaoCliente;
    mensagem: string;
  } | null>(null);

  const baseId = useId();
  const ids: Record<CampoValidacaoCliente, string> = {
    nome: `${baseId}-nome`,
    cpfCnpj: `${baseId}-cpfcnpj`,
    cidade: `${baseId}-cidade`,
    endereco: `${baseId}-endereco`,
    telefone: `${baseId}-telefone`,
    email: `${baseId}-email`,
  };
  const salvando = criarMutation.isPending || editarMutation.isPending;

  function alterarCampo(campo: CampoValidacaoCliente, valor: string) {
    const formatado = campo === "cpfCnpj" ? formatarCpfCnpj(valor)
      : campo === "telefone" ? formatarTelefone(valor) : valor;
    setDados(atual => ({ ...atual, [campo]: formatado }));
    setErroCampo(atual => atual?.campo === campo ? null : atual);
  }

  function fechar() {
    if (!salvando && !emSubmissaoRef.current) onClose();
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (salvando || emSubmissaoRef.current) return;

    const validacao = validarFormularioCliente(dados);

    if (!validacao.ok) {
      setErroCampo(validacao.falha);
      document.getElementById(ids[validacao.falha.campo])?.focus();
      return;
    }

    setErroCampo(null);
    emSubmissaoRef.current = true;

    try {
      if (clienteEdicao) {
        await editarMutation.mutateAsync({
          id: clienteEdicao.id,
          payload: validacao.dados,
        });
        onSucesso?.(`Cliente "${validacao.dados.nome}" atualizado com sucesso.`);
      } else {
        await criarMutation.mutateAsync(validacao.dados);
        onSucesso?.(`Cliente "${validacao.dados.nome}" cadastrado com sucesso.`);
      }
      onClose();
    } catch (erro) {
      setErroCampo({
        mensagem: extrairMensagemErroCliente(
          erro,
          "Não foi possível salvar os dados do cliente."
        ),
      });
    } finally {
      emSubmissaoRef.current = false;
    }
  };

  return { dados, ids, erroCampo, salvando, emEdicao, alterarCampo, salvar: handleSubmit, fechar };
}
