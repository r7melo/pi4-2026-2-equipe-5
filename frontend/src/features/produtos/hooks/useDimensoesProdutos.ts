import { useLayoutEffect, useRef, useState } from "react";
import type { Produto } from "@/shared/types/produtos";

type Coluna = 'nome' | 'tipo' | 'unidade';
type Larguras = Record<Coluna, { minima: number; maxima: number }>;
const COLUNAS: Coluna[] = ['nome', 'tipo', 'unidade'];
const INICIAL: Larguras = { nome: { minima: 0, maxima: 0 }, tipo: { minima: 0, maxima: 0 }, unidade: { minima: 0, maxima: 0 } };

export function useDimensoesProdutos(produtos: Produto[], ativa: boolean) {
  const tabelaRef = useRef<HTMLTableElement>(null);
  const [larguras, setLarguras] = useState<Larguras>(INICIAL);
  useLayoutEffect(() => {
    const tabela = tabelaRef.current;
    if (!ativa || !tabela) return;
    let assinatura = '';
    const medir = () => {
      const celulas = COLUNAS.map(coluna => tabela.querySelector<HTMLElement>(`[data-dimensao-coluna="${coluna}"]`)!);
      const estilos = celulas.map(el => getComputedStyle(el));
      const propriedades = ['font', 'letter-spacing', 'word-spacing', 'word-break', 'overflow-wrap', 'hyphens', 'text-transform'];
      const atual = estilos.map(estilo => propriedades.map(p => estilo.getPropertyValue(p)).join(';')).join('|');
      if (atual === assinatura) return;
      assinatura = atual;
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;width:1000000px;';
      const grupos = COLUNAS.map((coluna, i) => {
        const grupo = document.createElement('div');
        for (const p of propriedades) grupo.style.setProperty(p, estilos[i].getPropertyValue(p));
        grupo.style.width = 'fit-content';
        grupo.style.whiteSpace = 'pre-line';
        // Quebras entre registros permitem medir os extremos nativos sem montar milhares de linhas.
        // O browser resolve glifos, palavras, Unicode e a fonte efetiva; comprimento não mede largura.
        grupo.textContent = [...new Set(produtos.map(p => p[coluna].replace(/[\t\n\r\f ]+/g, ' ').replace(/^ | $/g, '')))].join('\n');
        host.appendChild(grupo);
        return grupo;
      });
      document.body.appendChild(host);
      try {
        const maximas = grupos.map(g => g.getBoundingClientRect().width);
        host.style.width = '0';
        const minimas = grupos.map(g => g.getBoundingClientRect().width);
        const proximo = Object.fromEntries(COLUNAS.map((coluna, i) => [coluna, { minima: minimas[i], maxima: maximas[i] }])) as Larguras;
        setLarguras(anterior => COLUNAS.every(c => anterior[c].minima === proximo[c].minima && anterior[c].maxima === proximo[c].maxima) ? anterior : proximo);
      } finally { host.remove(); }
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(tabela);
    document.fonts?.addEventListener('loadingdone', medir);
    return () => { observer.disconnect(); document.fonts?.removeEventListener('loadingdone', medir); };
  }, [produtos, ativa]);
  return { tabelaRef, larguras };
}

/** Espaços entre blocos permitem quebrar a amostra com os mesmos extremos intrínsecos. */
export function segmentosLargura({ minima, maxima }: { minima: number; maxima: number }) {
  if (minima <= 0 || maxima <= 0) return [];
  return Array.from({ length: Math.ceil(maxima / minima) }, (_, i) => Math.min(minima, maxima - i * minima));
}
