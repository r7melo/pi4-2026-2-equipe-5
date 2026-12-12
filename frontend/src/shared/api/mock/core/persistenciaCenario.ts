import { gzipSync, gunzipSync, strFromU8, strToU8 } from "fflate";

const PREFIXO = "zl-demo-gzip-1:";
const PREFIXO_BINARIO = "zl-demo-gzip-bin-1:";
const PREFIXO_DENSO = "zl-demo-gzip-u16-1:";

/** Compacta apenas o acervo mock; autenticação e demais chaves não são modificadas. */
export function compactarCenario(json: string): string {
  const bytes = gzipSync(strToU8(json), { level: 4, mtime: 0 });
  // Acervos grandes precisam aproveitar os dois bytes do UTF-16 para caber na quota; os pequenos mantêm o caminho atual.
  if (bytes.length <= 2 * 1024 * 1024) return PREFIXO_BINARIO + strFromU8(bytes, true);
  const codigos = new Uint16Array(Math.ceil(bytes.length / 2));
  for (let i = 0; i < bytes.length; i += 2) codigos[i / 2] = bytes[i] | ((bytes[i + 1] ?? 0) << 8);
  const partes: string[] = [];
  for (let i = 0; i < codigos.length; i += 8192) partes.push(String.fromCharCode(...codigos.subarray(i, i + 8192)));
  return PREFIXO_DENSO + bytes.length + ":" + partes.join("");
}

export function descompactarCenario(valor: string): string {
  if (valor.startsWith(PREFIXO_DENSO)) {
    const separador = valor.indexOf(":", PREFIXO_DENSO.length);
    const comprimento = valor.slice(PREFIXO_DENSO.length, separador);
    const tamanho = Number(comprimento);
    const dados = valor.slice(separador + 1);
    if (!/^[1-9]\d*$/.test(comprimento) || !Number.isSafeInteger(tamanho) || dados.length !== Math.ceil(tamanho / 2)) throw new Error("Envelope de demonstração inválido.");
    const bytes = new Uint8Array(tamanho);
    for (let i = 0; i < tamanho; i++) bytes[i] = (dados.charCodeAt(i >> 1) >> ((i % 2) * 8)) & 255;
    return strFromU8(gunzipSync(bytes));
  }
  if (valor.startsWith(PREFIXO_BINARIO)) return strFromU8(gunzipSync(strToU8(valor.slice(PREFIXO_BINARIO.length), true)));
  if (!valor.startsWith(PREFIXO)) throw new Error("Formato de demonstração incompatível. Restaure para continuar.");
  return strFromU8(gunzipSync(strToU8(atob(valor.slice(PREFIXO.length)), true)));
}
