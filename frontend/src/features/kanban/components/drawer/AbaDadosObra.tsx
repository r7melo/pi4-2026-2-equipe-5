import { useState, type ReactNode } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { DatePickerBR } from "@/shared/components/ui/DatePickerBR";
import { isoParaDataBR } from "@/shared/lib/datas/br";
import { dataCivilValida } from "@/shared/lib/datas/civil";
import { cn } from "@/shared/lib/utils";
import type {
  ObraKanbanCard,
  ObraDetalheKanban,
  EditarObraKanbanPayload,
  EquipeAlocadaResumo,
} from "../../types/gavetaKanban";

interface AbaDadosObraProps {
  card: ObraKanbanCard;
  detalhe?: ObraDetalheKanban;
  canEdit: boolean;
  equipeAlocada: EquipeAlocadaResumo | null;
  loadingDetalhe: boolean;
  onSalvar?: (id: number, payload: EditarObraKanbanPayload) => Promise<void>;
  isSalvando?: boolean;
  renderSecaoEquipe?: (canEdit: boolean) => ReactNode;
}

function criarCampos(card: ObraKanbanCard, detalhe?: ObraDetalheKanban) {
  return {
    endereco: (detalhe ? detalhe.endereco : card.endereco) ?? "",
    quantidadePaineis: String((detalhe ? detalhe.quantidadePaineis : card.quantidadePaineis) ?? ""),
    quantidadeInversores: detalhe?.quantidadeInversores != null ? String(detalhe.quantidadeInversores) : "",
    previsaoFim: detalhe?.dataFimEstimada ?? card.dataFimEstimada ?? "",
    observacoes: detalhe?.descricao ?? detalhe?.observacoes ?? card.observacoes ?? "",
  };
}
type CamposDadosObra = ReturnType<typeof criarCampos>;

export function AbaDadosObra({
  card,
  detalhe,
  canEdit,
  equipeAlocada,
  loadingDetalhe,
  onSalvar,
  isSalvando = false,
  renderSecaoEquipe,
}: AbaDadosObraProps) {
  const [formDados, setFormDados] = useState(() => criarCampos(card, detalhe));
  const [detalheAnterior, setDetalheAnterior] = useState(detalhe);
  const [editados, setEditados] = useState<ReadonlyMap<keyof CamposDadosObra, symbol>>(() => new Map());
  // Hidratar os mesmos controles, sem remontar o formulário nem sobrescrever rascunhos.
  if (detalhe !== detalheAnterior) {
    setDetalheAnterior(detalhe);
    if (detalhe) {
      const novos = criarCampos(card, detalhe);
      setFormDados(atual => ({
        endereco: editados.has('endereco') ? atual.endereco : novos.endereco,
        quantidadePaineis: editados.has('quantidadePaineis') ? atual.quantidadePaineis : novos.quantidadePaineis,
        quantidadeInversores: editados.has('quantidadeInversores') ? atual.quantidadeInversores : novos.quantidadeInversores,
        previsaoFim: editados.has('previsaoFim') ? atual.previsaoFim : novos.previsaoFim,
        observacoes: editados.has('observacoes') ? atual.observacoes : novos.observacoes,
      }));
    }
  }
  const editarCampo = <K extends keyof CamposDadosObra>(campo: K, valor: CamposDadosObra[K]) => {
    setFormDados(atual => ({ ...atual, [campo]: valor }));
    setEditados(atual => new Map(atual).set(campo, Symbol()));
  };

  const [erroEndereco, setErroEndereco] = useState(false);
  const [erroPrevisao, setErroPrevisao] = useState(false);

  const integrantes = equipeAlocada?.integrantes ?? [];
  const previstas = equipeAlocada?.pessoasPrevistas ?? 0;
  const alocados = equipeAlocada?.pessoasAlocadas ?? integrantes.length;
  const faltantes = equipeAlocada?.pessoasFaltantes ?? Math.max(0, previstas - alocados);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || loadingDetalhe || !onSalvar) return;

    if (!formDados.endereco.trim() && criarCampos(card, detalhe).endereco.trim()) {
      setErroEndereco(true);
      document.getElementById("endereco-kanban")?.focus();
      toast.error("O endereço da obra é obrigatório.");
      return;
    }

    let previsaoISO: string | undefined;
    const previsaoLimpa = formDados.previsaoFim.trim();
    if (previsaoLimpa) {
      if (!dataCivilValida(previsaoLimpa)) {
        setErroPrevisao(true);
        document.getElementById("campo-abadadosobra-2")?.focus();
        toast.error("Informe uma data válida no formato dd/mm/aaaa.");
        return;
      }
      previsaoISO = previsaoLimpa;
    }

    const inversoresLimpo = formDados.quantidadeInversores.trim();
    const inversoresNum = inversoresLimpo !== "" ? Number(inversoresLimpo) : undefined;

    try {
      await onSalvar(card.id, {
        endereco: formDados.endereco.trim() || undefined,
        quantidadePaineis: formDados.quantidadePaineis.trim() ? Number(formDados.quantidadePaineis) : undefined,
        ...(inversoresNum !== undefined && Number.isFinite(inversoresNum)
          ? { quantidadeInversores: inversoresNum }
          : {}),
        dataFimEstimada: previsaoISO,
        descricao: formDados.observacoes.trim() || undefined,
      });
      // Liberar só o rascunho confirmado; digitação durante o PUT continua protegida.
      setEditados(atual => new Map([...atual].filter(([campo, versao]) => editados.get(campo) !== versao)));
    } catch {
      // Erro gerenciado no onError do hook
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-3 space-y-1">
            <label htmlFor="endereco-kanban" className="text-xs font-semibold text-foreground-muted block">
              Endereço
            </label>
            <input
              id="endereco-kanban"
              name="endereco"
              aria-describedby={erroEndereco ? "erro-endereco-kanban" : undefined}
              type="text"
              autoComplete="street-address"
              value={formDados.endereco}
              onChange={(e) => {
                editarCampo('endereco', e.target.value);
                if (erroEndereco) setErroEndereco(false);
              }}
              disabled={!canEdit || loadingDetalhe}
              aria-invalid={erroEndereco}
              className={cn(
                "w-full h-9 text-xs px-2.5 bg-surface-subtle focus:bg-surface text-foreground border rounded-lg disabled:bg-muted disabled:text-muted-foreground",
                erroEndereco ? "border-destructive" : "border-border-strong"
              )}
              placeholder="Não informado"
            />
            {erroEndereco && (
              <p id="erro-endereco-kanban" className="text-xs text-destructive">
                O endereço da obra é obrigatório.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="campo-abadadosobra-1" className="text-xs font-semibold text-foreground-muted block">
              Painéis
            </label>
            <input
              id="campo-abadadosobra-1"
              type="number"
              min="1"
              step="1"
              required={criarCampos(card, detalhe).quantidadePaineis !== ''}
              placeholder="Não informado"
              value={formDados.quantidadePaineis}
              onChange={(e) => editarCampo('quantidadePaineis', e.target.value)}
              disabled={!canEdit || loadingDetalhe}
              className="w-full h-9 text-xs px-2.5 bg-surface-subtle focus:bg-surface text-foreground border border-border-strong rounded-lg tabular-nums disabled:bg-muted disabled:text-muted-foreground"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="campo-abadadosobra-inversores" className="text-xs font-semibold text-foreground-muted block">
              Inversores
            </label>
            <input
              id="campo-abadadosobra-inversores"
              type="number"
              min="0"
              step="1"
              placeholder="Não informado"
              required={detalhe?.quantidadeInversores != null}
              value={formDados.quantidadeInversores}
              onChange={(e) => editarCampo('quantidadeInversores', e.target.value)}
              disabled={!canEdit || loadingDetalhe}
              className="w-full h-9 text-xs px-2.5 bg-surface-subtle focus:bg-surface text-foreground border border-border-strong rounded-lg tabular-nums disabled:bg-muted disabled:text-muted-foreground"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="campo-abadadosobra-2" className="text-xs font-semibold text-foreground-muted block">
              Previsão de Término
            </label>
            <DatePickerBR
              id="campo-abadadosobra-2"
              valor={formDados.previsaoFim}
              onChange={(iso) => {
                editarCampo('previsaoFim', iso);
                if (erroPrevisao) setErroPrevisao(false);
              }}
              onLimpar={() => {
                editarCampo('previsaoFim', "");
                if (erroPrevisao) setErroPrevisao(false);
              }}
              invalido={erroPrevisao}
              ariaDescribedBy={erroPrevisao ? "erro-previsao-kanban" : undefined}
              disabled={!canEdit || loadingDetalhe}
              align="end"
              className={cn(
                !erroPrevisao && "border-border-strong",
                "disabled:bg-muted disabled:text-muted-foreground"
              )}
            />
            {erroPrevisao && (
              <p id="erro-previsao-kanban" className="text-xs text-destructive">
                Data inválida. Use dd/mm/aaaa.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="campo-abadadosobra-obs" className="text-xs font-semibold text-foreground-muted block">
            Observações de campo
          </label>
          <textarea
            id="campo-abadadosobra-obs"
            rows={3}
            value={formDados.observacoes}
            onChange={(e) => editarCampo('observacoes', e.target.value)}
            disabled={!canEdit || loadingDetalhe}
            className="w-full text-xs p-2.5 bg-surface-subtle focus:bg-surface text-foreground border border-border-strong rounded-lg disabled:bg-muted disabled:text-muted-foreground placeholder-subtle-foreground"
            placeholder="Adicione observações de acesso, telhado ou orientações para a equipe..."
          />
        </div>

        {canEdit && onSalvar ? (
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSalvando || loadingDetalhe}
              className="h-8 px-3.5 controle-compacto flex items-center gap-1.5 shrink-0"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSalvando ? "Salvando..." : "Salvar Alterações"}</span>
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Edição cadastral indisponível para o seu perfil (use Comentários para observações).
          </p>
        )}
      </form>

      {renderSecaoEquipe ? (
        renderSecaoEquipe(canEdit)
      ) : (
        <section className="space-y-2.5 pt-3 border-t border-border-subtle">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground">Equipe temporal</h3>
            {equipeAlocada ? (
              faltantes > 0 ? (
                <Badge variante="warning" tamanho="sm" className="tabular-nums">
                  {alocados}/{previstas} · Falta {faltantes}
                </Badge>
              ) : (
                <Badge variante="success" tamanho="sm" className="tabular-nums">
                  {alocados}/{previstas} · Completa
                </Badge>
              )
            ) : (
              <Badge variante="neutral" tamanho="sm">
                Sem programação
              </Badge>
            )}
          </div>

          {integrantes.length > 0 ? (
            <div className="rounded-lg bg-surface-subtle divide-y divide-border-subtle text-xs">
              {integrantes.map((inst) => {
                const entCurto = isoParaDataBR(inst.dataEntrada).slice(0, 5);
                const saiCurto = isoParaDataBR(inst.dataSaida).slice(0, 5);
                const janelaInst = entCurto && saiCurto ? `${entCurto} – ${saiCurto}` : entCurto || saiCurto;
                return (
                  <div key={inst.usuarioId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground truncate">{inst.nome}</span>
                    {janelaInst && (
                      <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">{janelaInst}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground rounded-lg bg-surface-subtle px-3.5 py-2.5">
              Nenhum instalador alocado para esta obra no cronograma.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
