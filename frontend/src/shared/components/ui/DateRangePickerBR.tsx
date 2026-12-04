import { useSnapshotTemporal, useRelogioTemporal } from "@/shared/hooks/useHojeOperacional";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { useEffect, useId, useRef, useState } from "react";
import { ptBR } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { Calendar } from "@/shared/components/shadcn/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/shadcn/popover";
import {
  dataBRParaIso,
  isoParaDataBR,
  mascararDataBR,
} from "@/shared/lib/datas/br";
import { dateLocalParaIso, isoParaDateLocal } from "@/shared/lib/datas/civil";
import { cn } from "@/shared/lib/utils";
import { TooltipTexto } from "./TooltipTexto";

export interface DateRangePickerBRProps {
  id?: string;
  dataInicial?: string;
  dataFinal?: string;
  onChange: (inicio: string, fim: string) => void;
  onLimpar?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  labelLimpar?: string;
  variante?: "toolbar" | "kpi" | "campo";
  align?: "start" | "center" | "end";
  disabled?: boolean;
  className?: string;
}

function useDoisMeses(): boolean {
  const [doisMeses, setDoisMeses] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return true;
    }
    return window.matchMedia("(min-width: 768px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(min-width: 768px)");
    const atualizar = (e: MediaQueryListEvent) => setDoisMeses(e.matches);
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);

  return doisMeses;
}

const INPUT_POPOVER_CLASS =
  "controle-compacto w-full h-7 rounded-md border border-border-strong bg-surface px-2 text-xs font-medium text-foreground tabular-nums placeholder:text-muted-foreground transition-colors";

export function DateRangePickerBR({
  id,
  dataInicial = "",
  dataFinal = "",
  onChange,
  onLimpar,
  placeholder = "Selecionar período",
  ariaLabel = "Filtro de período",
  ariaDescribedBy,
  labelLimpar = "Limpar filtro de período",
  variante = "toolbar",
  align = "end",
  disabled = false,
  className,
}: DateRangePickerBRProps) {
  const snapshot = useSnapshotTemporal();
  const relogio = useRelogioTemporal();
  const hoje = snapshot.estado === "pronto" ? isoParaDateLocal(snapshot.hojeCivil) : undefined;
  const uid = useId();
  const [aberto, setAberto] = useState(false);
  const doisMeses = useDoisMeses();
  const fimInputRef = useRef<HTMLInputElement>(null);

  const from = isoParaDateLocal(dataInicial);
  const to = isoParaDateLocal(dataFinal);
  const selecionado: DateRange | undefined =
    from || to ? { from: from ?? to, to } : undefined;

  const [mesVisivel, setMesVisivel] = useState<Date | undefined>(() => from ?? to ?? hoje);

  const [prevInicio, setPrevInicio] = useState(dataInicial);
  const [textoInicio, setTextoInicio] = useState(() => isoParaDataBR(dataInicial));
  if (prevInicio !== dataInicial) {
    setPrevInicio(dataInicial);
    setTextoInicio(isoParaDataBR(dataInicial));
  }

  const [prevFim, setPrevFim] = useState(dataFinal);
  const [textoFim, setTextoFim] = useState(() => isoParaDataBR(dataFinal));
  if (prevFim !== dataFinal) {
    setPrevFim(dataFinal);
    setTextoFim(isoParaDataBR(dataFinal));
  }

  const erroInicio = Boolean(textoInicio.trim() && !dataBRParaIso(textoInicio));
  const erroFim = Boolean(textoFim.trim() && !dataBRParaIso(textoFim));
  const textoInicioValido = isoParaDataBR(dataInicial);
  const textoFimValido = isoParaDataBR(dataFinal);
  const temFiltroData = Boolean(dataInicial || dataFinal);

  const rotuloExibido =
    textoInicioValido && textoFimValido
      ? `${textoInicioValido} – ${textoFimValido}`
      : textoInicioValido
        ? `A partir de ${textoInicioValido}`
        : textoFimValido
          ? `Até ${textoFimValido}`
          : placeholder;

  const handleOpenChange = (proximo: boolean) => {
    setAberto(proximo);
    if (proximo) {
      setMesVisivel(from ?? to ?? hoje);
    }
  };

  const handleSelect = (novoRange: DateRange | undefined) => {
    if (!novoRange?.from) {
      setTextoInicio("");
      setTextoFim("");
      onChange("", "");
      return;
    }
    const inicioIso = dateLocalParaIso(novoRange.from);
    const fimIso = novoRange.to ? dateLocalParaIso(novoRange.to) : "";
    setTextoInicio(isoParaDataBR(inicioIso));
    setTextoFim(isoParaDataBR(fimIso));
    onChange(inicioIso, fimIso);
  };

  const containerClassName =
    variante === "kpi"
      ? "inline-flex items-center w-[224px] h-7 bg-surface-subtle border border-border-subtle rounded-md pr-0.5 text-xs shrink-0"
      : variante === "campo"
        ? "inline-flex items-center w-[224px] h-8 bg-surface border border-input rounded-md pr-0.5 text-xs shrink-0"
        : "inline-flex items-center w-[224px] h-7 bg-surface border border-border-subtle rounded-md pr-0.5 text-xs shrink-0";

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(containerClassName, className)}
    >
      <Popover open={aberto} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          id={id}
          type="button"
          disabled={disabled}
          aria-describedby={ariaDescribedBy}
          className={cn(
            "controle-compacto inline-flex flex-1 min-w-0 items-center justify-start gap-1.5 h-full px-2 rounded-md text-xs font-medium tabular-nums whitespace-nowrap transition-colors hover:bg-muted cursor-pointer disabled:pointer-events-none disabled:opacity-50",
            temFiltroData ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <CalendarIcon
            className="w-3.5 h-3.5 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">{rotuloExibido}</span>
        </PopoverTrigger>
        <PopoverContent align={align} className="w-auto p-0">
          <div className="grid grid-cols-2 gap-2 border-b border-border-subtle bg-surface-subtle/60 px-3 py-2.5">
            <div className="space-y-1">
              <label
                htmlFor={`${uid}-inicio`}
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Início
              </label>
              <input
                id={`${uid}-inicio`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                placeholder="dd/mm/aaaa"
                aria-invalid={erroInicio || undefined}
                aria-describedby={erroInicio ? `${uid}-erro-inicio` : undefined}
                value={textoInicio}
                onChange={(e) => {
                  const mascarado = mascararDataBR(e.target.value);
                  setTextoInicio(mascarado);
                  const iso = dataBRParaIso(mascarado) ?? "";
                  setPrevInicio(iso);
                  onChange(iso, dataFinal);
                  if (iso) {
                    setMesVisivel(isoParaDateLocal(iso));
                    fimInputRef.current?.focus();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setAberto(false);
                  }
                }}
                className={INPUT_POPOVER_CLASS}
              />
              {erroInicio && <p id={`${uid}-erro-inicio`} role="alert" className="text-xs text-destructive">Informe uma data válida.</p>}
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`${uid}-fim`}
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Fim
              </label>
              <input
                ref={fimInputRef}
                id={`${uid}-fim`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                placeholder="dd/mm/aaaa"
                aria-invalid={erroFim || undefined}
                aria-describedby={erroFim ? `${uid}-erro-fim` : undefined}
                value={textoFim}
                onChange={(e) => {
                  const mascarado = mascararDataBR(e.target.value);
                  setTextoFim(mascarado);
                  if (!mascarado.trim()) {
                    setPrevFim("");
                    onChange(dataInicial, "");
                  } else if (mascarado.length === 10) {
                    const iso = dataBRParaIso(mascarado);
                    if (iso) {
                      setPrevFim(iso);
                      if (dataInicial && iso < dataInicial) {
                        onChange(iso, dataInicial);
                      } else {
                        onChange(dataInicial, iso);
                      }
                    } else { setPrevFim(""); onChange(dataInicial, ""); }
                  } else { setPrevFim(""); onChange(dataInicial, ""); }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setAberto(false);
                  }
                }}
                className={INPUT_POPOVER_CLASS}
              />
              {erroFim && <p id={`${uid}-erro-fim`} role="alert" className="text-xs text-destructive">Informe uma data válida.</p>}
            </div>
          </div>

          {snapshot.estado === "erro" ? <FeedbackErro mensagem={snapshot.erro.message} onTentarNovamente={relogio.atualizar} /> : <Calendar
            mode="range"
            locale={ptBR}
            startMonth={isoParaDateLocal("0001-01-01")}
            endMonth={isoParaDateLocal("9999-12-31")}
            numberOfMonths={doisMeses ? 2 : 1}
            today={hoje}
            month={mesVisivel ?? hoje}
            onMonthChange={setMesVisivel}
            selected={selecionado}
            onSelect={handleSelect}
          />}

          <div className="flex items-center justify-end gap-1.5 border-t border-border-subtle px-3 py-2">
            {temFiltroData && onLimpar && (
              <button
                type="button"
                onClick={() => {
                  setTextoInicio("");
                  setTextoFim("");
                  onLimpar();
                }}
                className="controle-compacto px-2 py-0.5 rounded text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={() => setAberto(false)}
              className="controle-compacto px-2.5 py-0.5 rounded text-[11px] font-medium bg-muted text-foreground hover:bg-border-subtle transition-colors cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </PopoverContent>
      </Popover>

      {temFiltroData && onLimpar && !disabled && (
        <TooltipTexto texto={labelLimpar}>
          <button
            type="button"
            onClick={() => {
              setTextoInicio("");
              setTextoFim("");
              onLimpar();
            }}
            className="controle-compacto text-subtle-foreground hover:text-destructive p-1 rounded transition-colors cursor-pointer inline-flex items-center justify-center"
            aria-label={labelLimpar}
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </TooltipTexto>
      )}
    </div>
  );
}
