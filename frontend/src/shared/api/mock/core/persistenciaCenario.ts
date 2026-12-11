import { gzipSync, gunzipSync, strFromU8, strToU8 } from "fflate";

const PREFIXO = "zl-demo-gzip-1:";

/** Compacta apenas o acervo mock; autenticação e demais chaves não são modificadas. */
export function compactarCenario(json: string): string {
  // A demonstração grava durante o gesto: prioriza CPU, mantendo gzip e os mesmos dados.
  return PREFIXO + btoa(strFromU8(gzipSync(strToU8(json), { level: 1, mtime: 0 }), true));
}

export function descompactarCenario(valor: string): string {
  if (!valor.startsWith(PREFIXO)) throw new Error("Formato de demonstração incompatível. Restaure para continuar.");
  return strFromU8(gunzipSync(strToU8(atob(valor.slice(PREFIXO.length)), true)));
}
