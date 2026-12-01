import { useMemo, useState, type Ref } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/shared/components/shadcn/combobox";
import { cn } from "@/shared/lib/utils";

export interface OpcaoCombobox {
  valor: string;
  rotulo: string;
  subtitulo?: string;
  badge?: string;
  badgeVariante?: "success" | "warning" | "muted";
  desabilitada?: boolean;
  textoBusca?: string;
}

export interface ComboboxPesquisavelProps {
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  ariaLabel?: string;
  listboxAriaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  opcoes: OpcaoCombobox[];
  valorSelecionado: string;
  textoInicial?: string;
  placeholder?: string;
  mensagemVazia?: string;
  desabilitado?: boolean;
  compacto?: boolean;
  direcao?: "baixo" | "cima";
  permitirTextoLivre?: boolean;
  onSelecionar: (valor: string, opcao?: OpcaoCombobox) => void;
  onTextoChange?: (texto: string) => void;
  className?: string;
}

function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const BADGE_CLASSES: Record<NonNullable<OpcaoCombobox["badgeVariante"]>, string> = {
  success: "bg-success-light text-success",
  warning: "bg-warning-light text-warning",
  muted: "bg-muted text-muted-foreground",
};

export function ComboboxPesquisavel({
  id,
  inputRef,
  ariaLabel,
  listboxAriaLabel,
  ariaInvalid,
  ariaDescribedBy,
  opcoes,
  valorSelecionado,
  textoInicial = "",
  placeholder = "Pesquisar...",
  mensagemVazia,
  desabilitado = false,
  compacto = false,
  direcao = "baixo",
  permitirTextoLivre = false,
  onSelecionar,
  onTextoChange,
  className,
}: ComboboxPesquisavelProps) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState(textoInicial);
  const [digitouBusca, setDigitouBusca] = useState(false);

  const opcaoSelecionada = useMemo(
    () => opcoes.find((o) => o.valor === valorSelecionado) ?? null,
    [opcoes, valorSelecionado],
  );

  const opcoesFiltradas = useMemo(() => {
    if (!digitouBusca) return opcoes;
    const termo = normalizarBusca(busca);
    if (!termo) return opcoes;
    return opcoes.filter((o) =>
      normalizarBusca([o.rotulo, o.subtitulo, o.textoBusca].filter(Boolean).join(" ")).includes(termo),
    );
  }, [busca, digitouBusca, opcoes]);

  const valorExibido =
    aberto && digitouBusca
      ? busca
      : opcaoSelecionada
        ? opcaoSelecionada.rotulo
        : valorSelecionado || permitirTextoLivre
          ? busca
          : "";

  const textoVazio =
    mensagemVazia ??
    (digitouBusca && busca.trim()
      ? `Nenhum resultado para "${busca.trim()}".`
      : "Nenhuma opção disponível.");

  return (
    <Combobox<OpcaoCombobox>
      items={opcoesFiltradas}
      filter={null}
      open={aberto}
      onOpenChange={(proximo) => {
        if (desabilitado) return;
        setAberto(proximo);
        if (!proximo) {
          setDigitouBusca(false);
        }
      }}
      value={opcaoSelecionada}
      inputValue={valorExibido}
      itemToStringLabel={(op) => op?.rotulo ?? ""}
      isItemEqualToValue={(a, b) => a.valor === b.valor}
      disabled={desabilitado}
      onInputValueChange={(texto, details) => {
        if (details.reason === "input-change" || details.reason === "input-clear") {
          setBusca(texto);
          setDigitouBusca(true);
          if (valorSelecionado) onSelecionar("", undefined);
          onTextoChange?.(texto);
          if (!aberto && !desabilitado) setAberto(true);
        }
      }}
      onValueChange={(op) => {
        if (!op || op.desabilitada) return;
        onSelecionar(op.valor, op);
        setBusca(op.rotulo);
        setDigitouBusca(false);
        setAberto(false);
      }}
    >
      <div className={cn("relative", className)}>
        <ComboboxInput
          id={id}
          ref={inputRef}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          disabled={desabilitado}
          placeholder={placeholder}
          onFocus={() => {
            if (desabilitado) return;
            setDigitouBusca(false);
            setAberto(true);
          }}
          onClick={() => {
            if (!desabilitado && !aberto) {
              setDigitouBusca(false);
              setAberto(true);
            }
          }}
          className={cn(
            compacto
              ? "controle-compacto h-8 text-xs px-2.5 pr-7 rounded-md bg-surface disabled:opacity-55"
              : "h-10 text-sm px-3.5 pr-9 rounded-lg bg-surface-subtle focus:bg-surface disabled:opacity-60",
          )}
        />

        <ComboboxTrigger
          disabled={desabilitado}
          aria-label="Abrir opções"
          className={cn(
            "controle-compacto absolute top-1/2 -translate-y-1/2",
            compacto ? "right-1.5 p-0.5" : "right-2 p-1",
          )}
        >
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "transition-transform",
              compacto ? "w-3.5 h-3.5" : "w-4 h-4",
              aberto && "rotate-180",
            )}
          />
        </ComboboxTrigger>

        <ComboboxContent side={direcao === "cima" ? "top" : "bottom"}>
          <ComboboxList aria-label={listboxAriaLabel || ariaLabel || "Opções disponíveis"}>
            {opcoesFiltradas.length === 0 ? (
              <p className="px-3 py-2.5 text-xs text-muted-foreground">{textoVazio}</p>
            ) : (
              opcoesFiltradas.map((op) => {
                const isSel = valorSelecionado === op.valor;
                return (
                  <ComboboxItem
                    key={op.valor}
                    value={op}
                    disabled={op.desabilitada}
                    className={cn(isSel && "bg-info-light data-highlighted:bg-info-light")}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{op.rotulo}</div>
                      {op.subtitulo && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {op.subtitulo}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {op.badge && (
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-semibold",
                            BADGE_CLASSES[op.badgeVariante ?? "muted"],
                          )}
                        >
                          {op.badge}
                        </span>
                      )}
                      {isSel && (
                        <Check className="w-3.5 h-3.5 text-info shrink-0" aria-hidden="true" />
                      )}
                    </div>
                  </ComboboxItem>
                );
              })
            )}
          </ComboboxList>
        </ComboboxContent>
      </div>
    </Combobox>
  );
}
