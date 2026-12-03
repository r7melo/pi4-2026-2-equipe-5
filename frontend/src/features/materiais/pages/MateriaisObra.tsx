import { useRef, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useMateriais, useObraContextoMateriais, useAtualizarStatusMaterial, useExcluirMaterial } from "../hooks/useMateriais";
import { useSessaoMontadaMaterial } from "../hooks/useSessaoMontadaMaterial";
import { ModalMaterial } from "../components/ModalMaterial";
import { ListaMateriaisObra } from "../components/ListaMateriaisObra";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { Button } from "@/shared/components/ui/Button";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { podeExcluirMaterial, podeAlterarStatusMaterialObra, podeGerenciarCadastroMaterial } from "@/shared/constants/statusLogistico";
import type { StatusLogistico, Material } from "@/shared/types/materiais";
import { statusHttp } from "@/shared/lib/sessaoOperacao";

export default function MateriaisObra() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const locationState = location.state as unknown;
  const obraId = Number(id);

  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeAlterarStatus = podeAlterarStatusMaterialObra(perfil);
  const podeAdicionar = podeGerenciarCadastroMaterial(perfil);
  const podeVerValores = perfil === "Administrador" || perfil === "Financeiro";

  const { data: materiais, isLoading, isError, error, refetch } = useMateriais(obraId);
  const { data: obra } = useObraContextoMateriais(obraId);

  const atualizarStatusMutation = useAtualizarStatusMaterial();
  const excluirMutation = useExcluirMaterial();
  const { vigente, iniciarOperacao, liberarOperacao, informarErro } = useSessaoMontadaMaterial();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [materialParaEditar, setMaterialParaEditar] = useState<Material | null>(null);
  const [materialParaExcluir, setMaterialParaExcluir] = useState<Material | null>(null);
  const origemExclusaoRef = useRef<HTMLButtonElement | null>(null);
  const handleAlterarStatus = async (
    materialId: number,
    novoStatus?: StatusLogistico,
    quantidadeUtilizada?: number | null
  ): Promise<boolean> => {
    if (!podeAlterarStatus) return false;
    // Sem trava global para permitir alterações independentes por linha.
    const sessao = iniciarOperacao(false);
    if (sessao === undefined) return false;
    try {
      await atualizarStatusMutation.mutateAsync(
        {
          id: materialId,
          ...(novoStatus !== undefined ? { statusLogistico: novoStatus } : {}),
          ...(quantidadeUtilizada !== undefined ? { quantidadeUtilizada } : {}),
          obraId,
        },
        undefined,
        sessao
      );
      if (vigente(sessao)) {
        toast.success("Material atualizado com sucesso");
      }
      return true;
    } catch (erro) {
      informarErro(erro, sessao, "Erro ao atualizar material");
      return false;
    }
  };

  const handleConfirmarExclusao = async () => {
    if (!materialParaExcluir || !podeExcluirMaterial(perfil, materialParaExcluir)) return;
    const sessao = iniciarOperacao(true);
    if (sessao === undefined) return;
    try {
      await excluirMutation.mutateAsync(
        {
          id: materialParaExcluir.id,
          obraId,
        },
        undefined,
        sessao
      );
      if (vigente(sessao)) {
        toast.success("Material removido com sucesso");
        setMaterialParaExcluir(null);
      }
    } catch (erro) {
      informarErro(erro, sessao, "Erro ao remover material");
      if (statusHttp(erro) === 409 && vigente(sessao)) setMaterialParaExcluir(null);
    } finally {
      liberarOperacao();
    }
  };

  const clienteNome = obra?.cliente?.nome;
  const subtituloHeader = isLoading
    ? "Carregando insumos da obra no servidor..."
    : isError
      ? "Falha na comunicação com o servidor"
      : clienteNome
        ? `Cliente: ${clienteNome} · Acompanhamento Logístico`
        : "Acompanhamento Logístico";

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background-app">
      <PageHeader
        title="Gestão de Insumos e Materiais"
        subtitle={subtituloHeader}
        backTo={`/obras/${obraId}`}
        backState={locationState}
      >
        {podeAdicionar && !isLoading && !isError && (
          <Button
            onClick={() => {
              setMaterialParaEditar(null);
              setIsModalOpen(true);
            }}
            className="controle-compacto flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Novo Insumo
          </Button>
        )}
      </PageHeader>

      {isLoading ? (
        <FeedbackLoading mensagem="Consultando registros de materiais no banco de dados..." />
      ) : isError ? (
        <FeedbackErro
          titulo="Não foi possível carregar os materiais"
          mensagem={
            error instanceof Error
              ? error.message
              : "Erro ao conectar com a API de materiais. Verifique se o servidor está ativo."
          }
          onTentarNovamente={() => void refetch()}
        />
      ) : (
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6">
          <div className="max-w-6xl mx-auto">
            <ListaMateriaisObra materiais={materiais ?? []} perfil={perfil}
              podeAlterarStatus={podeAlterarStatus} podeAdicionar={podeAdicionar} podeVerValores={podeVerValores}
              atualizandoId={atualizarStatusMutation.isPending ? atualizarStatusMutation.variables?.id : undefined}
              handleAlterarStatus={handleAlterarStatus}
              onNovo={() => { setMaterialParaEditar(null); setIsModalOpen(true); }}
              onEditar={mat => { setMaterialParaEditar(mat); setIsModalOpen(true); }}
              onExcluir={(mat, origem) => { origemExclusaoRef.current = origem; setMaterialParaExcluir(mat); }}
            />
          </div>
        </div>
      )}

      <ModalMaterial
        isOpen={isModalOpen && podeAdicionar}
        onClose={() => {
          setIsModalOpen(false);
          setMaterialParaEditar(null);
        }}
        obraId={obraId}
        materialParaEditar={materialParaEditar}
      />

      <ConfirmDialog
        isOpen={Boolean(materialParaExcluir) && podeAdicionar}
        onClose={() => {
          if (!excluirMutation.isPending) setMaterialParaExcluir(null);
        }}
        onConfirm={() => void handleConfirmarExclusao()}
        titulo="Excluir insumo?"
        confirmarBloqueado={!materialParaExcluir || !podeExcluirMaterial(perfil, materialParaExcluir)}
        descricao={
          materialParaExcluir
            ? `Tem certeza que deseja remover o item "${materialParaExcluir.produtoNome}" desta obra? Esta ação não pode ser desfeita.`
            : undefined
        }
        labelConfirmar="Excluir"
        labelCancelar="Cancelar"
        variant="danger"
        isLoading={excluirMutation.isPending}
        origemFoco={origemExclusaoRef}
      />
    </div>
  );
}
