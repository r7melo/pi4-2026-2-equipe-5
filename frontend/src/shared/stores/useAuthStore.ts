import { exigirInstanteISO, instanteISOValido } from "@/shared/lib/datas/instantes";
import { CHAVE_AUTH_ATUAL } from "@/shared/lib/modoApi";
import { tokenDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { create } from "zustand";
import { invalidarSessaoOperacional, sincronizarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { useHistoricoNavegacaoStore } from "@/shared/stores/useHistoricoNavegacaoStore";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AuthState } from "@/shared/types/autorizacao";

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      usuario: null,
      expiresAt: null,
      login: (token, usuario, expiresAt) => {
        if (!tokenDemonstracaoVigente(token)) return;
        const expiracaoValida = exigirInstanteISO(expiresAt);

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
      merge: (persistido, atual) => {
        const salvo = persistido as Partial<AuthState> | undefined;
        // A restauração ocorre antes das rotas: credenciais já expiradas não montam a árvore privada.
        if (!salvo?.token || !salvo.usuario || !instanteISOValido(salvo.expiresAt) || Date.parse(salvo.expiresAt) <= Date.now()) {
          return { ...atual, token: null, usuario: null, expiresAt: null };
        }
        return { ...atual, token: salvo.token, usuario: salvo.usuario, expiresAt: salvo.expiresAt };
      },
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
