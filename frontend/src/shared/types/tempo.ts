declare const marcaCivil: unique symbol;
declare const marcaInstante: unique symbol;

export type DataCivil = string & { readonly [marcaCivil]: true };
export type InstanteISO = string & { readonly [marcaInstante]: true };

export interface PoliticaTemporal {
  readonly fusoOperacional: string;
  readonly locale: string;
}

export type SnapshotTemporal =
  | { readonly estado: "pronto"; readonly hojeCivil: DataCivil }
  | { readonly estado: "erro"; readonly erro: Error };

export interface RelogioTemporal {
  readonly politica: PoliticaTemporal;
  agoraMs: () => number;
  obterSnapshot: () => SnapshotTemporal;
  assinar: (notificar: () => void) => () => void;
  atualizar: () => void;
  destruir: () => void;
}
