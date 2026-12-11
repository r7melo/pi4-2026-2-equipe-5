import { useMemo, type Ref } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/shadcn/select";
import { cn } from "@/shared/lib/utils";

export interface OpcaoSelect<T extends string = string> {
  valor: T;
  rotulo: string;
  desabilitada?: boolean;
}

export interface SelectCampoProps<T extends string = string> {
  ref?: Ref<HTMLButtonElement>;
  id?: string;
  valor: T;
  onChange: (valor: T) => void;
  opcoes: ReadonlyArray<OpcaoSelect<T>>;
  placeholder?: string;
  rotuloSelecionado?: string;
  disabled?: boolean;
  invalido?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  title?: string;
  tamanho?: "sm" | "md";
  align?: "start" | "center" | "end";
  className?: string;
}

export function SelectCampo<T extends string = string>({
  ref,
  id,
  valor,
  onChange,
  opcoes,
  placeholder,
  rotuloSelecionado,
  disabled = false,
  invalido = false,
  ariaLabel,
  ariaDescribedBy,
  title,
  tamanho = "sm",
  align = "start",
  className,
}: SelectCampoProps<T>) {
  const items = useMemo(
    () => Object.fromEntries(opcoes.map((o) => [o.valor, o.rotulo])),
    [opcoes],
  );

  return (
    <Select
      items={items}
      value={valor}
      disabled={disabled}
      modal={false}
      onValueChange={(proximo) => {
        if (proximo !== null) onChange(proximo);
      }}
    >
      <SelectTrigger
        ref={ref}
        id={id}
        title={title}
        aria-label={ariaLabel}
        aria-invalid={invalido || undefined}
        aria-describedby={ariaDescribedBy}
        className={cn(
          tamanho === "md" ? "h-9 text-sm" : "h-8 text-xs",
          invalido && "border-destructive",
          className,
        )}
      >
        <SelectValue placeholder={placeholder}>{rotuloSelecionado}</SelectValue>
      </SelectTrigger>
      <SelectContent align={align}>
        {opcoes.map((op) => (
          <SelectItem key={op.valor} value={op.valor} disabled={op.desabilitada}>
            {op.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
