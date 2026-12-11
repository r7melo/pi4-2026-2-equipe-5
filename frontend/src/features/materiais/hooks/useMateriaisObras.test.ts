import { expect, it, vi } from 'vitest';
import { criarCombine } from './useMateriaisObras';
import type { Material } from '@/shared/types/materiais';
it('mantém Map por dados publicáveis e remove evidência em erro mesmo com data antiga', () => {
 const data: Material[] = [{id:1,produtoId:1,produtoNome:'Painel',quantidade:2,statusLogistico:'Comprado'}];
 const refetch = vi.fn(async () => {});
 const combinar = criarCombine([10]);
 const sucesso = {data,isError:false,isLoading:false,refetch};
 const primeiro = combinar([sucesso]);
 expect(combinar([{...sucesso,isLoading:true}]).mapaMateriais).toBe(primeiro.mapaMateriais);
 const falha = combinar([{...sucesso,isError:true}]);
 expect(falha.mapaMateriais.has(10)).toBe(false);expect(falha.isError).toBe(true);
 const recuperado=combinar([sucesso]);expect(recuperado.mapaMateriais.get(10)).toBe(data);
});
