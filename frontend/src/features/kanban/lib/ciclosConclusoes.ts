import type { ObraKanbanCard } from '../types/kanban';
export class CiclosConclusoes {
  private anteriores = new Map<number, string>();
  private versao = 0;
  private ouvintes = new Set<() => void>();
  readonly sessao: number;
  constructor(sessao: number) { this.sessao = sessao; }
  snapshot = () => this.versao;
  subscribe = (fn: () => void) => { this.ouvintes.add(fn); return () => { this.ouvintes.delete(fn); }; };
  atualizar(obras: ObraKanbanCard[], invalidar: (id: number) => void) {
    const atuais = new Map(obras.map(o => [o.id, JSON.stringify([o.status, o.subStatusPosObra ?? null, o.dataFimReal ?? null])]));
    let mudou = false;
    for (const [id, assinatura] of this.anteriores) {
      if (atuais.get(id) !== assinatura) { invalidar(id); mudou = true; }
    }
    this.anteriores = atuais;
    if (mudou) { this.versao++; this.ouvintes.forEach(fn => fn()); }
  }
}
