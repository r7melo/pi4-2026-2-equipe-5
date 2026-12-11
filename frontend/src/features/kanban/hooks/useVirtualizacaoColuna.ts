import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";

export interface ViewportKanban { top: number; height: number; width: number; scrollTop: number }
// Antes de medir o quadro, montar apenas o overscan evita desenhar uma tela fictícia de 720px.
const INICIAL: ViewportKanban = { top: 0, height: 0, width: 1280, scrollTop: 0 };
export function useViewportKanban(scrollRef: RefObject<HTMLElement | null>) {
  const fonte = useMemo(() => {
    let snapshot = INICIAL;
    return { snapshot: () => snapshot, subscribe: (avisar: () => void) => {
      const el = scrollRef.current;
      if (!el) return () => {};
      let frame = 0;
      const medir = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const proximo = { top: box.top, height: el.clientHeight, width: window.innerWidth, scrollTop: el.scrollTop };
        // Montar a prévia de arraste não deve reiniciar as medições de um viewport idêntico.
        if (snapshot.top === proximo.top && snapshot.height === proximo.height && snapshot.width === proximo.width && snapshot.scrollTop === proximo.scrollTop) return;
        snapshot = proximo; avisar();
      }); };
      const observer = new ResizeObserver(medir); observer.observe(el);
      const estrutura = new MutationObserver(registros => {
        if (registros.some(r => !(r.target instanceof Element) || !r.target.closest('[data-card-id]'))) medir();
      });
      estrutura.observe(el, { childList: true, subtree: true });
      el.addEventListener('scroll', medir, { passive: true }); window.addEventListener('resize', medir); medir();
      return () => { observer.disconnect(); estrutura.disconnect(); cancelAnimationFrame(frame); el.removeEventListener('scroll', medir); window.removeEventListener('resize', medir); };
    } };
  }, [scrollRef]);
  return useSyncExternalStore(fonte.subscribe, fonte.snapshot, () => INICIAL);
}

export function calcularJanela(offsets: number[], top: number, height: number, fixados: number[] = [], overscan = 2) {
  const total = offsets.length - 1;
  const localizar = (y: number) => {
    let a = 0, b = total;
    while (a < b) { const m = (a + b) >>> 1; if (offsets[m + 1] <= y) a = m + 1; else b = m; }
    return a;
  };
  const inicio = Math.max(0, localizar(Math.max(0, top)) - overscan);
  const fim = Math.min(total, localizar(Math.max(0, top + height)) + overscan + 1);
  const indices = new Set<number>();
  for (let i = inicio; i < fim; i++) indices.add(i);
  for (const i of fixados) if (i >= 0 && i < total) indices.add(i);
  return [...indices].sort((a, b) => a - b);
}

export function useVirtualizacaoColuna(ids: number[], viewport: ViewportKanban, visivel: boolean, variante: string, fixados: number[], focoId: number | null, focoUltimo: boolean, ajustarScroll: (delta: number) => void, scrollRef: RefObject<HTMLElement | null>) {
  const listaRef = useRef<HTMLDivElement>(null);
  const [medidas, setMedidas] = useState<{ variante: string; alturas: Map<number, number>; estimativa: number; deslocamento: number }>({ variante, alturas: new Map(), estimativa: 100, deslocamento: 0 });
  const alturas = useMemo(() => medidas.variante === variante ? medidas.alturas : new Map<number, number>(), [medidas, variante]);
  const estimativa = medidas.variante === variante ? medidas.estimativa : 100;
  const offsets = useMemo(() => {
    const valores = [0];
    for (const id of ids) valores.push(valores.at(-1)! + (alturas.get(id) ?? estimativa) + 8);
    return valores;
  }, [ids, alturas, estimativa]);
  const top = viewport.scrollTop - medidas.deslocamento;
  const indices = visivel ? calcularJanela(offsets, top, viewport.height, fixados.map(id => ids.indexOf(id))) : [];
  const chaveIndices = indices.join(',');
  useLayoutEffect(() => {
    const lista = listaRef.current, scroll = scrollRef.current;
    if (!lista || !scroll || !visivel) return;
    const medir = () => {
      const deslocamento = lista.getBoundingClientRect().top - viewport.top + scroll.scrollTop;
      const novas = new Map<number, number>();
      lista.querySelectorAll<HTMLElement>('[data-card-id]').forEach(el => novas.set(Number(el.dataset.cardId), el.getBoundingClientRect().height));
      const mapa = new Map(alturas);
      let mudou = medidas.variante !== variante || Math.abs(medidas.deslocamento - deslocamento) > .5;
      for (const [id, altura] of novas) {
        if (altura > 0 && Math.abs((mapa.get(id) ?? 0) - altura) > .5) { mapa.set(id, altura); mudou = true; }
      }
      if (!mudou) return;
      const media = novas.size ? [...novas.values()].reduce((a, b) => a + b, 0) / novas.size : estimativa;
      const ancora = calcularJanela(offsets, Math.max(0, scroll.scrollTop - deslocamento), 0, [], 0)[0] ?? 0;
      if (scroll.scrollTop > deslocamento && ancora > 0) {
        let delta = 0;
        for (let i = 0; i < ancora; i++) delta += (mapa.get(ids[i]) ?? media) - (alturas.get(ids[i]) ?? estimativa);
        if (Math.abs(delta) > .5) ajustarScroll(delta);
      }
      setMedidas({ variante, alturas: mapa, estimativa: media || 100, deslocamento });
    };
    let frame = 0;
    const agendar = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(medir); };
    const observer = new ResizeObserver(agendar);
    observer.observe(lista); observer.observe(scroll);
    const montados = new Set(chaveIndices ? chaveIndices.split(',').map(i => ids[Number(i)]) : []);
    lista.querySelectorAll<HTMLElement>('[data-card-id]').forEach(el => { if (montados.has(Number(el.dataset.cardId))) observer.observe(el); });
    document.fonts?.addEventListener('loadingdone', agendar); agendar();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); document.fonts?.removeEventListener('loadingdone', agendar); };
  }, [chaveIndices, ids, scrollRef, variante, visivel, medidas, alturas, estimativa, offsets, viewport, ajustarScroll]);
  useLayoutEffect(() => {
    if (focoId == null || !visivel) return;
    const indice = ids.indexOf(focoId), scroll = scrollRef.current;
    if (indice < 0 || !scroll) return;
    const y = medidas.deslocamento + offsets[indice];
    if (y < scroll.scrollTop || y + estimativa > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = Math.max(0, y - 12);
    const frame = requestAnimationFrame(() => {
      const controles = listaRef.current?.querySelectorAll<HTMLElement>(`[data-card-id="${focoId}"] button:not(:disabled)`);
      if (controles?.length) {
        const controle = controles[focoUltimo ? controles.length - 1 : 0];
        controle.focus({ preventScroll: true });
        controle.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [focoId, focoUltimo, ids, visivel, scrollRef, medidas.deslocamento, offsets, estimativa]);
  return { listaRef, offsets, indices, totalHeight: Math.max(0, offsets.at(-1)! - 8) };
}
