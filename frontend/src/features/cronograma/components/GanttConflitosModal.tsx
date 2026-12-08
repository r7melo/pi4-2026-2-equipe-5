import { Modal } from "@/shared/components/ui/Modal";
import type { ObraComConflito } from "@/shared/lib/conflitosCronograma";

export interface GanttConflitosModalProps {
  conflitos: readonly ObraComConflito[];
  onClose: () => void;
  onFocar: (programacaoId: number, dataInicio: string) => void;
}

export function GanttConflitosModal({
  conflitos,
  onClose,
  onFocar,
}: GanttConflitosModalProps) {
  return (
    <Modal
      tamanho="md"
      isOpen
      onClose={onClose}
      titulo="Avisos de conflito na agenda"
    >
      <div className="p-4 space-y-2.5 max-h-[60vh] overflow-y-auto text-xs">
        {conflitos.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhum conflito de agenda ativo no momento.
          </p>
        ) : (
          conflitos.map((item) => (
            <div
              key={item.programacaoId}
              className="rounded-lg border border-warning-border bg-warning-light p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="font-semibold text-foreground truncate">
                  {item.obraNome}
                </p>
                <p className="text-[11px] text-warning mt-0.5 leading-relaxed tabular-nums">
                  {item.resumo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onFocar(item.programacaoId, item.dataInicio)}
                className="h-7 px-2.5 rounded-md bg-surface border border-warning-border text-warning font-semibold shrink-0 cursor-pointer hover:bg-muted transition-colors"
              >
                Focar
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
