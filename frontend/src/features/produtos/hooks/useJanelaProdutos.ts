import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

function localizarLinha(offsets: number[], y: number) {
  let a = 0, b = offsets.length - 1;
  while (a < b) { const m = (a + b) >>> 1; if (offsets[m + 1] <= y) a = m + 1; else b = m; }
  return a;
}
export function indicesJanela(offsets: number[], top: number, altura: number, foco = -1) {
  const indices = new Set<number>();
  const inicio = Math.max(0, localizarLinha(offsets, Math.max(0, top)) - 6);
  const fim = Math.min(offsets.length - 1, localizarLinha(offsets, Math.max(0, top + altura)) + 7);
  for (let i = inicio; i < fim; i++) indices.add(i);
  // Os vizinhos do foco continuam no DOM para Tab atravessar a janela sem saltar produtos.
  if (foco >= 0) for (let i = foco - 1; i <= foco + 1; i++) if (i >= 0 && i < offsets.length - 1) indices.add(i);
  return [...indices].sort((a, b) => a - b);
}

export function useJanelaProdutos(ids: number[], scrollRef: RefObject<HTMLDivElement | null>, variante: string, ativa = true) {
  const elementoRef = useRef<HTMLElement | null>(null);
  const ajusteRef = useRef<{ id?: number; topo: number; fim: boolean } | null>(null);
  const ancoraRef = useRef<{ id?: number; topo: number; fim: boolean } | null>(null);
  const posicaoAjustadaRef = useRef<number | null>(null);
  const listaRef = useCallback((el: HTMLElement | null) => { elementoRef.current = el; }, []);
  const [medidas, setMedidas] = useState({ variante, alturas: new Map<number, number>(), estimativa: variante.startsWith('desktop') ? 50 : 104 });
  const [viewport, setViewport] = useState({ top: 0, altura: 800 });
  const [foco, setFoco] = useState<number | null>(null);
  const virtual = ativa && ids.length > 200;
  const alturas = medidas.variante === variante ? medidas.alturas : null;
  const estimativa = alturas ? medidas.estimativa : variante.startsWith('desktop') ? 50 : 104;
  const offsets = useMemo(() => {
    const valores = [0];
    for (const id of ids) valores.push(valores.at(-1)! + (alturas?.get(id) ?? estimativa));
    return valores;
  }, [ids, alturas, estimativa]);
  const indices = virtual ? indicesJanela(offsets, viewport.top, viewport.altura, foco === null ? -1 : ids.indexOf(foco)) : ids.map((_, i) => i);
  const chave = indices.join(',');

  // O ref pertence à página pai: no retorno com cache ele só está pronto após os layout effects do filho.
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || !virtual) return;
    const anterior = scroll.style.overflowAnchor;
    scroll.style.overflowAnchor = 'none';
    return () => { scroll.style.overflowAnchor = anterior; ancoraRef.current = null; };
  }, [virtual, scrollRef]);

  useEffect(() => {
    const lista = elementoRef.current, scroll = scrollRef.current;
    if (!lista || !scroll || !virtual) return;
    let frame = 0, largura = lista.clientWidth;
    const medir = () => {
      const top = scroll.getBoundingClientRect().top - lista.getBoundingClientRect().top;
      setViewport(atual => atual.top === top && atual.altura === scroll.clientHeight ? atual : { top, altura: scroll.clientHeight });
      const larguraNova = lista.clientWidth;
      const reiniciar = largura !== larguraNova;
      largura = larguraNova;
      const novas = new Map<number, number>();
      lista.querySelectorAll<HTMLElement>('[data-produto-id]').forEach(el => novas.set(Number(el.dataset.produtoId), el.getBoundingClientRect().height));
      const mapa = !reiniciar && alturas ? new Map(alturas) : new Map<number, number>();
      let mudou = reiniciar || !alturas;
      for (const [id, altura] of novas) if (altura > 0 && Math.abs((mapa.get(id) ?? 0) - altura) > .5) { mapa.set(id, altura); mudou = true; }
      const caixaScroll = scroll.getBoundingClientRect();
      const ancora = [...lista.querySelectorAll<HTMLElement>('[data-produto-id]')].find(el => {
        const caixa = el.getBoundingClientRect();
        return caixa.bottom > caixaScroll.top && caixa.top < caixaScroll.bottom;
      });
      const fim = scroll.scrollTop > 0 && scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2;
      // Durante resize conservamos a âncora anterior ao reflow; uma janela transitória vazia não a apaga.
      if ((!reiniciar || !ancoraRef.current) && (ancora || fim)) ancoraRef.current = {
          id: ancora ? Number(ancora.dataset.produtoId) : undefined,
          topo: ancora ? ancora.getBoundingClientRect().top - caixaScroll.top : 0,
          fim,
        };
      if (!mudou) return;
      const media = novas.size ? [...novas.values()].reduce((a, b) => a + b, 0) / novas.size : estimativa;
      ajusteRef.current = ancoraRef.current;
      setMedidas({ variante, alturas: mapa, estimativa: media });
    };
    const agendar = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(medir); };
    const observer = new ResizeObserver(agendar);
    observer.observe(lista); observer.observe(scroll);
    lista.querySelectorAll<HTMLElement>('[data-produto-id]').forEach(el => observer.observe(el));
    const rolar = () => {
      if (posicaoAjustadaRef.current === null || Math.abs(scroll.scrollTop - posicaoAjustadaRef.current) > 1) ancoraRef.current = null;
      agendar();
    };
    scroll.addEventListener('scroll', rolar, { passive: true });
    document.fonts?.addEventListener('loadingdone', agendar);
    agendar();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); scroll.removeEventListener('scroll', rolar); document.fonts?.removeEventListener('loadingdone', agendar); };
  }, [chave, ids, scrollRef, variante, virtual, offsets, alturas, estimativa]);

  useLayoutEffect(() => {
    const ajuste = ajusteRef.current, lista = elementoRef.current, scroll = scrollRef.current;
    if (!ajuste || !lista || !scroll) return;
    ajusteRef.current = null;
    // O novo tamanho precisa existir antes de ajustar scrollTop; antecipar o ajuste o limita ao tamanho antigo.
    if (ajuste.fim) { scroll.scrollTop = scroll.scrollHeight; posicaoAjustadaRef.current = scroll.scrollTop; return; }
    const indice = ajuste.id === undefined ? -1 : ids.indexOf(ajuste.id);
    if (indice >= 0) {
      scroll.scrollTop += lista.getBoundingClientRect().top - scroll.getBoundingClientRect().top + offsets[indice] - ajuste.topo;
      posicaoAjustadaRef.current = scroll.scrollTop;
    }
  }, [offsets, ids, scrollRef]);

  const itens: Array<{ indice: number; antes: number }> = [];
  let anterior = 0;
  for (const indice of indices) { itens.push({ indice, antes: offsets[indice] - offsets[anterior] }); anterior = indice + 1; }
  return { listaRef, itens, final: offsets.at(-1)! - offsets[anterior], virtual, focar: (id: number) => setFoco(id), desfocar: () => setFoco(null) };
}
