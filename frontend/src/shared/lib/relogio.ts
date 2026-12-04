import { POLITICA_TEMPORAL } from "@/shared/constants/tempo";
import type { PoliticaTemporal, RelogioTemporal, SnapshotTemporal } from "@/shared/types/tempo";
import { dataCivilDoInstante, ErroTemporal } from "./datas/instantes";

interface OpcoesRelogio {
  politica?: PoliticaTemporal;
  agoraMs?: () => number;
  foco?: EventTarget;
  visibilidade?: EventTarget & { readonly visibilityState?: string };
}

/** Recursos existem somente enquanto há assinantes; montar/desmontar em StrictMode é reversível. */
export function criarRelogioTemporal(opcoes: OpcoesRelogio = {}): RelogioTemporal {
  const politica = Object.freeze({ ...(opcoes.politica ?? POLITICA_TEMPORAL) });
  const agoraMs = opcoes.agoraMs ?? (() => Date.now());
  const foco = opcoes.foco ?? (typeof window === "undefined" ? undefined : window);
  const visibilidade = opcoes.visibilidade ?? (typeof document === "undefined" ? undefined : document);
  const assinantes = new Set<() => void>();
  let geracao = 0;
  let destruido = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ler = (): SnapshotTemporal => {
    try { return { estado: "pronto", hojeCivil: dataCivilDoInstante(agoraMs(), politica) }; }
    catch (erro) { return { estado: "erro", erro: erro instanceof ErroTemporal ? erro : new ErroTemporal("Não foi possível ler o relógio do dispositivo.", { cause: erro }) }; }
  };
  let snapshot = ler();
  const atualizar = () => {
    if (destruido) return;
    const proximo = ler();
    const igual = snapshot.estado === "pronto" && proximo.estado === "pronto"
      ? snapshot.hojeCivil === proximo.hojeCivil
      : snapshot.estado === "erro" && proximo.estado === "erro" && snapshot.erro.message === proximo.erro.message;
    if (!igual) { snapshot = proximo; assinantes.forEach(notificar => notificar()); }
  };
  const agendar = () => {
    clearTimeout(timer);
    if (!assinantes.size) return;
    let agora: number;
    try { agora = agoraMs(); } catch { agora = NaN; }
    const atraso = Number.isFinite(agora) ? 60_000 - ((agora % 60_000 + 60_000) % 60_000) : 60_000;
    const origem = geracao;
    timer = setTimeout(() => { if (origem !== geracao || destruido) return; atualizar(); agendar(); }, atraso);
  };
  const retomar = () => { atualizar(); agendar(); };
  const tornarVisivel = () => { if (visibilidade?.visibilityState === "visible") retomar(); };
  const parar = () => {
    geracao++;
    clearTimeout(timer);
    foco?.removeEventListener("focus", retomar);
    foco?.removeEventListener("pageshow", retomar);
    visibilidade?.removeEventListener("visibilitychange", tornarVisivel);
  };
  return {
    politica, agoraMs, obterSnapshot: () => snapshot, atualizar,
    assinar(notificar) {
      if (destruido) return () => {};
      assinantes.add(notificar);
      if (assinantes.size === 1) {
        foco?.addEventListener("focus", retomar);
        foco?.addEventListener("pageshow", retomar);
        visibilidade?.addEventListener("visibilitychange", tornarVisivel);
        retomar();
      }
      return () => { assinantes.delete(notificar); if (!assinantes.size) parar(); };
    },
    destruir() { destruido = true; parar(); assinantes.clear(); },
  };
}
