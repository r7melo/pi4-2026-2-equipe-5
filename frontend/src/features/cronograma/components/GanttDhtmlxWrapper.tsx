import { useEffect, useLayoutEffect, useRef } from "react";
import { gantt } from "dhtmlx-gantt";
import { toast } from "sonner";
import "dhtmlx-gantt/codebase/dhtmlxgantt.css";
import { criarControladorGantt, type ControladorGantt } from "../lib/controladorGantt";
import type { PropriedadesGantt } from "../types/controladorGantt";

export type { GanttTask } from "../types/gantt";

export function GanttDhtmlxWrapper(props: PropriedadesGantt) {
  const container = useRef<HTMLDivElement>(null);
  const controlador = useRef<ControladorGantt | null>(null);
  const propriedades = useRef(props);

  useLayoutEffect(() => {
    propriedades.current = props;
    controlador.current?.atualizar(props);
  });

  useEffect(() => {
    if (!container.current) return;
    const instancia = criarControladorGantt(container.current, propriedades.current, gantt, toast.error);
    controlador.current = instancia;
    return () => {
      instancia.destruir();
      controlador.current = null;
    };
  }, []);

  return <div ref={container} className="flex-1 w-full min-h-0" style={{ width: "100%", height: "100%" }} />;
}
