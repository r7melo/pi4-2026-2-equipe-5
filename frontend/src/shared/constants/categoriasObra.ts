export const CATEGORIAS_OBRA = ["Residencial", "Comercial"] as const;

export type CategoriaObra = (typeof CATEGORIAS_OBRA)[number];
