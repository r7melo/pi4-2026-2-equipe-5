import { useEffect } from 'react';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { paginas, paginasDoPerfil, type NomePagina } from './rotasCarregaveis';

export function PrepararPaginas() {
  const token = useAuthStore(s => s.token);
  const perfil = useAuthStore(s => s.usuario?.perfil?.nomePerfil);
  useEffect(() => {
    let cancelado = false, agendado = false, emVoo = false, frame = 0, ocioso: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fila: NomePagina[] = token ? paginasDoPerfil(perfil) : ['layout', 'kanban'];
    const agendar = () => {
      if (cancelado || agendado || emVoo || !fila.length) return;
      agendado = true;
      const preparar = () => {
        agendado = false; ocioso = undefined; timer = undefined;
        if (cancelado || document.visibilityState === 'hidden') return;
        const nome = fila.shift();
        if (!nome) return;
        emVoo = true;
        void paginas[nome].carregar().catch(() => { /* A navegação conserva seu tratamento de falha. */ }).finally(() => { emVoo = false; agendar(); });
      };
      if (typeof window.requestIdleCallback === 'function') ocioso = window.requestIdleCallback(preparar, { timeout: 1500 });
      else timer = setTimeout(preparar, 150);
    };
    // O formulário atual ganha a primeira pintura antes de qualquer preparo de rotas.
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(agendar); });
    const retomar = () => { if (document.visibilityState === 'visible') agendar(); };
    document.addEventListener('visibilitychange', retomar);
    return () => { cancelado = true; cancelAnimationFrame(frame); clearTimeout(timer); if (ocioso !== undefined) window.cancelIdleCallback?.(ocioso); document.removeEventListener('visibilitychange', retomar); };
  }, [token, perfil]);
  return null;
}
