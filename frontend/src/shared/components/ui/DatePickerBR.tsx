import { useState, type Ref } from "react";
import { ptBR } from "date-fns/locale";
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

export interface DatePickerBRProps {
  ref?: Ref<HTMLInputElement>;
  id?: string;
  valor?: string;
  onChange: (iso: string) => void;
  onLimpar?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  invalido?: boolean;
  disabled?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
  desabilitarFinsDeSemana?: boolean;
}

export function DatePickerBR({
  ref,
  id,
  valor = "",
  onChange,
  onLimpar,
  placeholder = "dd/mm/aaaa",
  ariaLabel,
  ariaDescribedBy,
  invalido = false,
  disabled = false,
  align = "end",
  className,
  desabilitarFinsDeSemana = false,
}: DatePickerBRProps) {
  const [aberto, setAberto] = useState(false);
  const [prevValor, setPrevValor] = useState(valor);
  const [texto, setTexto] = useState(() => isoParaDataBR(valor));

  if (prevValor !== valor) {
    setPrevValor(valor);
    setTexto(isoParaDataBR(valor));
  }

  const selecionada = isoParaDateLocal(valor);
  const temData = Boolean(texto || selecionada);

  return (
    <div
      className={cn(
        "inline-flex items-center w-full h-9 rounded-lg border bg-surface text-xs transition-colors focus-within:border-info focus-within:ring-2 focus-within:ring-info/20",
        invalido ? "border-destructive" : "border-border-strong",
        disabled && "bg-muted text-muted-foreground opacity-60",
        className,
      )}
    >
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder={placeholder}
        value={texto}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={invalido || undefined}
        aria-describedby={ariaDescribedBy}
        onChange={(e) => {
          const mascarado = mascararDataBR(e.target.value);
          setTexto(mascarado);
          if (!mascarado.trim()) {
            onChange("");
          } else if (mascarado.length === 10) {
            const iso = dataBRParaIso(mascarado);
            if (iso) {
              onChange(iso);
            }
          }
        }}
        onBlur={() => {
          if (texto.trim() && !dataBRParaIso(texto)) {
            setTexto(isoParaDataBR(valor));
          }
        }}
        className="controle-compacto flex-1 min-w-0 h-full bg-transparent border-0 px-2.5 text-inherit font-medium text-foreground tabular-nums placeholder:text-muted-foreground focus:outline-none focus-visible:outline-none focus:shadow-none focus-visible:shadow-none disabled:cursor-not-allowed"
      />

      {temData && onLimpar && !disabled && (
        <TooltipTexto texto="Limpar data">
          <button
            type="button"
            onClick={() => {
              setTexto("");
              onLimpar();
            }}
            className="controle-compacto text-subtle-foreground hover:text-destructive p-1 rounded transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
            aria-label="Limpar data"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </TooltipTexto>
      )}

      <Popover open={aberto} onOpenChange={setAberto}>
        <TooltipTexto texto="Abrir calendário">
          <PopoverTrigger
            type="button"
            disabled={disabled}
            aria-label="Abrir calendário"
            className="controle-compacto inline-flex items-center justify-center h-full px-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-r-lg transition-colors cursor-pointer disabled:pointer-events-none shrink-0"
          >
            <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </PopoverTrigger>
        </TooltipTexto>
        <PopoverContent align={align} className="w-auto p-0">
          <Calendar
            mode="single"
            locale={ptBR}
            numberOfMonths={1}
            defaultMonth={selecionada}
            selected={selecionada}
            disabled={desabilitarFinsDeSemana ? { dayOfWeek: [0, 6] } : undefined}
            onSelect={(data) => {
              if (!data) {
                setTexto("");
                onChange("");
                return;
              }
              const iso = dateLocalParaIso(data);
              setTexto(isoParaDataBR(iso));
              onChange(iso);
              setAberto(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
