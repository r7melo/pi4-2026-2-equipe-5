import { useRelogioTemporal } from "@/shared/hooks/useHojeOperacional";
import { instanteISOValido } from "@/shared/lib/datas/instantes";
import { useCallback, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import { ExportarDetalhesInstalacao } from "@/features/obras/components/ExportarDetalhesInstalacao";
import type { ExportarDetalhesInstalacaoProps } from "@/features/obras/types/exportacaoInstalacao";
import { lerAutorizacaoInstalacao, assinarAutorizacaoInstalacao } from "./autorizacaoInstalacao";

export function AcoesInstalacao({ obraId, somenteIcone }: Pick<ExportarDetalhesInstalacaoProps, "obraId" | "somenteIcone">) {
  const relogio = useRelogioTemporal();
  const usuario = useAuthStore((s) => s.usuario);
  const autorizacao = useSyncExternalStore(assinarAutorizacaoInstalacao, lerAutorizacaoInstalacao, lerAutorizacaoInstalacao);
  const { podeInteragir, epoch } = useModoDisplay();
  const { pathname } = useLocation();
  const contextoValido = useCallback(() => {
    const state = useAuthStore.getState();
    const expiracao = instanteISOValido(state.expiresAt) ? Date.parse(state.expiresAt) : NaN;
    return !autorizacao.signal.aborted && autorizacao === lerAutorizacaoInstalacao() &&
      Boolean(state.token && state.usuario?.perfil?.nomePerfil === "Administrador") &&
      Number.isFinite(expiracao) && expiracao > relogio.agoraMs() &&
      window.location.pathname === pathname && podeInteragir(epoch);
  }, [autorizacao, epoch, pathname, podeInteragir, relogio]);
  if (usuario?.perfil?.nomePerfil !== "Administrador") return null;
  return <ExportarDetalhesInstalacao key={`${obraId}:${epoch}:${autorizacao.geracao}`} obraId={obraId}
    contextoValido={contextoValido} sinalContexto={autorizacao.signal} somenteIcone={somenteIcone} />;
}
