import type { PoliticaTemporal } from "@/shared/types/tempo";

/** Política de apresentação do frontend; não configura o relógio ou as regras do servidor. */
export const POLITICA_TEMPORAL: PoliticaTemporal = Object.freeze({
  fusoOperacional: "America/Sao_Paulo",
  locale: "pt-BR",
});
