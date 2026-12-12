import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { invalidarConsultasMateriais } from "@/shared/lib/invalidacaoMateriais";
import { invalidarConclusoes } from "@/shared/lib/invalidacaoConclusoes";
import { MOCK_ATIVO } from "@/shared/lib/modoApi";
/* oxlint-disable react/set-state-in-effect */
import {
  createContext,
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
  type ReactNode,
} from "react";
import * as signalR from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { BACKEND_ROOT_URL } from "@/shared/api/api";
import { agendarInvalidacaoProgramacoes, limparTemporizador } from "./signalrInvalidacao";

type SignalRStatus = "connected" | "connecting" | "reconnecting" | "disconnected";

interface SignalRContextValue {
  status: SignalRStatus;
  connection: signalR.HubConnection | null;
}

const SignalRContext = createContext<SignalRContextValue | null>(null);


interface SignalRProviderProps {
  children: ReactNode;
}

export function SignalRProvider({ children }: SignalRProviderProps) {
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);
  const [status, setStatus] = useState<SignalRStatus>("disconnected");
  const [connection, setConnection] = useState<signalR.HubConnection | null>(null);

  const encerramentoRef = useRef<Promise<void> | null>(null);

  // Debounce timers por chave de cache (100ms)
  const obrasTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programacoesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comentariosTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const materiaisTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const invalidarObrasDebounced = useCallback(() => {
    limparTemporizador(obrasTimerRef);
    obrasTimerRef.current = setTimeout(() => {
      obrasTimerRef.current = null;
      // RN-05: Proteção Anti-Flicker no Kanban (verifica mutação otimista em trânsito)
      const mutacoesAtivas = queryClient.isMutating({ mutationKey: ["obras"] });
      if (mutacoesAtivas === 0) {
        void invalidarConsultasObras(queryClient);
        void queryClient.invalidateQueries({ queryKey: ["obra"] });
      }
    }, 100);
  }, [queryClient]);

  const invalidarProgramacoesDebounced = useCallback(() => {
    agendarInvalidacaoProgramacoes(queryClient, programacoesTimerRef);
  }, [queryClient]);

  const invalidarComentariosDebounced = useCallback(() => {
    limparTemporizador(comentariosTimerRef);
    comentariosTimerRef.current = setTimeout(() => {
      comentariosTimerRef.current = null;
      void queryClient.invalidateQueries({ queryKey: ["comentarios"] });
    }, 100);
  }, [queryClient]);

  const invalidarMateriaisDebounced = useCallback(() => {
    limparTemporizador(materiaisTimerRef);
    materiaisTimerRef.current = setTimeout(() => {
      materiaisTimerRef.current = null;
      void invalidarConsultasMateriais(queryClient);
    }, 100);
  }, [queryClient]);

  useEffect(() => {
    // Cada montagem possui seu cancelamento: o StrictMode não pode reativar a anterior.
    let cancelado = false;
    let iniciando = false;
    let retryTimer: ReturnType<typeof setInterval> | null = null;
    const encerramentoAnterior = encerramentoRef.current;

    // RN-09: Isolamento em ambiente mockado
    if (MOCK_ATIVO || !token) {
      setStatus("disconnected");
      return;
    }

    // RN-01: Conexão Canônica Oficial da Microsoft com URL normalizada compartilhada
    const hubUrl = `${BACKEND_ROOT_URL}/hubs/obras`;

    // RN-01: Conexão Canônica Oficial da Microsoft
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        withCredentials: true,
        // O encerramento HTTP também usa a credencial desta montagem, não a sessão seguinte.
        accessTokenFactory: () => token,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    setConnection(conn);

    // Listeners de ciclo de vida
    conn.onreconnecting(() => {
      if (cancelado) return;
      invalidarConclusoes();
      setStatus("reconnecting");
    });

    conn.onreconnected(() => {
      if (cancelado) return;
      invalidarConclusoes();
      setStatus("connected");
      // Ressincroniza dados perdidos durante o período de oscilação/reconexão
      invalidarObrasDebounced();
      invalidarProgramacoesDebounced();
      invalidarMateriaisDebounced();
    });

    conn.onclose(() => {
      if (cancelado) return;
      invalidarConclusoes();
      setStatus("disconnected");
      // Reinicia a repescagem caso as tentativas nativas de reconexão tenham se esgotado
      if (!retryTimer) {
        retryTimer = setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") {
            return;
          }
          if (conn.state === signalR.HubConnectionState.Disconnected) {
            void tentarConectar();
          }
        }, 30000);
      }
    });

    // RN-07: Mapeamento de Tópicos Canônicos da ZL Engenharia
    conn.on("ObraAtualizada", () => {
      if (cancelado) return;
      invalidarConclusoes();
      invalidarObrasDebounced();
    });

    conn.on("ProgramacaoAtualizada", () => {
      if (cancelado) return;
      invalidarProgramacoesDebounced();
    });
    conn.on("ProgramacaoCriada", () => {
      if (cancelado) return;
      invalidarProgramacoesDebounced();
    });
    conn.on("ProgramacaoExcluida", () => {
      if (cancelado) return;
      invalidarProgramacoesDebounced();
    });

    conn.on("ComentarioCriado", () => {
      if (cancelado) return;
      invalidarComentariosDebounced();
    });

    conn.on("MaterialAtualizado", () => {
      if (cancelado) return;
      invalidarMateriaisDebounced();
    });

    // Função de tentativa de conexão
    const tentarConectar = async () => {
      if (cancelado || iniciando || conn.state !== signalR.HubConnectionState.Disconnected) {
        return;
      }

      iniciando = true;
      setStatus("connecting");

      try {
        // Aguarda o stop anterior, inclusive em Connecting, antes de abrir outro transporte.
        await encerramentoAnterior;
        if (cancelado) return;
        await conn.start();
        if (!cancelado) {
          setStatus("connected");
          invalidarConclusoes();
          // start() também recupera quedas que esgotaram o reconnect automático.
          invalidarObrasDebounced();
          invalidarProgramacoesDebounced();
          invalidarMateriaisDebounced();
          // Se conectou, cancela o timer de repescagem de handshake
          if (retryTimer) {
            clearInterval(retryTimer);
            retryTimer = null;
          }
        } else {
          // Desmontado durante o start (React 19 StrictMode)
          void conn.stop().catch(() => {});
        }
      } catch (err) {
        if (!cancelado) {
          setStatus("disconnected");
          // RN-02: Diagnóstico informativo de degradação graciosa
          console.warn(
            "[SignalR] Serviço em tempo real indisponível no backend. Operando em modo REST convencional.",
            err
          );
        }
      } finally {
        iniciando = false;
      }
    };

    // Dispara a primeira tentativa
    void tentarConectar();

    // RN-03: Rotina de repescagem de handshake inicial (30s)
    retryTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (conn.state === signalR.HubConnectionState.Disconnected) {
        void tentarConectar();
      }
    }, 30000);

    const listenersController = new AbortController();
    const reconectarSeDesconectado = () => {
      if (conn.state === signalR.HubConnectionState.Disconnected) {
        void tentarConectar();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reconectarSeDesconectado();
      }
    };
    window.addEventListener("focus", reconectarSeDesconectado, { signal: listenersController.signal });
    document.addEventListener("visibilitychange", handleVisibilityChange, { signal: listenersController.signal });

    // RN-04: Limpeza segura compatível com React 19 StrictMode
    return () => {
      cancelado = true;
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
      listenersController.abort();

      limparTemporizador(obrasTimerRef);
      limparTemporizador(programacoesTimerRef);
      limparTemporizador(comentariosTimerRef);
      limparTemporizador(materiaisTimerRef);

      // stop() também cancela a negociação/handshake em andamento.
      encerramentoRef.current = Promise.all([encerramentoAnterior, conn.stop().catch(() => {})]).then(() => {});
      setConnection(null);
    };
  }, [
    token,
    invalidarObrasDebounced,
    invalidarProgramacoesDebounced,
    invalidarComentariosDebounced,
    invalidarMateriaisDebounced,
  ]);

  const value = useMemo(
    () => ({
      status,
      connection,
    }),
    [status, connection]
  );

  return <SignalRContext.Provider value={value}>{children}</SignalRContext.Provider>;
}
