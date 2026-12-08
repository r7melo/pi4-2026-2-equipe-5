import { useId, useRef, useState } from "react";
import { Filter } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/Button";
import { DateRangePickerBR } from "@/shared/components/ui/DateRangePickerBR";
import { Drawer } from "@/shared/components/ui/Drawer";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { SelectCampo, type OpcaoSelect } from "@/shared/components/ui/SelectCampo";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { CATEGORIAS_OBRA } from "@/shared/constants/categoriasObra";
import { COLUNAS_QUADRO_KANBAN, type ColunaKanbanId } from "@/shared/constants/kanbanStatus";
import { STATUS_LOGISTICO_OPERACIONAIS } from "@/shared/constants/statusLogistico";
import { cn } from "@/shared/lib/utils";
import type { AlocacaoFiltroKanban } from "../stores/useKanbanFilterStore";

interface KanbanFilterDrawerProps {
  categoriaFiltro: string;
  setCategoriaFiltro: (cat: string) => void;
  statusFiltro?: "" | ColunaKanbanId;
  setStatusFiltro?: (status: "" | ColunaKanbanId) => void;
  materialFiltro: string;
  setMaterialFiltro: (mat: string) => void;
  alocacaoFiltro?: AlocacaoFiltroKanban;
  setAlocacaoFiltro?: (alocacao: AlocacaoFiltroKanban) => void;
  apenasAtrasadas?: boolean;
  setApenasAtrasadas?: (valor: boolean) => void;
  exibirArquivadas?: boolean;
  setExibirArquivadas?: (valor: boolean) => void;
  dataFimDe?: string;
  setDataFimDe?: (data: string) => void;
  dataFimAte?: string;
  setDataFimAte?: (data: string) => void;
  onLimparFiltros: () => void;
  temFiltroAtivo: boolean;
  temLimpezaDisponivel: boolean;
  compacto?: boolean;
}

const OPCOES_CATEGORIA: ReadonlyArray<OpcaoSelect> = [
  { valor: "", rotulo: "Todas" },
  ...CATEGORIAS_OBRA.map((cat) => ({ valor: cat, rotulo: cat })),
];

const OPCOES_ETAPA: ReadonlyArray<OpcaoSelect<"" | ColunaKanbanId>> = [
  { valor: "", rotulo: "Todas" },
  ...COLUNAS_QUADRO_KANBAN.map((col) => ({ valor: col.id, rotulo: col.label })),
];

const OPCOES_ETAPA_MATERIAL: ReadonlyArray<OpcaoSelect> = [
  { valor: "", rotulo: "Todos" },
  ...STATUS_LOGISTICO_OPERACIONAIS.map((op) => ({
    valor: op.rotuloTitulo,
    rotulo: op.rotuloTitulo,
  })),
];

const OPCOES_ALOCACAO: ReadonlyArray<OpcaoSelect<AlocacaoFiltroKanban>> = [
  { valor: "todas", rotulo: "Todas" },
  { valor: "alocada", rotulo: "Alocada" },
  { valor: "sem_equipe", rotulo: "Sem equipe" },
];

export function KanbanFilterDrawer({
  categoriaFiltro,
  setCategoriaFiltro,
  statusFiltro = "",
  setStatusFiltro,
  materialFiltro,
  setMaterialFiltro,
  alocacaoFiltro = "todas",
  setAlocacaoFiltro,
  apenasAtrasadas = false,
  setApenasAtrasadas,
  exibirArquivadas = false,
  setExibirArquivadas,
  dataFimDe = "",
  setDataFimDe,
  dataFimAte = "",
  setDataFimAte,
  onLimparFiltros,
  temFiltroAtivo,
  temLimpezaDisponivel,
  compacto = true,
}: KanbanFilterDrawerProps) {
  const baseId = useId();
  const botaoFiltrosRef = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);
  const [prevAberto, setPrevAberto] = useState(false);
  const [rascunhoCategoria, setRascunhoCategoria] = useState(categoriaFiltro);
  const [rascunhoStatus, setRascunhoStatus] = useState<"" | ColunaKanbanId>(statusFiltro);
  const [rascunhoMaterial, setRascunhoMaterial] = useState(materialFiltro);
  const [rascunhoAlocacao, setRascunhoAlocacao] = useState<AlocacaoFiltroKanban>(alocacaoFiltro);
  const [rascunhoAtrasadas, setRascunhoAtrasadas] = useState(apenasAtrasadas);
  const [rascunhoArquivadas, setRascunhoArquivadas] = useState(exibirArquivadas);
  const [rascunhoDataFimDe, setRascunhoDataFimDe] = useState(dataFimDe);
  const [rascunhoDataFimAte, setRascunhoDataFimAte] = useState(dataFimAte);
  const [limpezas, setLimpezas] = useState(0);

  if (prevAberto !== aberto) {
    setPrevAberto(aberto);
    if (aberto) {
      setRascunhoCategoria(categoriaFiltro);
      setRascunhoStatus(statusFiltro);
      setRascunhoMaterial(materialFiltro);
      setRascunhoAlocacao(alocacaoFiltro);
      setRascunhoAtrasadas(apenasAtrasadas);
      setRascunhoArquivadas(exibirArquivadas);
      setRascunhoDataFimDe(dataFimDe);
      setRascunhoDataFimAte(dataFimAte);
      setLimpezas(0);
    }
  }

  const totalAtivos =
    (categoriaFiltro ? 1 : 0) +
    (statusFiltro ? 1 : 0) +
    (materialFiltro ? 1 : 0) +
    (alocacaoFiltro !== "todas" ? 1 : 0) +
    (apenasAtrasadas ? 1 : 0) +
    (exibirArquivadas ? 1 : 0) +
    (dataFimDe || dataFimAte ? 1 : 0);

  const temRascunhoAtivo = Boolean(
    rascunhoCategoria ||
      rascunhoStatus ||
      rascunhoMaterial ||
      rascunhoAlocacao !== "todas" ||
      rascunhoAtrasadas ||
      rascunhoArquivadas ||
      rascunhoDataFimDe ||
      rascunhoDataFimAte
  );

  const handleLimpar = () => {
    setRascunhoCategoria("");
    setRascunhoStatus("");
    setRascunhoMaterial("");
    setRascunhoAlocacao("todas");
    setRascunhoAtrasadas(false);
    setRascunhoArquivadas(false);
    setRascunhoDataFimDe("");
    setRascunhoDataFimAte("");
    onLimparFiltros();
    setLimpezas((n) => n + 1);
    toast.info("Filtros do funil redefinidos");
  };

  const handleAplicar = () => {
    setCategoriaFiltro(rascunhoCategoria);
    setStatusFiltro?.(rascunhoStatus);
    setMaterialFiltro(rascunhoMaterial);
    setAlocacaoFiltro?.(rascunhoAlocacao);
    setApenasAtrasadas?.(rascunhoAtrasadas);
    setExibirArquivadas?.(rascunhoArquivadas);
    setDataFimDe?.(rascunhoDataFimDe);
    setDataFimAte?.(rascunhoDataFimAte);
    setAberto(false);
    toast.success("Filtros aplicados ao funil");
  };

  return (
    <div className="shrink-0">
      <TooltipTexto texto="Filtros do funil">
        <button
          type="button"
          ref={botaoFiltrosRef}
          aria-label="Filtros"
          aria-expanded={aberto}
          onClick={() => setAberto(true)}
          className={cn(
            "controle-compacto relative inline-flex items-center justify-center text-xs font-medium rounded-md border transition-colors cursor-pointer shrink-0",
            compacto ? "w-7 h-7" : "w-9 h-9",
            temFiltroAtivo
              ? "bg-info-light text-info border-info-border"
              : "bg-surface text-foreground-muted border-border-strong hover:bg-surface-subtle"
          )}
        >
          <Filter className="w-3.5 h-3.5" aria-hidden="true" />
          {temFiltroAtivo && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-info text-primary-foreground text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
              {totalAtivos}
            </span>
          )}
        </button>
      </TooltipTexto>

      <Drawer
        isOpen={aberto}
        onClose={() => setAberto(false)}
        tamanho="lg"
        titulo="Filtros do funil"
        icone={<Filter className="w-4 h-4 text-info" aria-hidden="true" />}
        focoRetorno={() => botaoFiltrosRef.current}
      >
        <div role="status" aria-live="polite" className="sr-only">
          {limpezas > 0
            ? limpezas % 2 === 1
              ? "Filtros do funil redefinidos"
              : "Filtros do funil redefinidos."
            : ""}
        </div>

        <form
          id={`${baseId}-form`}
          onSubmit={(e) => {
            e.preventDefault();
            handleAplicar();
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-border-subtle text-xs"
        >
          <section className="p-4 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Obra e etapa
            </h3>

            <div>
              <span className="block text-[11px] font-medium text-muted-foreground mb-1">
                Categoria
              </span>
              <SegmentedControl
                ariaLabel="Categoria da obra"
                tamanho="sm"
                larguraTotal
                valor={rascunhoCategoria}
                onChange={setRascunhoCategoria}
                opcoes={OPCOES_CATEGORIA}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-etapa`}
                className="block text-[11px] font-medium text-muted-foreground mb-1"
              >
                Etapa da obra
              </label>
              <SelectCampo
                id={`${baseId}-etapa`}
                valor={rascunhoStatus}
                onChange={setRascunhoStatus}
                opcoes={OPCOES_ETAPA}
              />
            </div>
          </section>

          <section className="p-4 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Materiais e equipe
            </h3>

            <div>
              <label
                htmlFor={`${baseId}-material`}
                className="block text-[11px] font-medium text-muted-foreground mb-1"
              >
                Etapa do material
              </label>
              <SelectCampo
                id={`${baseId}-material`}
                valor={rascunhoMaterial}
                onChange={setRascunhoMaterial}
                opcoes={OPCOES_ETAPA_MATERIAL}
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-muted-foreground mb-1">
                Alocação de equipe
              </span>
              <SegmentedControl
                ariaLabel="Alocação de equipe"
                tamanho="sm"
                larguraTotal
                valor={rascunhoAlocacao}
                onChange={setRascunhoAlocacao}
                opcoes={OPCOES_ALOCACAO}
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rascunhoAtrasadas}
                  onChange={(e) => setRascunhoAtrasadas(e.target.checked)}
                  className="w-4 h-4 accent-info rounded cursor-pointer"
                />
                <span className="font-medium text-foreground">
                  Apenas obras em atraso
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rascunhoArquivadas}
                  onChange={(e) => setRascunhoArquivadas(e.target.checked)}
                  className="w-4 h-4 accent-info rounded cursor-pointer"
                />
                <span className="font-medium text-foreground">
                  Exibir concluídas arquivadas (&gt;30 dias)
                </span>
              </label>
            </div>
          </section>

          <section className="p-4 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Períodos (dd/mm/aaaa)
            </h3>

            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-termino`}
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Previsão de término
              </label>
              <DateRangePickerBR
                id={`${baseId}-termino`}
                variante="campo"
                align="end"
                className="w-full"
                dataInicial={rascunhoDataFimDe}
                dataFinal={rascunhoDataFimAte}
                onChange={(inicio, fim) => {
                  setRascunhoDataFimDe(inicio);
                  setRascunhoDataFimAte(fim);
                }}
                onLimpar={() => {
                  setRascunhoDataFimDe("");
                  setRascunhoDataFimAte("");
                }}
                ariaLabel="Período de previsão de término"
                labelLimpar="Limpar período de término"
              />
            </div>
          </section>
        </form>

        <div className="px-4 py-3 border-t border-border-subtle bg-surface-subtle shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!temLimpezaDisponivel && !temRascunhoAtivo}
              onClick={handleLimpar}
              className="h-8 rounded-md hover:bg-muted text-foreground font-semibold shadow-none"
            >
              Limpar
            </Button>

            <Button
              type="submit"
              form={`${baseId}-form`}
              size="sm"
              className="h-8 rounded-md font-semibold shadow-none"
            >
              Aplicar filtros
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}

export default KanbanFilterDrawer;
