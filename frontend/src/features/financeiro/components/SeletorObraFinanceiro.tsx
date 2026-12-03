import { useEffect, useState } from "react";
import { Badge } from "@/shared/components/ui/Badge";
import { ComboboxPesquisavel } from "@/shared/components/ui/ComboboxPesquisavel";
import { SearchInput } from "@/shared/components/ui/SearchInput";
import { rotuloStatusObra, varianteStatusObra } from "@/shared/lib/statusObra";
import type { ObraResumoCatalogo } from "@/shared/types/catalogoObras";

interface Props {
  obras: ObraResumoCatalogo[];
  obraIdSelecionada: number | null;
  onSelecionar: (id: number) => void;
}

export function SeletorObraFinanceiro({ obras, obraIdSelecionada, onSelecionar }: Props) {
  const [busca, setBusca] = useState("");
  const [desktop, setDesktop] = useState(() =>
    typeof window === "undefined" || typeof window.matchMedia !== "function"
      ? true : window.matchMedia("(min-width: 768px)").matches
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(min-width: 768px)");
    const atualizar = () => setDesktop(media.matches);
    media.addEventListener("change", atualizar);
    return () => media.removeEventListener("change", atualizar);
  }, []);
  const obrasFiltradas = obras.filter(obra => obra.clienteNome.toLowerCase().includes(busca.toLowerCase()));
  const obraAtual = obras.find(obra => obra.id === obraIdSelecionada);
  return (
    desktop ? (
            /* Painel lateral desktop: lista de obras */
            <div className="w-72 shrink-0 border-r border-border-subtle bg-surface flex flex-col overflow-hidden">
              <div className="p-3 border-b border-border-subtle">
                <SearchInput
                  valor={busca}
                  onChange={setBusca}
                  placeholder="Buscar obra por cliente..."
                  ariaLabel="Buscar obra por cliente"
                  tamanho="sm"
                />
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-border-subtle">
                {obrasFiltradas.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    Nenhuma obra corresponde à busca.
                  </div>
                ) : (
                  obrasFiltradas.map((obra) => {
                    const ativa = obra.id === obraIdSelecionada;
                    return (
                      <button
                        key={obra.id}
                        data-obra-id={obra.id}
                        type="button"
                        onClick={() => onSelecionar(obra.id)}
                        className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1 cursor-pointer ${
                          ativa
                            ? "bg-surface-subtle font-semibold border-l-2 border-l-primary"
                            : "hover:bg-surface-subtle"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {obra.clienteNome}
                          </span>
                          <Badge
                            variante={varianteStatusObra(obra.status)}
                            tamanho="xs"
                            comBorda
                            className="shrink-0 font-medium"
                          >
                            {rotuloStatusObra(obra.status)}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="truncate">
                            {obra.categoria || "Residencial"}
                            {obra.cidade ? ` · ${obra.cidade}` : ""}
                          </span>
                          <span className="tabular-nums shrink-0">
                            {obra.quantidadePaineis ?? 0} painéis
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Barra compacta mobile: evita empilhar todas as obras acima do DRE */
            <div className="p-3 border-b border-border-subtle bg-surface shrink-0">
              <ComboboxPesquisavel
                key={obraAtual?.id ?? "vazio"}
                compacto
                ariaLabel="Selecionar obra"
                listboxAriaLabel="Obras no módulo financeiro"
                placeholder="Selecionar ou buscar obra..."
                opcoes={obras.map((obra) => ({
                  valor: String(obra.id),
                  rotulo: obra.clienteNome,
                  subtitulo: `${obra.categoria || "Residencial"}${obra.cidade ? ` · ${obra.cidade}` : ""} · ${obra.quantidadePaineis ?? 0} painéis`,
                  badge: rotuloStatusObra(obra.status),
                  badgeVariante:
                    obra.status === "Concluido"
                      ? "success"
                      : obra.status === "EmAndamento"
                        ? "warning"
                        : "muted",
                }))}
                valorSelecionado={obraIdSelecionada ? String(obraIdSelecionada) : ""}
                textoInicial={obraAtual?.clienteNome ?? ""}
                onSelecionar={(valor) => {
                  if (valor) onSelecionar(Number(valor));
                }}
              />
            </div>
          )
  );
}
