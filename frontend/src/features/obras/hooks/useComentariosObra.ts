import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMutacaoSessao as useMutation } from "@/shared/hooks/useMutacaoSessao";
import { capturarSessaoOperacional, deveExibirErroLocal, exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import type { ComentarioObra } from "@/shared/types/obras";
import { listarComentarios, adicionarComentario, editarComentario, excluirComentario } from "../services/comentariosObra";

export function useComentariosObra(id: number) {
  return useQuery({
    queryKey: ["comentarios", id],
    queryFn: () => listarComentarios(id),
    staleTime: 1000 * 30,
    enabled: !!id,
  });
}

export function useAdicionarComentario() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ obraId, descricao }: { obraId: number; descricao: string }, sessao) => {
      const resposta = await adicionarComentario(obraId, descricao, sessao);
      exigirSessaoOperacional(sessao);
      return resposta;
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["comentarios", variables.obraId] });
      toast.success("Comentário adicionado");
    },
    onError: (erro) => {
      if (!deveExibirErroLocal(erro)) return;
      toast.error("Erro ao adicionar comentário");
    },
  });
}

export function useEditarComentario() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      { id, descricao }: { id: number; obraId: number; descricao: string },
      sessao
    ) => {
      const resposta = await editarComentario(id, descricao, sessao);
      exigirSessaoOperacional(sessao);
      return resposta;
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["comentarios", variables.obraId] });
      toast.success("Comentário atualizado");
    },
    onError: (erro) => {
      if (!deveExibirErroLocal(erro)) return;
      toast.error("Não foi possível atualizar o comentário.");
    },
  });
}

export function useExcluirComentario() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: number; obraId: number }, sessao) => {
      await excluirComentario(id, sessao);
      exigirSessaoOperacional(sessao);
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["comentarios", variables.obraId] });
      toast.success("Comentário excluído");
    },
    onError: (erro) => {
      if (!deveExibirErroLocal(erro)) return;
      toast.error("Não foi possível excluir o comentário.");
    },
  });
}

export function useGestaoComentariosObra(obraId: number) {
  const addComentario = useAdicionarComentario();
  const editarComentarioMutation = useEditarComentario();
  const excluirComentarioMutation = useExcluirComentario();
  const [novoComentario, setNovoComentario] = useState("");
  const [edicao, setEdicao] = useState<{ id: number; texto: string } | null>(null);
  const [comentarioParaExcluir, setComentarioParaExcluir] = useState<ComentarioObra | null>(null);
  const montado = useRef(false);
  const escrevendo = useRef(false);
  const editando = useRef(false);
  const excluindo = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);
  const vigente = (sessao: number) => montado.current && sessaoOperacionalVigente(sessao);

  function handleComentar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviarComentario();
  }

  async function enviarComentario() {
    if (!novoComentario.trim() || escrevendo.current) return;
    escrevendo.current = true;
    const sessao = capturarSessaoOperacional();
    try {
      await addComentario.mutateAsync({ obraId, descricao: novoComentario.trim() }, undefined, sessao);
      if (vigente(sessao)) setNovoComentario("");
    } catch {
      // A mutação apresenta a falha; manter o texto permite nova tentativa.
    } finally {
      escrevendo.current = false;
    }
  }

  async function salvarEdicaoComentario(id: number) {
    if (!edicao?.texto.trim() || edicao.id !== id || editando.current) return;
    editando.current = true;
    const sessao = capturarSessaoOperacional();
    try {
      await editarComentarioMutation.mutateAsync({ id, obraId, descricao: edicao.texto.trim() }, undefined, sessao);
      if (vigente(sessao)) setEdicao(null);
    } catch {
      // A mutação apresenta a falha; a edição só é descartada em sucesso.
    } finally {
      editando.current = false;
    }
  }

  async function confirmarExclusaoComentario() {
    if (!comentarioParaExcluir || excluindo.current) return;
    excluindo.current = true;
    const sessao = capturarSessaoOperacional();
    try {
      await excluirComentarioMutation.mutateAsync({ id: comentarioParaExcluir.id, obraId }, undefined, sessao);
      if (vigente(sessao)) setComentarioParaExcluir(null);
    } catch {
      // A mutação apresenta a falha; manter a confirmação permite tentar novamente.
    } finally {
      excluindo.current = false;
    }
  }

  return {
    novoComentario, setNovoComentario, comentarioParaExcluir, setComentarioParaExcluir,
    comentarioEmEdicaoId: edicao?.id ?? null,
    textoEdicaoComentario: edicao?.texto ?? "",
    setTextoEdicaoComentario: (texto: string) => setEdicao((atual) => atual ? { ...atual, texto } : null),
    iniciarEdicaoComentario: (comentario: ComentarioObra) => setEdicao({ id: comentario.id, texto: comentario.descricao }),
    cancelarEdicaoComentario: () => setEdicao(null),
    addComentario, editarComentarioMutation, excluirComentarioMutation,
    handleComentar, salvarEdicaoComentario, confirmarExclusaoComentario,
  };
}
