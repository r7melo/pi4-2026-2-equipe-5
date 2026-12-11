import { it, expect, vi } from 'vitest';
import { CiclosConclusoes } from './ciclosConclusoes';
import type { ObraKanbanCard } from '../types/kanban';
const obra: ObraKanbanCard={id:1,status:'Concluido',clienteNome:'Cliente',categoria:'Residencial',quantidadePaineis:1,dataFimEstimada:null};
it('reusa referência equivalente e descarta evidência na saída/reentrada sem evento ou dataFimReal',()=>{
 const ciclos=new CiclosConclusoes(1),invalidar=vi.fn();ciclos.atualizar([obra],invalidar);
 ciclos.atualizar([{...obra,clienteNome:'Nome atualizado'}],invalidar);expect(invalidar).not.toHaveBeenCalled();expect(ciclos.snapshot()).toBe(0);
 ciclos.atualizar([{...obra,status:'EmAndamento'}],invalidar);expect(invalidar).toHaveBeenCalledWith(1);expect(ciclos.snapshot()).toBe(1);
 ciclos.atualizar([obra],invalidar);expect(invalidar).toHaveBeenCalledTimes(2);expect(ciclos.snapshot()).toBe(2);
 ciclos.atualizar([],invalidar);expect(invalidar).toHaveBeenCalledTimes(3);
});
