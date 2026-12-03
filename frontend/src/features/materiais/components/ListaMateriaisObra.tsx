import { useEffect, useState } from "react";
import { Clock, Truck, CheckCircle2, ShieldCheck, Package, Pencil, Trash2 } from "lucide-react";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { opcoesTransicaoMaterial, podeAlterarQuantidadeMaterial, podeExcluirMaterial, obterMetaStatusLogistico } from "@/shared/constants/statusLogistico";
import { formatarMoeda } from "@/shared/lib/moeda";
import { cn } from "@/shared/lib/utils";
import { toast } from "sonner";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import type { NomePerfil } from "@/shared/types/autorizacao";

const ICONE_TABELA_POR_STATUS: Record<StatusLogistico, typeof Clock> = {
  EmSolicitacao: Clock,
  Comprado: Clock,
  EmTransito: Truck,
  Disponivel: CheckCircle2,
  Utilizado: ShieldCheck,
};

interface ListaMateriaisObraProps {
  materiais: Material[];
  perfil?: NomePerfil;
  podeAlterarStatus: boolean;
  podeAdicionar: boolean;
  podeVerValores: boolean;
  atualizandoId?: number;
  handleAlterarStatus: (id: number, status?: StatusLogistico, quantidadeUtilizada?: number | null) => Promise<boolean>;
  onNovo: () => void;
  onEditar: (material: Material) => void;
  onExcluir: (material: Material, origem: HTMLButtonElement) => void;
}
export function ListaMateriaisObra({ materiais, perfil, podeAlterarStatus, podeAdicionar, podeVerValores,
  atualizandoId, handleAlterarStatus, onNovo, onEditar, onExcluir }: ListaMateriaisObraProps) {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(min-width: 1024px)");
    const atualizar = () => setDesktop(media.matches);
    atualizar();
    media.addEventListener("change", atualizar);
    return () => media.removeEventListener("change", atualizar);
  }, []);

  const totalMateriaisEstimado = (materiais ?? []).reduce(
    (acc, mat) =>
      typeof mat.custoUnitario === "number" ? acc + mat.custoUnitario * mat.quantidade : acc,
    0
  );
  const possuiCustos = (materiais ?? []).some((m) => typeof m.custoUnitario === "number");

  const renderCampoUtilizada = (mat: Material, nomeExibicao: string) => {
    if (podeAlterarStatus) {
      return (
        <label className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-sans">
          <span>Util.:</span>
          <input
            key={`${mat.id}-${mat.quantidadeUtilizada ?? "vazio"}`}
            type="number"
            min={0}
            max={mat.quantidade}
            step={1}
            defaultValue={mat.quantidadeUtilizada ?? ""}
            aria-label={`Quantidade utilizada de ${nomeExibicao}`}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                const atual = mat.quantidadeUtilizada ?? null;
                e.currentTarget.value = atual === null ? "" : String(atual);
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const inputEl = e.currentTarget;
              const bruto = inputEl.value.trim();
              const novoValor = bruto === "" ? null : Number(bruto);
              const atual = mat.quantidadeUtilizada ?? null;
              if (novoValor === atual) return;
              if (
                novoValor !== null &&
                (!Number.isSafeInteger(novoValor) ||
                  novoValor < 0 ||
                  novoValor > mat.quantidade)
              ) {
                toast.error("Informe uma quantidade utilizada entre 0 e a quantidade solicitada.");
                inputEl.value = atual === null ? "" : String(atual);
                return;
              }
              void handleAlterarStatus(mat.id, undefined, novoValor).then((ok) => {
                if (!ok) {
                  inputEl.value = atual === null ? "" : String(atual);
                }
              });
            }}
            className="w-14 h-6 px-1.5 rounded border border-border-strong bg-surface-subtle text-right font-mono text-xs tabular-nums text-foreground focus:bg-surface focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25"
          />
        </label>
      );
    }
    if (mat.quantidadeUtilizada) {
      return (
        <span className="text-xs text-muted-foreground font-sans font-normal tabular-nums">
          ({mat.quantidadeUtilizada} util.)
        </span>
      );
    }
    return null;
  };

  const renderSeletorStatus = (mat: Material, nomeExibicao: string) => {
    const metaStatus = obterMetaStatusLogistico(mat.statusLogistico);
    const IconeStatus = ICONE_TABELA_POR_STATUS[metaStatus.valor];
    if (podeAlterarStatus) {
      return (
        <SelectCampo
          ariaLabel={`Status logístico de ${nomeExibicao}`}
          valor={metaStatus.valor}
          disabled={
            atualizandoId === mat.id
          }
          onChange={(valor) =>
            void handleAlterarStatus(mat.id, valor)
          }
          opcoes={opcoesTransicaoMaterial(mat.statusLogistico).map((opcao) => ({
            valor: opcao.valor,
            rotulo: opcao.rotuloTabela,
          }))}
          tamanho="sm"
          className={cn(
            "w-auto h-7 text-xs font-semibold px-2.5 rounded-full border",
            metaStatus.badgeClasse
          )}
          title="Alterar status logístico"
        />
      );
    }
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
          metaStatus.badgeClasse
        )}
      >
        <IconeStatus className="w-3.5 h-3.5" aria-hidden="true" />{" "}
        {metaStatus.rotuloTabela}
      </span>
    );
  };

  const renderAcoesLinha = (mat: Material) => {
    if (!podeAdicionar || (perfil !== "Administrador" && !podeAlterarQuantidadeMaterial(perfil, mat))) return null;
    return (
      <div className="flex items-center justify-end gap-1">
        <IconActionButton
          size="sm"
          onClick={() => {
            onEditar(mat);
          }}
          title="Editar este insumo"
          label={`Editar ${mat.produtoNome}`}
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
        </IconActionButton>
        <IconActionButton
          size="sm"
          tone="destructive"
          disabled={!podeExcluirMaterial(perfil, mat)}
          onClick={(e) => {
            onExcluir(mat, e.currentTarget);
          }}
          title="Remover este insumo"
          label={`Remover ${mat.produtoNome}`}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </IconActionButton>
      </div>
    );
  };

  return (
            <div className="bg-surface rounded-xl border border-border-subtle overflow-hidden">
              {!materiais || materiais.length === 0 ? (
                <EmptyState
                  icone={Package}
                  titulo="Nenhum material registrado"
                  descricao="Esta obra ainda não possui módulos, inversores ou insumos logísticos cadastrados no sistema."
                  acao={
                    podeAdicionar
                      ? {
                          label: "Adicionar Primeiro Insumo",
                          onClick: () => {
                            onNovo();
                          },
                        }
                      : undefined
                  }
                />
              ) : desktop ? (
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  role="region"
                  aria-label="Tabela com rolagem horizontal"
                >
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-border-subtle text-xs font-semibold text-muted-foreground">
                        <th scope="col" className="py-2.5 px-4">Item / Insumo</th>
                        <th scope="col" className="py-2.5 px-4 text-right">Quantidade</th>
                        {podeVerValores && (
                          <>
                            <th scope="col" className="py-2.5 px-4 text-right">Custo Unitário</th>
                            <th scope="col" className="py-2.5 px-4 text-right">Subtotal</th>
                          </>
                        )}
                        <th scope="col" className="py-2.5 px-4">Status Logístico</th>
                        <th scope="col" className="py-2.5 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {materiais.map((mat) => {
                        const nomeExibicao = mat.produtoNome;
                        return (
                          <tr
                            key={mat.id}
                            className="hover:bg-surface-subtle/50 transition-colors"
                          >
                            <td className="py-2.5 px-4">
                              <p className="text-sm font-semibold text-foreground leading-tight">
                                {nomeExibicao}
                              </p>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {mat.tipo && mat.tipo !== nomeExibicao ? `${mat.tipo} · ` : ""}
                                {mat.unidade ? `${mat.unidade} · ` : ""}
                                <span className="font-mono">#{mat.id}</span>
                              </p>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              <div className="inline-flex flex-col items-end gap-1">
                                <span className="text-sm font-bold text-foreground tabular-nums">
                                  {mat.quantidade}
                                  {mat.unidade ? (
                                    <span className="text-xs font-sans font-normal text-muted-foreground ml-1">
                                      {mat.unidade}
                                    </span>
                                  ) : null}
                                </span>
                                {renderCampoUtilizada(mat, nomeExibicao)}
                              </div>
                            </td>
                            {podeVerValores && (
                              <>
                                <td className="py-2.5 px-4 text-right font-mono text-sm text-foreground-secondary tabular-nums whitespace-nowrap">
                                  {typeof mat.custoUnitario === "number"
                                    ? formatarMoeda(mat.custoUnitario)
                                    : "—"}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                                  {typeof mat.custoUnitario === "number"
                                    ? formatarMoeda(mat.custoUnitario * mat.quantidade)
                                    : "—"}
                                </td>
                              </>
                            )}
                            <td className="py-2.5 px-4">{renderSeletorStatus(mat, nomeExibicao)}</td>
                            <td className="py-2.5 px-4 text-right">{renderAcoesLinha(mat)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {podeVerValores && possuiCustos && (
                      <tfoot>
                        <tr className="bg-surface-subtle/60 border-t border-border-subtle text-sm">
                          <td
                            colSpan={3}
                            className="py-2.5 px-4 text-right font-semibold text-foreground-secondary"
                          >
                            Total estimado dos materiais
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-foreground tabular-nums whitespace-nowrap">
                            {formatarMoeda(totalMateriaisEstimado)}
                          </td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-border-subtle text-xs">
                    {materiais.map((mat) => {
                      const nomeExibicao = mat.produtoNome;
                      return (
                        <li key={mat.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground leading-snug">
                                {nomeExibicao}
                              </p>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {mat.tipo && mat.tipo !== nomeExibicao ? `${mat.tipo} · ` : ""}
                                {mat.unidade ? `${mat.unidade} · ` : ""}
                                <span className="font-mono">#{mat.id}</span>
                              </p>
                            </div>
                            <div className="shrink-0">{renderAcoesLinha(mat)}</div>
                          </div>

                          <div
                            className={cn(
                              "grid gap-2 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-2",
                              podeVerValores ? "grid-cols-3" : "grid-cols-1"
                            )}
                          >
                            <div>
                              <p className="text-[10px] text-muted-foreground">Qtd.</p>
                              <p className="font-mono font-semibold text-foreground tabular-nums">
                                {mat.quantidade} {mat.unidade || ""}
                              </p>
                            </div>
                            {podeVerValores && (
                              <>
                                <div>
                                  <p className="text-[10px] text-muted-foreground">Unitário</p>
                                  <p className="font-mono text-foreground-secondary tabular-nums">
                                    {typeof mat.custoUnitario === "number"
                                      ? formatarMoeda(mat.custoUnitario)
                                      : "—"}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className="text-[10px] text-muted-foreground">Subtotal</p>
                                  <p className="font-mono font-semibold text-foreground tabular-nums">
                                    {typeof mat.custoUnitario === "number"
                                      ? formatarMoeda(mat.custoUnitario * mat.quantidade)
                                      : "—"}
                                  </p>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div>{renderCampoUtilizada(mat, nomeExibicao)}</div>
                            <div>{renderSeletorStatus(mat, nomeExibicao)}</div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {podeVerValores && possuiCustos && (
                    <div className="px-3.5 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground-secondary">
                        Total estimado dos materiais
                      </span>
                      <span className="font-mono font-bold text-sm text-foreground tabular-nums">
                        {formatarMoeda(totalMateriaisEstimado)}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
  );
}
