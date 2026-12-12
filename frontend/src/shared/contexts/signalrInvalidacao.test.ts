import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { agendarInvalidacaoProgramacoes, type ReferenciaTemporizador } from "./signalrInvalidacao";

describe("Invalidação do cronograma por SignalR", () => {
  afterEach(() => { vi.useRealTimers(); });
  it("agendarInvalidacaoProgramacoes adia invalidação durante isMutating > 0 e executa após conclusão", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const timerRef: ReferenciaTemporizador = { current: null };
    const invalSpy = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);

    let resolverMutacao!: () => void;
    const promessaMutacao = new Promise<void>((resolve) => {
      resolverMutacao = resolve;
    });
    const mutacao = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ["programacoes"],
      mutationFn: () => promessaMutacao,
    });
    const execucaoMutacao = mutacao.execute(undefined);

    expect(queryClient.isMutating({ mutationKey: ["programacoes"] })).toBe(1);
    agendarInvalidacaoProgramacoes(queryClient, timerRef, 100);

    vi.advanceTimersByTime(100);
    expect(invalSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(invalSpy).not.toHaveBeenCalled();

    resolverMutacao();
    await execucaoMutacao;
    expect(queryClient.isMutating({ mutationKey: ["programacoes"] })).toBe(0);

    await vi.advanceTimersByTimeAsync(100);
    expect(invalSpy).toHaveBeenCalledTimes(5);
    expect(invalSpy).toHaveBeenNthCalledWith(1, { queryKey: ["programacoes"] });
    expect(invalSpy).toHaveBeenNthCalledWith(2, { queryKey: ["equipes"] });
    expect(invalSpy).toHaveBeenCalledWith({ queryKey: ["ocupacao"] });
    expect(invalSpy).toHaveBeenCalledWith({ queryKey: ["disponibilidade"] });
    expect(invalSpy).toHaveBeenCalledWith({ queryKey: ["obras"] });
    expect(timerRef.current).toBeNull();
  });
});
