import { useMemo, useState } from "react";
import { toast } from "sonner";
import { deveExibirErroLocal, statusHttp } from "@/shared/lib/sessaoOperacao";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import { podeExcluirMaterial, statusPermitidosLote, planejarLoteStatus, MENSAGEM_MATERIAL_JA_COMPRADO } from "@/shared/constants/statusLogistico";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useMateriais, useProdutosCatalogoAtivos, useAtualizarStatusMaterial, useLoteMateriais } from "./useMateriais";
import { MENSAGEM_ERRO_403_MATERIAL } from "./useSessaoMontadaMaterial";
import { useSelecaoMateriais } from "./useSelecaoMateriais";
import { useEditorMaterial } from "./useEditorMaterial";
import { useSalvarMaterial } from "./useSalvarMaterial";
import type { ValidadeInputMaterial } from "../lib/validacaoMaterial";
import type { LoteMateriais } from "../types/gestaoMateriais";
import { AvancoMaterialInterrompido } from "../services/materiais";

export function usePainelMateriais(obraId: number, somenteLeitura: boolean, podeAlterarStatus: boolean) {
  const podeEditar = !somenteLeitura;
  const podeMudarStatus = podeEditar && podeAlterarStatus;
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeVerValores = perfil === "Administrador" || perfil === "Financeiro";

  const { data: materiais, isLoading, isError, refetch } = useMateriais(obraId);
  const { salvar, criando, editando, operacao } = useSalvarMaterial(obraId);
  const { mutateAsync: atualizarStatus, isPending: mudandoStatus } = useAtualizarStatusMaterial();
  const { mutateAsync: executarLote, isPending: lotePendente } = useLoteMateriais();
  const ocupado = criando || editando || mudandoStatus || lotePendente;
  const { vigente, iniciarOperacao, liberarOperacao, informarErro } = operacao;
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [itemEmEdicao, setItemEmEdicao] = useState<Material | null>(null);
  const editor = useEditorMaterial();
  const { formProdutoId, setFormProdutoId, formTipo, setFormTipo, formQuantidade, setFormQuantidade,
    formStatus, setFormStatus, falha, limparFalhaCampo } = editor;
  const { data: produtosCatalogo = [], isLoading: carregandoCatalogo, isError: erroCatalogo, refetch: recarregarCatalogo } = useProdutosCatalogoAtivos(
    podeEditar && formularioAberto && !itemEmEdicao
  );

  const [dialogoExclusaoAberto, setDialogoExclusaoAberto] = useState(false);
  const [idsParaExcluir, setIdsParaExcluir] = useState<number[]>([]);
  const [preservadosExclusao, setPreservadosExclusao] = useState(0);
  const [loteStatus, setLoteStatus] = useState<{ ids: number[]; destino: StatusLogistico } | null>(null);

  const listaMateriais = useMemo(() => materiais || [], [materiais]);
  const { itensSelecionados, selecionados, todosSelecionados, temSelecao, limparSelecao,
    removerConcluidos, toggleSelecionarTodos, toggleSelecionarItem } = useSelecaoMateriais(listaMateriais);
  const etapasPermitidas = statusPermitidosLote(selecionados);
  const exclusaoPermitida = selecionados.some(m => podeExcluirMaterial(perfil, m));
  const planoStatus = loteStatus
    ? planejarLoteStatus(listaMateriais.filter(m => loteStatus.ids.includes(m.id)), loteStatus.destino)
    : null;
  const abrirFormCriacao = () => {
    editor.reiniciar();
    setItemEmEdicao(null);
    setFormularioAberto(prev => !prev);
  };
  const abrirFormEdicao = (mat: Material) => {
    editor.reiniciar(mat);
    setItemEmEdicao(mat);
    setFormularioAberto(true);
  };
  const fecharFormulario = () => {
    editor.reiniciar();
    setFormularioAberto(false);
    setItemEmEdicao(null);
  };
  const handleSalvarFormulario = async (validadeQuantidade?: ValidadeInputMaterial) => {
    if (!podeEditar || ocupado) return;
    const dados = editor.validar(produtosCatalogo, validadeQuantidade);
    if (dados && await salvar(dados, itemEmEdicao, podeMudarStatus)) fecharFormulario();
  };

  const handleAlterarStatusIndividual = async (id: number, novoStatus: StatusLogistico) => {
    if (!podeMudarStatus || ocupado) return;
    const sessao = iniciarOperacao(true);
    if (sessao === undefined) return;
    try {
      await atualizarStatus({ id, statusLogistico: novoStatus, obraId }, undefined, sessao);
      if (vigente(sessao)) toast.success("Status do insumo atualizado com sucesso");
    } catch (erro) {
      informarErro(erro, sessao, "Não foi possível salvar os materiais. Tente novamente.");
    } finally {
      liberarOperacao();
    }
  };

  const processarLote = async (lote: LoteMateriais) => {
    if (!podeEditar || ocupado) return;
    if (lote.acao === "status" && !podeMudarStatus) return;
    if (lote.ids.length === 0) return;
    const itens = listaMateriais.filter(m => lote.ids.includes(m.id));
    if (itens.length !== lote.ids.length) { void refetch(); return; }
    if (lote.acao === "excluir" && !itens.every(m => podeExcluirMaterial(perfil, m))) {
      toast.warning(MENSAGEM_MATERIAL_JA_COMPRADO); return;
    }
    if (lote.acao === "status" && planejarLoteStatus(itens, lote.statusLogistico).alterar.length !== itens.length) {
      toast.warning("A etapa de alguns insumos mudou. Confira o lote antes de continuar."); return;
    }

    const sessao = iniciarOperacao(true);
    if (sessao === undefined) return;

    try {
      const resultados = await executarLote(lote, undefined, sessao);
      if (!vigente(sessao)) return;
      const falhados = lote.ids.filter((_, i) => resultados[i].status === "rejected");
      const sucessos = lote.ids.length - falhados.length;
      const concluidos = new Set(lote.ids.filter((_, i) => resultados[i].status === "fulfilled"));
      removerConcluidos(concluidos);

      if (falhados.length) {
        const parciais = resultados.flatMap(r => r.status === "rejected" && r.reason instanceof AvancoMaterialInterrompido ? [r.reason.message] : []);
        const conflitoCompra = resultados.some(r => r.status === "rejected" && statusHttp(r.reason) === 409);
        const apenas403Visivel =
          sucessos === 0 &&
          resultados.every(
            (r) =>
              r.status === "rejected" &&
              statusHttp(r.reason) === 403 &&
              deveExibirErroLocal(r.reason)
          );
        if (parciais.length) {
          toast.warning(`${sucessos} concluídos. ${falhados.length} não chegaram ao destino. Os itens pendentes continuam selecionados.`);
          parciais.forEach(mensagem => toast.warning(mensagem));
        } else if (apenas403Visivel) {
          toast.error(MENSAGEM_ERRO_403_MATERIAL);
        } else if (conflitoCompra) {
          toast.warning(`${sucessos} concluídos. ${MENSAGEM_MATERIAL_JA_COMPRADO}`);
        } else {
          toast.warning(
            `${sucessos} concluídos. ${falhados.length} falharam. Tente novamente os itens selecionados.`
          );
        }
      } else {
        toast.success(
          lote.acao === "excluir"
            ? "Insumos removidos com sucesso"
            : "Insumos atualizados com sucesso"
        );
      }
      setDialogoExclusaoAberto(false);
      setIdsParaExcluir([]);
      setLoteStatus(null);
    } catch (erro) {
      informarErro(erro, sessao, "Não foi possível salvar os materiais. Tente novamente.");
    } finally {
      liberarOperacao();
    }
  };

  const handleAplicarStatusEmLote = (statusLogistico: StatusLogistico) => {
    setLoteStatus({ ids: selecionados.map(m => m.id), destino: statusLogistico });
  };

  const solicitarExclusaoIndividual = (id: number) => {
    if (!listaMateriais.some(m => m.id === id && podeExcluirMaterial(perfil, m))) return;
    setIdsParaExcluir([id]);
    setPreservadosExclusao(0);
    setDialogoExclusaoAberto(true);
  };

  const solicitarExclusaoLote = () => {
    if (!exclusaoPermitida) return;
    const elegiveis = selecionados.filter(m => podeExcluirMaterial(perfil, m));
    setIdsParaExcluir(elegiveis.map(m => m.id));
    setPreservadosExclusao(selecionados.length - elegiveis.length);
    setDialogoExclusaoAberto(true);
  };

  const executarExclusao = () => {
    void processarLote({ ids: [...idsParaExcluir], obraId, acao: "excluir" });
  };

  return {
    ocupado,
    consulta: {
      isLoading, isError, refetch, listaMateriais,
    },
    permissoes: {
      podeEditar, podeMudarStatus, perfil, podeVerValores,
    },
    selecao: {
      todosSelecionados, toggleSelecionarTodos, temSelecao, itensSelecionados, limparSelecao,
      toggleSelecionarItem,
    },
    formulario: {
      formularioAberto, abrirFormCriacao, itemEmEdicao, produtosCatalogo, carregandoCatalogo, erroCatalogo,
      recarregarCatalogo, formProdutoId, setFormProdutoId, setFormTipo, formTipo, formQuantidade,
      setFormQuantidade, formStatus, setFormStatus, criando, editando, falha, limparFalhaCampo,
      handleSalvarFormulario, fecharFormulario, abrirFormEdicao,
    },
    lote: {
      lotePendente, solicitarExclusaoIndividual, etapasPermitidas, exclusaoPermitida,
      handleAplicarStatusEmLote, solicitarExclusaoLote, loteStatus, setLoteStatus, planoStatus,
      processarLote, dialogoExclusaoAberto, setDialogoExclusaoAberto, idsParaExcluir, preservadosExclusao,
      executarExclusao,
    },
    status: {
      handleAlterarStatusIndividual, mudandoStatus,
    },
  };
}
