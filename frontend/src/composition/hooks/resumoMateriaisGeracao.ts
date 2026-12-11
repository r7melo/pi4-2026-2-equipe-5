import type { StatusLogistico } from "@/shared/types/materiais";
import type { ResumoMaterialKanban } from "@/features/kanban/types/kanban";

// Uma varredura lenta precisa terminar mesmo quando os arrays já saíram do cache.
export class ResumoMateriaisGeracao {
  cacheInicialAplicado = false;
  readonly resumos: Map<number, ResumoMaterialKanban>;
  readonly sessao: number;
  private pendentes: number;
  private concluidaEm: number | undefined;
  constructor(ids: number[], sessao = 0) {
    this.sessao = sessao;
    this.resumos = new Map(ids.map(id => [id, { estado: 'pendente' }]));
    this.pendentes = this.resumos.size;
  }
  revalidarRetomada(agora = Date.now()) {
    if (this.resumos.size && this.pendentes === 0 && this.concluidaEm != null && agora - this.concluidaEm >= 5 * 60_000) { this.invalidarTudo(); return true; }
    return false;
  }
  invalidarTudo() {
    this.concluidaEm = undefined;
    for (const id of this.resumos.keys()) this.registrar(id, 'pendente');
  }
  registrar(id: number, estado: ResumoMaterialKanban['estado'], status?: StatusLogistico) {
    const anterior = this.resumos.get(id);
    if (!anterior || (anterior.estado === estado && anterior.status === status)) return;
    if (anterior.estado === 'pendente' && estado !== 'pendente') this.pendentes--;
    if (anterior.estado !== 'pendente' && estado === 'pendente') this.pendentes++;
    this.resumos.set(id, { estado, status });
    if (this.pendentes === 0 && this.concluidaEm == null) this.concluidaEm = Date.now();
  }
}
