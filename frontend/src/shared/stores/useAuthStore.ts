import { CHAVE_AUTH_ATUAL } from "@/shared/lib/modoApi";
import { tokenDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { create } from "zustand";
import { invalidarSessaoOperacional, sincronizarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { useHistoricoNavegacaoStore } from "@/shared/stores/useHistoricoNavegacaoStore";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AuthState } from "@/shared/types/autorizacao";

function calcularFallback480Min(): string {
  return new Date(Date.now() + 480 * 60 * 1000).toISOString();
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      usuario: null,
      expiresAt: null,
      login: (token, usuario, expiresAt) => {
        if (!tokenDemonstracaoVigente(token)) return;
        const expiracaoValida =
          expiresAt && !Number.isNaN(new Date(expiresAt).getTime())
            ? expiresAt
            : calcularFallback480Min();

        invalidarSessaoOperacional();
        useHistoricoNavegacaoStore.getState().limpar();
        set({ token, usuario, expiresAt: expiracaoValida });
      },
      logout: () => {
        // Encerramento puramente em estado (SPA); sem recarga imperativa de window.location.href
        invalidarSessaoOperacional();
        useHistoricoNavegacaoStore.getState().limpar();
        set({ token: null, usuario: null, expiresAt: null });
      },
    }),
    {
      name: CHAVE_AUTH_ATUAL,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        token: state.token,
        usuario: state.usuario,
        expiresAt: state.expiresAt,
      }),
    }
  )
);

sincronizarSessaoOperacional(useAuthStore.getState());
useAuthStore.subscribe(sincronizarSessaoOperacional);
