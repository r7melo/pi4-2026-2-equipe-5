export interface InstalacaoItemResumo {
  obraId: number;
  clienteNome: string;
  endereco: string;
  status: string;
  dataInicio: string;
  dataFim: string;
  equipeNome?: string;
}

export interface KitItemInstalacao {
  tipo: string;
  quantidade: number;
}

export interface InstalacaoDetalhe {
  obraId: number;
  clienteNome: string;
  clienteTelefone?: string;
  endereco: string;
  linkNavegacao?: string;
  kit: KitItemInstalacao[];
  projeto?: { arquivo?: string | null };
  instrucoes?: string | null;
  dataInicio?: string;
  dataFim?: string;
  equipeNome?: string;
}
