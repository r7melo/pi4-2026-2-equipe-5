import { createContext, type RefObject } from "react";

/**
 * Fornece a referência do `<dialog>` nativo aberto via `showModal()` (Top Layer)
 * para que portais de Popover/Select renderizem dentro da mesma camada sem ficarem
 * atrás do modal/drawer nem inertes.
 */
export const DialogPortalContext = createContext<RefObject<HTMLElement | null> | null>(null);
