import { useState } from "react";
import type { EquipesOverlaysRetorno, OverlayCronograma } from "../types/visaoCronograma";

interface EstadoOverlays {
  epoch: number;
  sessao: number;
  ativo: OverlayCronograma;
}

/**
 * Um overlay da tela por vez. Sessão e epoch descartam o estado antes do commit.
 * Cada callback pertence ao estado que o criou: respostas tardias não podem
 * reabrir um overlay descartado nem fechar o que o substituiu.
 */
export function useEquipesOverlays(
  epoch: number,
  sessao: number,
  podeUsarInterface?: () => boolean,
): EquipesOverlaysRetorno {
  const [estado, setEstado] = useState<EstadoOverlays>(() => ({
    epoch, sessao, ativo: { tipo: "nenhum" },
  }));

  if (estado.epoch !== epoch || estado.sessao !== sessao) {
    setEstado({ epoch, sessao, ativo: { tipo: "nenhum" } });
  }

  const contextoVigente = estado.epoch === epoch && estado.sessao === sessao;
  return {
    ativo: estado.ativo,
    abrir(destino) {
      if (!contextoVigente || podeUsarInterface?.() === false) return;
      setEstado(atual => atual === estado
        ? { epoch, sessao, ativo: destino }
        : atual);
    },
    fechar() {
      if (!contextoVigente) return;
      setEstado(atual => atual === estado && atual.ativo.tipo !== "nenhum"
        ? { epoch, sessao, ativo: { tipo: "nenhum" } }
        : atual);
    },
  };
}
