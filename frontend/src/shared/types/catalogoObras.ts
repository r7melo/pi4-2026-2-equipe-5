export interface ObraResumoCatalogo {
  id: number;
  status: string;
  clienteNome: string;
  quantidadePaineis: number;
  dataFimEstimada: string;
  dataFimReal?: string;
  nome?: string;
  categoria?: string;
  cidade?: string;
  valorTotal?: number;
}

export interface CatalogoObras {
  page?: number;
  pageSize?: number;
  total?: number;
  itens: ObraResumoCatalogo[];
}

