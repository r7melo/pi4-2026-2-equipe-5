import { useId } from "react";
import { Link } from "react-router";
import { ExternalLink, Plus, X, Pencil, Trash2 } from "lucide-react";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { cn } from "@/shared/lib/utils";
import { opcoesTransicaoMaterial, obterMetaStatusLogistico, podeAlterarQuantidadeMaterial, podeExcluirMaterial } from "@/shared/constants/statusLogistico";
import { formatarMoeda } from "@/shared/lib/moeda";
import { usePainelMateriais } from "../hooks/usePainelMateriais";
import { FormularioMaterialCompacto } from "./FormularioMaterialCompacto";
import { BarraLoteMateriais } from "./BarraLoteMateriais";

interface PainelMateriaisObraProps {
  obraId: number;
  somenteLeitura?: boolean;
  podeAlterarStatus?: boolean;
}

export function PainelMateriaisObra({
  obraId,
  somenteLeitura = true,
  podeAlterarStatus = false,
}: PainelMateriaisObraProps) {
  const selecaoId = useId();
  const painel = usePainelMateriais(obraId, somenteLeitura, podeAlterarStatus);
  const { ocupado } = painel;
  const {
    isLoading, isError, refetch, listaMateriais,
  } = painel.consulta;
  const {
    podeEditar, podeMudarStatus, perfil, podeVerValores,
  } = painel.permissoes;
  const {
    todosSelecionados, toggleSelecionarTodos, temSelecao, itensSelecionados, limparSelecao,
    toggleSelecionarItem,
  } = painel.selecao;
  const {
    formularioAberto, abrirFormCriacao, itemEmEdicao, produtosCatalogo, carregandoCatalogo, erroCatalogo,
    recarregarCatalogo, formProdutoId, setFormProdutoId, setFormTipo, formTipo, formQuantidade,
    setFormQuantidade, formStatus, setFormStatus, criando, editando, falha, limparFalhaCampo,
    handleSalvarFormulario, fecharFormulario, abrirFormEdicao,
  } = painel.formulario;
  const {
    lotePendente, solicitarExclusaoIndividual, etapasPermitidas, exclusaoPermitida,
    handleAplicarStatusEmLote, solicitarExclusaoLote, loteStatus, setLoteStatus, planoStatus, processarLote,
    dialogoExclusaoAberto, setDialogoExclusaoAberto, idsParaExcluir, preservadosExclusao, executarExclusao,
  } = painel.lote;
  const {
    handleAlterarStatusIndividual, mudandoStatus,
  } = painel.status;


  if (isLoading) return <FeedbackLoading mensagem="Carregando insumos da obra..." />;
  if (isError) {
    return (
      <FeedbackErro
        mensagem="Não foi possível carregar os materiais da obra."
        onTentarNovamente={() => void refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col relative pb-16" aria-busy={ocupado}>
      {lotePendente && (
        <output className="block text-xs text-muted-foreground">
          Processando materiais...
        </output>
      )}
      <fieldset disabled={ocupado} className="min-w-0 border-0 p-0 m-0">
        <div className="flex items-center justify-between min-h-7 px-1.5 py-1 mb-2">
          <div className="flex items-center gap-2.5">
            {podeEditar && listaMateriais.length > 0 && (
              <input
                type="checkbox"
                id={selecaoId}
                checked={todosSelecionados}
                onChange={toggleSelecionarTodos}
                className="w-3.5 h-3.5 rounded text-primary focus:ring-primary cursor-pointer accent-primary shrink-0"
                title="Selecionar todos os insumos"
                aria-label="Selecionar todos os insumos"
              />
            )}

            {temSelecao ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-info-light text-info border border-info-border tabular-nums">
                  {itensSelecionados.size} selecionado{itensSelecionados.size > 1 ? "s" : ""}
                </span>
                <TooltipTexto texto="Desmarcar seleção">
                  <button
                    type="button"
                    onClick={limparSelecao}
                    className="controle-compacto w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
                    aria-label="Desmarcar seleção"
                  >
                    <X className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                  </button>
                </TooltipTexto>
              </div>
            ) : (
              podeEditar && listaMateriais.length > 0 && (
                <label htmlFor={selecaoId} className="text-xs text-muted-foreground cursor-pointer select-none">
                  Selecionar todos
                </label>
              )
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <TooltipTexto texto="Abrir tela completa de materiais da obra">
              <Link
                to={`/obras/${obraId}/materiais`}
                className="controle-compacto w-7 h-7 rounded-md border border-border-subtle bg-surface text-muted-foreground hover:text-foreground hover:bg-surface-subtle flex items-center justify-center transition-colors"
                aria-label="Abrir tela completa de materiais"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </TooltipTexto>

            {podeEditar && (
              <TooltipTexto texto={formularioAberto ? "Fechar formulário" : "Adicionar novo insumo"}>
                <button
                  type="button"
                  onClick={abrirFormCriacao}
                  className={cn(
                    "controle-compacto w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer",
                    formularioAberto
                      ? "bg-surface-subtle text-foreground-muted hover:bg-muted border border-border-subtle"
                      : "bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs"
                  )}
                  aria-label={formularioAberto ? "Fechar formulário" : "Adicionar novo insumo"}
                >
                  {formularioAberto ? (
                    <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  )}
                </button>
              </TooltipTexto>
            )}
          </div>
        </div>

        {formularioAberto && podeEditar && (
          <FormularioMaterialCompacto
            key={itemEmEdicao?.id ?? "novo"}
            itemEmEdicao={itemEmEdicao}
            podeVerValores={podeVerValores}
            produtosCatalogo={produtosCatalogo}
            carregandoCatalogo={carregandoCatalogo}
            erroCatalogo={erroCatalogo}
            onRecarregarCatalogo={() => void recarregarCatalogo()}
            formProdutoId={formProdutoId}
            onFormProdutoIdChange={(produtoId, prod) => {
              setFormProdutoId(produtoId);
              if (prod) setFormTipo(prod.nome);
              else setFormTipo("");
            }}
            formTipo={formTipo}
            formQuantidade={formQuantidade}
            onFormQuantidadeChange={setFormQuantidade}
            podeAlterarStatus={podeMudarStatus}
            podeAlterarQuantidade={!itemEmEdicao || podeAlterarQuantidadeMaterial(perfil, itemEmEdicao)}
            formStatus={formStatus}
            onFormStatusChange={setFormStatus}
            salvando={criando || editando}
            falha={falha}
            onLimparFalhaCampo={limparFalhaCampo}
            onSubmeter={(validade) => void handleSalvarFormulario(validade)}
            onCancelar={fecharFormulario}
          />
        )}

        {listaMateriais.length === 0 ? (
          <EmptyState
            titulo="Nenhum insumo cadastrado nesta obra"
            descricao="Adicione insumos para acompanhar os materiais da obra."
            acao={
              podeEditar
                ? { label: "Adicionar primeiro insumo", onClick: abrirFormCriacao }
                : undefined
            }
          />
        ) : (
          <div className="flex flex-col divide-y divide-border-subtle/60">
            {listaMateriais.map((mat) => {
              const isSelected = itensSelecionados.has(mat.id);
              const metaStatus = obterMetaStatusLogistico(mat.statusLogistico);
              return (
                <div
                  key={mat.id}
                  data-material-id={mat.id}
                  className={cn(
                    "py-2.5 px-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors group",
                    isSelected && "bg-info-light/40 rounded-md"
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {podeEditar && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelecionarItem(mat.id)}
                        className="w-3.5 h-3.5 mt-0.5 rounded text-primary focus:ring-primary cursor-pointer accent-primary shrink-0"
                        title="Selecionar insumo"
                        aria-label={`Selecionar ${mat.produtoNome}`}
                      />
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-foreground leading-snug wrap-anywhere">
                        {mat.produtoNome}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Quantidade: <strong>{mat.quantidade} {mat.unidade || "un."}</strong>
                        {podeVerValores && typeof mat.custoUnitario === "number"
                          ? ` · ${formatarMoeda(mat.custoUnitario * mat.quantidade)}`
                          : ""}
                      </span>
                    </div>
                  </div>

                  <div className="pl-6 sm:pl-0 flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                    {podeMudarStatus ? (
                      <SelectCampo
                        valor={metaStatus.valor}
                        onChange={(valor) =>
                          void handleAlterarStatusIndividual(mat.id, valor)
                        }
                        opcoes={opcoesTransicaoMaterial(mat.statusLogistico)}
                        disabled={mudandoStatus}
                        tamanho="sm"
                        className={cn(
                          "controle-compacto w-auto h-7 text-xs font-semibold px-2.5 rounded-full border",
                          metaStatus.badgeClasse
                        )}
                        title="Alterar status deste insumo"
                        ariaLabel={`Alterar status de ${mat.produtoNome}`}
                      />
                    ) : (
                      <span
                        className={cn(
                          "controle-compacto h-7 inline-flex items-center text-xs font-semibold px-2.5 rounded-full border",
                          metaStatus.badgeClasse
                        )}
                      >
                        {metaStatus.rotulo}
                      </span>
                    )}

                    {podeEditar && (
                      <div className="flex items-center gap-1">
                        <IconActionButton
                          size="sm"
                          disabled={!podeMudarStatus && !podeAlterarQuantidadeMaterial(perfil, mat)}
                          onClick={() => abrirFormEdicao(mat)}
                          title="Alterar dados cadastrais"
                          label={`Alterar ${mat.produtoNome}`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </IconActionButton>
                        <IconActionButton
                          size="sm"
                          tone="destructive"
                          disabled={!podeExcluirMaterial(perfil, mat)}
                          onClick={() => solicitarExclusaoIndividual(mat.id)}
                          title="Excluir insumo"
                          label={`Excluir ${mat.produtoNome}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </IconActionButton>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {temSelecao && podeEditar && (
          <BarraLoteMateriais
            podeAlterarStatus={podeMudarStatus}
            etapasPermitidas={etapasPermitidas}
            podeExcluir={exclusaoPermitida}
            onAplicarStatus={handleAplicarStatusEmLote}
            onSolicitarExclusao={solicitarExclusaoLote}
            onLimparSelecao={limparSelecao}
          />
        )}
      </fieldset>

      <ConfirmDialog
        isOpen={loteStatus !== null}
        onClose={() => { if (!ocupado) setLoteStatus(null); }}
        titulo="Alterar status em lote?"
        variant="info"
        descricao={planoStatus && loteStatus
          ? `${planoStatus.alterar.length} insumo(s) avançarão para ${obterMetaStatusLogistico(loteStatus.destino).rotulo}. ${planoStatus.manter.length} já estão nessa etapa. ${planoStatus.ignorar.length} não podem avançar para ela. Os itens sem alteração continuarão selecionados.`
          : ""}
        labelConfirmar="Alterar status"
        labelCancelar="Cancelar"
        isLoading={lotePendente}
        confirmarBloqueado={ocupado || !planoStatus?.alterar.length}
        onConfirm={() => {
          if (loteStatus && planoStatus) void processarLote({
            ids: planoStatus.alterar, obraId, acao: "status", statusLogistico: loteStatus.destino,
          });
        }}
      />

      <ConfirmDialog
        isOpen={dialogoExclusaoAberto}
        onClose={() => {
          if (!ocupado) setDialogoExclusaoAberto(false);
        }}
        titulo={idsParaExcluir.length > 1 ? "Excluir insumos selecionados?" : "Excluir insumo?"}
        descricao={(
          idsParaExcluir.length > 1
            ? `Tem certeza que deseja excluir ${idsParaExcluir.length} insumos desta obra? Esta ação não pode ser desfeita.`
            : "Tem certeza que deseja remover este insumo da obra? Esta ação não pode ser desfeita."
        ) + (preservadosExclusao > 0 ? ` ${preservadosExclusao} insumo(s) já comprados serão preservados e continuarão selecionados.` : "")}
        labelConfirmar="Excluir"
        labelCancelar="Cancelar"
        isLoading={lotePendente}
        confirmarBloqueado={ocupado}
        variant="danger"
        onConfirm={executarExclusao}
      />
    </div>
  );
}
