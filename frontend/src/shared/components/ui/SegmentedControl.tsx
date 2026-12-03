import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/shared/components/shadcn/toggle-group";
import { cn } from "@/shared/lib/utils";

export interface OpcaoSegmentedControl<T extends string> {
  valor: T;
  rotulo: string;
}

export interface SegmentedControlProps<T extends string> {
  opcoes: ReadonlyArray<OpcaoSegmentedControl<T>>;
  valor: T;
  onChange: (valor: T) => void;
  ariaLabel?: string;
  tamanho?: "xs" | "sm";
  larguraTotal?: boolean;
  className?: string;
}

/** Alternador segmentado compacto em grupo de opções mutuamente exclusivas. */
export function SegmentedControl<T extends string>({
  opcoes,
  valor,
  onChange,
  ariaLabel,
  tamanho = "xs",
  larguraTotal = false,
  className,
}: SegmentedControlProps<T>) {
  const isXs = tamanho === "xs";

  return (
    <ToggleGroup<T>
      value={[valor]}
      onValueChange={(valores) => {
        const proximo = valores[0];
        if (proximo !== undefined) onChange(proximo);
      }}
      aria-label={ariaLabel}
      className={cn(
        larguraTotal ? "grid w-full" : "inline-flex gap-0.5 shrink-0",
        isXs && !larguraTotal && "h-7",
        className,
      )}
      style={
        larguraTotal
          ? { gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {opcoes.map((op) => (
        <ToggleGroupItem
          key={op.valor}
          value={op.valor}
          className={cn(isXs ? "h-full px-1.5 sm:px-2" : "py-1 px-2")}
        >
          {op.rotulo}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
