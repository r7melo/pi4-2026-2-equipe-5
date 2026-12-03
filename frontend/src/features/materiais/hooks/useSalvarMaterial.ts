import { toast } from "sonner";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { statusHttp } from "@/shared/lib/sessaoOperacao";
import type { Material } from "@/shared/types/materiais";
import { montarAlteracaoMaterial, type DadosEditorMaterial } from "../lib/editorMaterial";
import { AvancoMaterialInterrompido } from "../services/materiais";
import { podeGerenciarCadastroMaterial } from "@/shared/constants/statusLogistico";
import { useAdicionarMaterial, useAtualizarDadosMaterial } from "./useMateriais";
import { useSessaoMontadaMaterial } from "./useSessaoMontadaMaterial";

export function useSalvarMaterial(obraId: number) {
  const perfil = useAuthStore(s => s.usuario?.perfil?.nomePerfil);
  const adicionar = useAdicionarMaterial();
  const atualizar = useAtualizarDadosMaterial();
  const operacao = useSessaoMontadaMaterial();
  const salvar = async (dados: DadosEditorMaterial, material: Material | null | undefined, podeAlterarStatus: boolean): Promise<boolean> => {
    if (!podeGerenciarCadastroMaterial(perfil)) return false;
    const sessao = operacao.iniciarOperacao();
    if (sessao === undefined) return false;
    try {
      if (material) {
        const payload = montarAlteracaoMaterial(material, dados, perfil, podeAlterarStatus);
        if (!Object.keys(payload).length) return operacao.vigente(sessao);
        await atualizar.mutateAsync({ id: material.id, obraId, payload }, undefined, sessao);
      } else {
        await adicionar.mutateAsync({ obraId, payload: { produtoId: dados.produtoId, quantidade: dados.quantidade } }, undefined, sessao);
      }
      if (!operacao.vigente(sessao)) return false;
      toast.success(material ? "Insumo atualizado com sucesso" : "Material registrado com sucesso");
      return true;
    } catch (erro) {
      operacao.informarErro(erro, sessao, material ? "Erro ao atualizar insumo" : "Erro ao registrar material");
      return operacao.vigente(sessao) && (statusHttp(erro) === 409 || erro instanceof AvancoMaterialInterrompido);
    } finally { operacao.liberarOperacao(); }
  };
  return { salvar, criando: adicionar.isPending, editando: atualizar.isPending, operacao };
}
