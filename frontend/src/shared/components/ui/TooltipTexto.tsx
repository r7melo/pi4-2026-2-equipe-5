import type { ReactElement } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/shadcn/tooltip";

export interface TooltipTextoProps {
  texto?: string;
  children: ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  disabled?: boolean;
}

/** Composto fino de tooltip textual sobre `shadcn/tooltip`. */
export function TooltipTexto({
  texto,
  children,
  side = "top",
  align = "center",
  disabled = false,
}: TooltipTextoProps) {
  if (!texto || disabled) return children;

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} align={align}>
        {texto}
      </TooltipContent>
    </Tooltip>
  );
}
