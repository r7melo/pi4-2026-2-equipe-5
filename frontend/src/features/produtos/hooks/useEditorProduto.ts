import { useId, useRef, useState, type FormEvent } from "react";
import type { Produto } from "@/shared/types/produtos";
import {
  validarFormularioProduto,
  type CampoValidacaoProduto,
  type EntradaValidacaoProduto,
} from "../lib/validacaoProduto";
import { extrairMensagemErroProduto } from "../services/produtos";
import { useCriarProduto, useEditarProduto } from "./useProdutos";

interface EditorProdutoProps {
  produtoEdicao?: Produto;
  onClose: () => void;
  onSucesso?: (mensagem: string) => void;
}

function formatarPrecoParaCampo(preco?: number): string {
  if (typeof preco !== "number" || !Number.isFinite(preco)) return "";
  return preco.toFixed(2).replace(".", ",");
}

export function useEditorProduto({ produtoEdicao, onClose, onSucesso }: EditorProdutoProps) {
  const criar = useCriarProduto();
  const editar = useEditarProduto();
  const enviando = useRef(false);
  const [dados, setDados] = useState<EntradaValidacaoProduto>(() => ({
    nome: produtoEdicao?.nome ?? "",
    tipo: produtoEdicao?.tipo ?? "",
    unidade: produtoEdicao?.unidade ?? "un",
    precoUnitario: formatarPrecoParaCampo(produtoEdicao?.precoUnitario),
    ativo: produtoEdicao?.ativo ?? true,
  }));
  const [erroCampo, setErroCampo] = useState<{
    campo?: CampoValidacaoProduto;
    mensagem: string;
  } | null>(null);
  const baseId = useId();
  const ids: Record<CampoValidacaoProduto, string> = {
    nome: `${baseId}-nome`,
    tipo: `${baseId}-tipo`,
    unidade: `${baseId}-unidade`,
    precoUnitario: `${baseId}-preco`,
  };
  const salvando = criar.isPending || editar.isPending;

  function alterarCampo<K extends keyof EntradaValidacaoProduto>(campo: K, valor: EntradaValidacaoProduto[K]) {
    setDados(atual => ({ ...atual, [campo]: valor }));
    setErroCampo(atual => atual?.campo === campo ? null : atual);
  }

  function fechar() {
    if (!salvando && !enviando.current) onClose();
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (salvando || enviando.current) return;
    const validacao = validarFormularioProduto(dados);
    if (!validacao.ok) {
      setErroCampo(validacao.falha);
      document.getElementById(ids[validacao.falha.campo])?.focus();
      return;
    }

    setErroCampo(null);
    enviando.current = true;
    try {
      if (produtoEdicao) {
        await editar.mutateAsync({ id: produtoEdicao.id, payload: validacao.dados });
        onSucesso?.(`Produto "${validacao.dados.nome}" atualizado com sucesso.`);
      } else {
        await criar.mutateAsync(validacao.dados);
        onSucesso?.(`Produto "${validacao.dados.nome}" cadastrado no catálogo.`);
      }
      onClose();
    } catch (erro) {
      setErroCampo({ mensagem: extrairMensagemErroProduto(erro, "Não foi possível salvar o produto no catálogo.") });
    } finally {
      enviando.current = false;
    }
  }

  return { dados, ids, erroCampo, salvando, emEdicao: Boolean(produtoEdicao), alterarCampo, salvar, fechar };
}
