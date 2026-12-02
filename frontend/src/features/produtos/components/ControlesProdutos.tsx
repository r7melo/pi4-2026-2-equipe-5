import { RotateCcw } from "lucide-react";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { SearchInput } from "@/shared/components/ui/SearchInput";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import type { StatusFiltroProduto } from "../types/gestaoProdutosUI";

interface ControlesProdutosProps {
  desktop: boolean;
  podeGerenciar: boolean;
  buscaNome: string;
  setBuscaNome: (valor: string) => void;
  filtroTipo: string;
  setFiltroTipo: (valor: string) => void;
  filtroStatus: StatusFiltroProduto;
  setFiltroStatus: (valor: StatusFiltroProduto) => void;
  categoriasDisponiveis: string[];
  possuiFiltrosAtivos: boolean;
  limparFiltros: () => void;
}
const OPCOES_STATUS = [
  { valor: "ativos", rotulo: "Ativos" },
  { valor: "inativos", rotulo: "Inativos" },
  { valor: "todos", rotulo: "Todos" },
] as const;

export function ControlesProdutos({
  desktop, podeGerenciar, buscaNome, setBuscaNome, filtroTipo, setFiltroTipo,
  filtroStatus, setFiltroStatus, categoriasDisponiveis, possuiFiltrosAtivos, limparFiltros,
}: ControlesProdutosProps) {
  const botaoLimparFiltros = (
    <IconActionButton
      size="sm"
      onClick={limparFiltros}
      disabled={!possuiFiltrosAtivos}
      label="Limpar filtros"
      className="border border-border-subtle bg-surface text-foreground-muted disabled:opacity-35 disabled:hover:bg-surface"
    >
      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
    </IconActionButton>
  );

  return desktop ? (
    <div role="region" aria-label="Filtros de produtos" className="flex items-center gap-1.5 shrink-0">
      <SearchInput
        valor={buscaNome}
        onChange={setBuscaNome}
        placeholder="Buscar produto..."
        ariaLabel="Buscar produto por nome ou especificação"
        tamanho="xs"
        className="w-48"
      />
      <select
        aria-label="Filtrar por categoria"
        value={filtroTipo}
        onChange={(e) => setFiltroTipo(e.target.value)}
        className="controle-compacto h-7 rounded-md border border-border-strong bg-surface px-2 text-xs text-foreground cursor-pointer"
      >
        <option value="">Todas as categorias</option>
        {categoriasDisponiveis.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
      </select>
      {podeGerenciar && (
        <SegmentedControl
          opcoes={OPCOES_STATUS}
          valor={filtroStatus}
          onChange={setFiltroStatus}
          ariaLabel="Status dos produtos"
          tamanho="xs"
        />
      )}
      {botaoLimparFiltros}
    </div>
  ) : (
    <div role="region" aria-label="Filtros de produtos" className="basis-full w-full pt-1 space-y-1.5">
      <div className="flex items-center gap-1.5">
        <SearchInput
          valor={buscaNome}
          onChange={setBuscaNome}
          placeholder="Buscar produto..."
          ariaLabel="Buscar produto por nome ou especificação"
          tamanho="xs"
          maxLength={200}
          className="flex-1 min-w-0"
        />
        <select
          aria-label="Filtrar por categoria"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value)}
          className="controle-compacto h-7 w-28 shrink-0 rounded-md border border-border-strong bg-surface px-1.5 text-xs text-foreground"
        >
          <option value="">Categorias</option>
          {categoriasDisponiveis.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between gap-2">
        {podeGerenciar && (
          <SegmentedControl
            opcoes={OPCOES_STATUS}
            valor={filtroStatus}
            onChange={setFiltroStatus}
            ariaLabel="Status dos produtos"
            tamanho="xs"
            larguraTotal
            className="flex-1 h-7"
          />
        )}
        {botaoLimparFiltros}
      </div>
    </div>
  );
}
