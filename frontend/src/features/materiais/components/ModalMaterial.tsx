import { useRef, useId, useLayoutEffect, useMemo, type FormEvent } from "react";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { Modal } from "@/shared/components/ui/Modal";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Button } from "@/shared/components/ui/Button";
import { ComboboxPesquisavel, type OpcaoCombobox } from "@/shared/components/ui/ComboboxPesquisavel";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { formatarMoeda } from "@/shared/lib/moeda";
import { Package, Loader2 } from "lucide-react";
import type { Material } from "@/shared/types/materiais";
import type { Produto } from "@/shared/types/produtos";
import {
  opcoesTransicaoMaterial,
  podeAlterarQuantidadeMaterial,
  obterMetaStatusLogistico,
  podeAlterarStatusEmEdicaoCadastral,
} from "@/shared/constants/statusLogistico";
import { useProdutosCatalogoAtivos } from "../hooks/useMateriais";
import { useEditorMaterial } from "../hooks/useEditorMaterial";
import { useSalvarMaterial } from "../hooks/useSalvarMaterial";
import { opcoesCatalogoMaterial, type DadosEditorMaterial } from "../lib/editorMaterial";

interface ModalMaterialProps {
  isOpen: boolean;
  onClose: () => void;
  obraId: number;
  materialParaEditar?: Material | null;
}

interface FormularioMaterialProps {
  materialParaEditar?: Material | null;
  produtosCatalogo: Produto[];
  carregandoCatalogo: boolean;
  erroCatalogo: boolean;
  onRecarregarCatalogo: () => void;
  podeVerValores: boolean;
  podeAlterarStatus: boolean;
  podeAlterarQuantidade: boolean;
  isPending: boolean;
  onSalvar: (dados: DadosEditorMaterial) => Promise<void>;
  onCancelar: () => void;
}

function FormularioMaterial({
  materialParaEditar,
  produtosCatalogo,
  carregandoCatalogo,
  erroCatalogo,
  onRecarregarCatalogo,
  podeVerValores,
  podeAlterarStatus,
  podeAlterarQuantidade,
  isPending,
  onSalvar,
  onCancelar,
}: FormularioMaterialProps) {
  const isEditing = Boolean(materialParaEditar);

  const editor = useEditorMaterial(materialParaEditar);
  const { formProdutoId, setFormProdutoId, formTipo: tipo, setFormTipo: setTipo,
    formQuantidade: quantidade, setFormQuantidade: setQuantidade, quantidadeUtilizada, setQuantidadeUtilizada,
    formStatus: statusLogistico, setFormStatus: setStatusLogistico, falha, setFalha } = editor;
  const produtoIdSelecionado = formProdutoId == null ? "" : String(formProdutoId);
  const produtoAtivoSelecionado = produtosCatalogo.find(p => p.id === formProdutoId);
  const produtoRef = useRef<HTMLInputElement>(null);
  const quantidadeRef = useRef<HTMLInputElement>(null);
  const quantidadeUtilizadaRef = useRef<HTMLInputElement>(null);
  const erroId = useId();

  useLayoutEffect(() => {
    if (!falha) return;
    if (falha.campo === "produtoId" || falha.campo === "tipo") produtoRef.current?.focus();
    else if (falha.campo === "quantidadeUtilizada") quantidadeUtilizadaRef.current?.focus();
    else quantidadeRef.current?.focus();
  }, [falha]);

  const opcoesCatalogo: OpcaoCombobox[] = useMemo(
    () => opcoesCatalogoMaterial(produtosCatalogo, podeVerValores), [produtosCatalogo, podeVerValores]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    const inputQtd = quantidadeRef.current;
    const dados = editor.validar(produtosCatalogo, inputQtd ? {
      valid: inputQtd.validity.valid, badInput: inputQtd.validity.badInput,
      validationMessage: inputQtd.validationMessage,
    } : undefined, isEditing && podeAlterarStatus);
    if (dados) await onSalvar(dados);
  };

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
      {!isEditing && erroCatalogo && (
        <FeedbackErro mensagem="Não foi possível carregar o catálogo de produtos." onTentarNovamente={onRecarregarCatalogo} />
      )}
      {falha && (
        <AlertBanner id={erroId} variante="destructive" className="py-2.5 font-medium">
          {falha.mensagem}
        </AlertBanner>
      )}

      {isEditing && materialParaEditar && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-surface-subtle border border-border-subtle text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-foreground truncate">
              {materialParaEditar.produtoNome}
            </p>
            {materialParaEditar.unidade && (
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Unidade: {materialParaEditar.unidade}
              </p>
            )}
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-border-subtle text-foreground-secondary shrink-0">
            Qtd atual: {materialParaEditar.quantidade}
          </span>
        </div>
      )}

      <div>
        <label
          htmlFor="material-produto"
          className="block text-sm font-semibold text-foreground-muted mb-1.5"
        >
          Produto do catálogo <span aria-hidden="true" className="text-destructive">*</span>
        </label>
        <ComboboxPesquisavel
          id="material-produto"
          inputRef={produtoRef}
          compacto={false}
          listboxAriaLabel="Produto do catálogo"
          ariaInvalid={falha?.campo === "produtoId" || falha?.campo === "tipo" || undefined}
          ariaDescribedBy={falha?.campo === "produtoId" || falha?.campo === "tipo" ? erroId : undefined}
          opcoes={opcoesCatalogo}
          valorSelecionado={produtoIdSelecionado}
          textoInicial={tipo}
          desabilitado={isEditing || isPending || carregandoCatalogo}
          permitirTextoLivre={false}
          placeholder={
            carregandoCatalogo
              ? "Carregando catálogo de produtos..."
              : erroCatalogo
                ? "Erro ao carregar produtos"
                : produtosCatalogo.length === 0
                  ? "Nenhum produto ativo no catálogo"
                  : "Digite nome ou tipo para pesquisar..."
          }
          onSelecionar={(valor) => {
            setFormProdutoId(valor ? Number(valor) : null);
            const encontrado = valor
              ? produtosCatalogo.find((p) => p.id === Number(valor))
              : undefined;
            setTipo(encontrado?.nome ?? "");
            setFalha((atual) =>
              atual?.campo === "produtoId" || atual?.campo === "tipo" ? null : atual
            );
          }}

        />
        {isEditing && <p className="text-xs text-muted-foreground mt-1">O produto deste lançamento não pode ser trocado.</p>}
        {produtoAtivoSelecionado && (
          <p className="text-xs text-muted-foreground mt-1.5">
            Categoria: {produtoAtivoSelecionado.tipo} · Unidade: {produtoAtivoSelecionado.unidade}
            {podeVerValores && typeof produtoAtivoSelecionado.precoUnitario === "number"
              ? ` · Valor unitário de referência: ${formatarMoeda(produtoAtivoSelecionado.precoUnitario)}`
              : ""}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="material-quantidade"
            className="block text-sm font-semibold text-foreground-muted mb-1.5"
          >
            Quantidade {produtoAtivoSelecionado ? `(${produtoAtivoSelecionado.unidade})` : ""}{" "}
            <span aria-hidden="true" className="text-destructive">*</span>
          </label>
          <input
            id="material-quantidade"
            ref={quantidadeRef}
            aria-invalid={falha?.campo === "quantidade" || undefined}
            aria-describedby={falha?.campo === "quantidade" ? erroId : isEditing && !podeAlterarQuantidade ? `${erroId}-quantidade` : undefined}
            type="number"
            required
            min="1"
            step="1"
            disabled={isPending}
            readOnly={isEditing && !podeAlterarQuantidade}
            value={quantidade}
            onChange={(e) => {
              setQuantidade(e.target.value);
              setFalha((atual) => (atual?.campo === "quantidade" ? null : atual));
            }}
            placeholder="Ex: 10"
            className="w-full h-10 border border-border-strong bg-surface-subtle rounded-lg px-3.5 text-sm text-foreground font-mono text-right focus:bg-surface transition-colors disabled:opacity-60"
          />
          {isEditing && !podeAlterarQuantidade && (
            <p id={`${erroId}-quantidade`} className="text-xs text-muted-foreground mt-1">Quantidade bloqueada após a compra.</p>
          )}
        </div>

        {isEditing && podeAlterarStatus ? (
          <div>
            <label
              htmlFor="material-status"
              className="block text-sm font-semibold text-foreground-muted mb-1.5"
            >
              Status Logístico
            </label>
            <SelectCampo
              id="material-status"
              disabled={isPending}
              valor={statusLogistico}
              onChange={setStatusLogistico}
              opcoes={opcoesTransicaoMaterial(materialParaEditar?.statusLogistico).map((opcao) => ({
                valor: opcao.valor,
                rotulo: opcao.rotuloTitulo,
              }))}
              tamanho="md"
              className="h-10 rounded-lg border-border-strong px-3.5 text-foreground"
            />
          </div>
        ) : (
          <div className="flex flex-col justify-end pb-2">
            <p className="text-xs text-muted-foreground">
              Status inicial:{" "}
              <span className="font-semibold text-foreground-secondary">
                {isEditing ? obterMetaStatusLogistico(statusLogistico).rotulo : "Em Solicitação"}
              </span>
            </p>
          </div>
        )}
      </div>

      {isEditing && podeAlterarStatus && (
        <div>
          <label
            htmlFor="material-quantidade-utilizada"
            className="block text-sm font-semibold text-foreground-muted mb-1.5"
          >
            Quantidade Utilizada
          </label>
          <input
            id="material-quantidade-utilizada"
            ref={quantidadeUtilizadaRef}
            aria-invalid={falha?.campo === "quantidadeUtilizada" || undefined}
            aria-describedby={falha?.campo === "quantidadeUtilizada" ? erroId : undefined}
            type="number"
            min="0"
            max={quantidade || undefined}
            step="1"
            disabled={isPending}
            value={quantidadeUtilizada}
            onChange={(e) => {
              setQuantidadeUtilizada(e.target.value);
              setFalha((atual) => (atual?.campo === "quantidadeUtilizada" ? null : atual));
            }}
            placeholder="Opcional"
            className="w-full h-10 border border-border-strong bg-surface-subtle rounded-lg px-3.5 text-sm text-foreground font-mono text-right focus:bg-surface transition-colors disabled:opacity-60"
          />
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border-subtle">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onCancelar}
          className="h-10 px-4 text-xs cursor-pointer"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isPending || (!isEditing && carregandoCatalogo)}
          className="h-10 px-4 text-xs font-medium cursor-pointer flex items-center gap-1.5"
        >
          {isPending ? (
            <>
              <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
              Salvando...
            </>
          ) : isEditing ? (
            "Salvar Alterações"
          ) : (
            "Adicionar Insumo"
          )}
        </Button>
      </div>
    </form>
  );
}

export function ModalMaterial({
  isOpen,
  onClose,
  obraId,
  materialParaEditar,
}: ModalMaterialProps) {
  const isEditing = Boolean(materialParaEditar);
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeAlterarStatus = podeAlterarStatusEmEdicaoCadastral(perfil);
  const podeVerValores = perfil === "Administrador" || perfil === "Financeiro";

  const {
    data: produtosCatalogo = [],
    isLoading: carregandoCatalogo,
    isError: erroCatalogo,
    refetch: recarregarCatalogo,
  } = useProdutosCatalogoAtivos(isOpen && !isEditing);

  const { salvar, criando, editando } = useSalvarMaterial(obraId);
  const isPending = criando || editando;
  const fecharModal = () => { if (!isPending) onClose(); };
  const handleSalvar = async (dados: DadosEditorMaterial) => {
    if (await salvar(dados, materialParaEditar, podeAlterarStatus)) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={fecharModal}
      fecharBloqueado={isPending}
      titulo={isEditing ? "Editar Insumo da Obra" : "Adicionar Insumo à Obra"}
      subtitulo={
        isEditing
          ? "Atualize as especificações e quantidades do insumo"
          : "Selecione um produto ativo do catálogo e defina a quantidade solicitada"
      }
      icone={
        <div className="w-10 h-10 rounded-xl bg-surface border border-border-subtle text-foreground-muted flex items-center justify-center shrink-0">
          <Package className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      className="max-w-md w-full"
    >
      {isOpen && (
        <FormularioMaterial
          key={materialParaEditar?.id ?? "novo"}
          materialParaEditar={materialParaEditar}
          produtosCatalogo={produtosCatalogo}
          carregandoCatalogo={carregandoCatalogo}
          erroCatalogo={erroCatalogo}
          onRecarregarCatalogo={() => void recarregarCatalogo()}
          podeVerValores={podeVerValores}
          podeAlterarStatus={podeAlterarStatus}
          podeAlterarQuantidade={!materialParaEditar || podeAlterarQuantidadeMaterial(perfil, materialParaEditar)}
          isPending={isPending}
          onSalvar={handleSalvar}
          onCancelar={fecharModal}
        />
      )}
    </Modal>
  );
}
