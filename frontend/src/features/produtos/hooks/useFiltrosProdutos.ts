import { useDeferredValue, useMemo, useState } from "react";
import type { Produto } from "@/shared/types/produtos";
import { TIPOS_PRODUTO_CANONICOS } from "../lib/validacaoProduto";
import type { StatusFiltroProduto } from "../types/gestaoProdutosUI";
import { useProdutos } from "./useProdutos";

const PRODUTOS_VAZIOS: Produto[] = [];

export function useFiltrosProdutos(podeGerenciar: boolean) {
  const [buscaNome, setBuscaNome] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<StatusFiltroProduto>("ativos");
  const buscaDebounced = useDeferredValue(buscaNome);
  const consulta = useProdutos({
    nome: buscaDebounced,
    tipo: filtroTipo,
    incluirInativos: podeGerenciar && filtroStatus !== "ativos",
  });
  const produtosConsultados = consulta.data ?? PRODUTOS_VAZIOS;
  const produtos = useMemo(
    () => podeGerenciar && filtroStatus === "inativos"
      ? produtosConsultados.filter(produto => !produto.ativo)
      : produtosConsultados,
    [produtosConsultados, podeGerenciar, filtroStatus]
  );
  const categoriasDisponiveis = useMemo(() => {
    const conjunto = new Set<string>(TIPOS_PRODUTO_CANONICOS);
    if (filtroTipo) conjunto.add(filtroTipo);
    for (const item of produtos) {
      if (item.tipo?.trim()) conjunto.add(item.tipo.trim());
    }
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [produtos, filtroTipo]);
  const possuiFiltrosAtivos = Boolean(
    buscaNome.trim() || filtroTipo || (podeGerenciar && filtroStatus !== "ativos")
  );
  function limparFiltros() {
    setBuscaNome("");
    setFiltroTipo("");
    setFiltroStatus("ativos");
  }
  return {
    consulta, produtos, categoriasDisponiveis, possuiFiltrosAtivos,
    buscaNome, setBuscaNome, filtroTipo, setFiltroTipo, filtroStatus, setFiltroStatus, limparFiltros,
  };
}
