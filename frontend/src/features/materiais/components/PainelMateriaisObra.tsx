import { useState, useMemo } from "react";
import { Link } from "react-router";
import { ExternalLink, Plus, X, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { deveExibirErroLocal, statusHttp } from "@/shared/lib/sessaoOperacao";
import { cn } from "@/shared/lib/utils";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import { opcoesTransicaoMaterial, obterMetaStatusLogistico, podeAlterarQuantidadeMaterial, podeExcluirMaterial, statusPermitidosLote, planejarLoteStatus, MENSAGEM_MATERIAL_JA_COMPRADO } from "@/shared/constants/statusLogistico";
import {
  useMateriais,
  useProdutosCatalogoAtivos,
  useAdicionarMaterial,
  useAtualizarDadosMaterial,
  useAtualizarStatusMaterial,
  useLoteMateriais,
} from "../hooks/useMateriais";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { formatarMoeda } from "@/shared/lib/moeda";
import { MENSAGEM_ERRO_403_MATERIAL, useSessaoMontadaMaterial } from "../hooks/useSessaoMontadaMaterial";
import {
  validarFormularioMaterial,
  type CampoValidacaoMaterial,
  type FalhaValidacaoMaterial,
  type ValidadeInputMaterial,
} from "../lib/validacaoMaterial";
import type { LoteMateriais } from "../types/gestaoMateriais";
import { AvancoMaterialInterrompido } from "../services/materiais";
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
  const podeEditar = !somenteLeitura;
  const podeMudarStatus = podeEditar && podeAlterarStatus;
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeVerValores = perfil === "Administrador" || perfil === "Financeiro";

  const { data: materiais, isLoading, isError, refetch } = useMateriais(obraId);
  const { mutateAsync: adicionarMaterial, isPending: criando } = useAdicionarMaterial();
  const { mutateAsync: atualizarDadosMaterial, isPending: editando } = useAtualizarDadosMaterial();
  const { mutateAsync: atualizarStatus, isPending: mudandoStatus } = useAtualizarStatusMaterial();
  const { mutateAsync: executarLote, isPending: lotePendente } = useLoteMateriais();
  const ocupado = criando || editando || mudandoStatus || lotePendente;

  const { vigente, iniciarOperacao, liberarOperacao, informarErro } = useSessaoMontadaMaterial();

  const [itensSelecionados, setItensSelecionados] = useState<Set<number>>(new Set());
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [itemEmEdicao, setItemEmEdicao] = useState<Material | null>(null);

  const [formProdutoId, setFormProdutoId] = useState<number | null>(null);
  const [formTipo, setFormTipo] = useState("");
  const [formQuantidade, setFormQuantidade] = useState("1");
  const [formStatus, setFormStatus] = useState<StatusLogistico>("EmSolicitacao");
  const [falha, setFalha] = useState<FalhaValidacaoMaterial | null>(null);

  const { data: produtosCatalogo = [], isLoading: carregandoCatalogo } = useProdutosCatalogoAtivos(
    podeEditar && formularioAberto && !itemEmEdicao
  );

  const [dialogoExclusaoAberto, setDialogoExclusaoAberto] = useState(false);
  const [idsParaExcluir, setIdsParaExcluir] = useState<number[]>([]);
  const [preservadosExclusao, setPreservadosExclusao] = useState(0);
  const [loteStatus, setLoteStatus] = useState<{ ids: number[]; destino: StatusLogistico } | null>(null);

  const listaMateriais = useMemo(() => materiais || [], [materiais]);
  const selecionados = listaMateriais.filter(m => itensSelecionados.has(m.id));
  const etapasPermitidas = statusPermitidosLote(selecionados);
  const exclusaoPermitida = selecionados.some(m => podeExcluirMaterial(perfil, m));
  const planoStatus = loteStatus
    ? planejarLoteStatus(listaMateriais.filter(m => loteStatus.ids.includes(m.id)), loteStatus.destino)
    : null;
  const todosSelecionados =
    listaMateriais.length > 0 && itensSelecionados.size === listaMateriais.length;
  const temSelecao = selecionados.length > 0;

  const toggleSelecionarTodos = () => {
    if (todosSelecionados) {
      setItensSelecionados(new Set());
    } else {
      setItensSelecionados(new Set(listaMateriais.map((m) => m.id)));
    }
  };

  const toggleSelecionarItem = (id: number) => {
    setItensSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const limparSelecao = () => setItensSelecionados(new Set());

  const limparFalhaCampo = (campo: CampoValidacaoMaterial) => {
    setFalha((atual) => (atual?.campo === campo ? null : atual));
  };

  const abrirFormCriacao = () => {
    setFalha(null);
    setItemEmEdicao(null);
    setFormProdutoId(null);
    setFormTipo("");
    setFormQuantidade("1");
    setFormStatus("EmSolicitacao");
    setFormularioAberto((prev) => !prev);
  };

  const abrirFormEdicao = (mat: Material) => {
    setFalha(null);
    setItemEmEdicao(mat);
    setFormProdutoId(mat.produtoId);
    setFormTipo(mat.produtoNome);
    setFormQuantidade(String(mat.quantidade));
    setFormStatus(mat.statusLogistico);
    setFormularioAberto(true);
  };

  const fecharFormulario = () => {
    setFalha(null);
    setFormularioAberto(false);
    setItemEmEdicao(null);
    setFormProdutoId(null);
  };

  const handleSalvarFormulario = async (validadeQuantidade?: ValidadeInputMaterial) => {
    setFalha(null);
    const produtoSelecionado = produtosCatalogo.find((p) => p.id === formProdutoId);
    const validacao = validarFormularioMaterial({
      produtoId: formProdutoId,
      tipo: produtoSelecionado?.nome ?? formTipo,
      quantidade: formQuantidade,
      validadeQuantidade,
    });
    if (!validacao.ok) {
      setFalha({ ...validacao.falha });
      return;
    }

    if (!podeEditar || ocupado) return;
    const sessao = iniciarOperacao(true);
    if (sessao === undefined) return;

    try {
      if (itemEmEdicao) {
        const payload = {
          ...(podeAlterarQuantidadeMaterial(perfil, itemEmEdicao) && validacao.quantidade !== itemEmEdicao.quantidade
            ? { quantidade: validacao.quantidade } : {}),
          ...(podeMudarStatus && formStatus !== itemEmEdicao.statusLogistico ? { statusLogistico: formStatus } : {}),
        };
        if (!Object.keys(payload).length) { fecharFormulario(); return; }
        await atualizarDadosMaterial({ id: itemEmEdicao.id, obraId, payload }, undefined, sessao);
        if (vigente(sessao)) {
          toast.success(`Insumo "${validacao.tipo}" atualizado com sucesso`);
          fecharFormulario();
        }
      } else {
        await adicionarMaterial(
          {
            obraId,
            payload: {
              produtoId: validacao.produtoId,
              quantidade: validacao.quantidade,
            },
          },
          undefined,
          sessao
        );
        if (vigente(sessao)) {
          toast.success("Material registrado com sucesso");
          fecharFormulario();
        }
      }
    } catch (erro) {
      informarErro(erro, sessao, "Não foi possível salvar os materiais. Tente novamente.");
      if ((statusHttp(erro) === 409 || erro instanceof AvancoMaterialInterrompido) && vigente(sessao)) fecharFormulario();
    } finally {
      liberarOperacao();
    }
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
      setItensSelecionados(atuais => new Set([...atuais].filter(id => !concluidos.has(id))));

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
                id="chkMasterA"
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
                <label htmlFor="chkMasterA" className="text-xs text-muted-foreground cursor-pointer select-none">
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
