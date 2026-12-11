import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { criarFonteMateriais } from './useMateriaisKanban';
import { ResumoMateriaisGeracao } from './resumoMateriaisGeracao';
import { invalidarResumoMateriais } from '@/shared/lib/invalidacaoMateriais';
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
it('conclui 10000 candidatos em500s apesar deTTL/GC e invalida resumos sem arrays',async()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));vi.stubGlobal('window',new EventTarget());
 const client=new QueryClient({defaultOptions:{queries:{gcTime:0}}});
 const geracao=new ResumoMateriaisGeracao(Array.from({length:10000},(_,i)=>i+1));
 const fonte=criarFonteMateriais(client,0,[],geracao);const sair=fonte.subscribe(()=>{});
 for(let id=1;id<=10000;id++){
  vi.setSystemTime(Date.now()+50);
  client.setQueryData(['materiais',id,0],[{id,produtoId:1,produtoNome:'Painel',quantidade:1,statusLogistico:'Disponivel'}]);
  client.removeQueries({queryKey:['materiais',id,0],exact:true});
 }
 await Promise.resolve();
 expect([...fonte.snapshot().resumos.values()].every(r=>r.estado==='pronto')).toBe(true);
 expect(fonte.snapshot().resumos.size).toBe(10000);expect(client.getQueryCache().getAll()).toHaveLength(0);
 invalidarResumoMateriais();await Promise.resolve();
 expect([...fonte.snapshot().resumos.values()].every(r=>r.estado==='pendente')).toBe(true);
 sair();client.clear();
},30000);
it('retry publica pendente e readmite consulta quando erro já sofreuGC',async()=>{
 vi.stubGlobal('window',new EventTarget());
 const client=new QueryClient();const geracao=new ResumoMateriaisGeracao([7]);geracao.registrar(7,'erro');
 const fonte=criarFonteMateriais(client,0,[],geracao);const avisar=vi.fn();const sair=fonte.subscribe(avisar);
 expect(fonte.snapshot().resumos.get(7)?.estado).toBe('erro');expect(client.getQueryCache().getAll()).toHaveLength(0);
 fonte.repetirErros([7]);await Promise.resolve();
 expect(avisar).toHaveBeenCalled();expect(fonte.snapshot().resumos.get(7)?.estado).toBe('pendente');
 client.setQueryData(['materiais',7,0],[]);await Promise.resolve();
 expect(fonte.snapshot().resumos.get(7)?.estado).toBe('pronto');sair();client.clear();
});
it('retomada revalida geração concluída apósTTL e não reinicia varredura longa',async()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));vi.stubGlobal('window',new EventTarget());
 const client=new QueryClient();const geracao=new ResumoMateriaisGeracao([1,2]);
 const fonte=criarFonteMateriais(client,0,[],geracao);const sair=fonte.subscribe(()=>{});
 client.setQueryData(['materiais',1,0],[]);client.removeQueries({queryKey:['materiais',1,0],exact:true});await Promise.resolve();
 vi.setSystemTime(Date.now()+500_000);window.dispatchEvent(new Event('focus'));await Promise.resolve();
 expect(fonte.snapshot().resumos.get(1)?.estado).toBe('pronto');
 client.setQueryData(['materiais',2,0],[]);client.removeQueries({queryKey:['materiais',2,0],exact:true});await Promise.resolve();
 vi.setSystemTime(Date.now()+301_000);window.dispatchEvent(new Event('focus'));await Promise.resolve();
 expect([...fonte.snapshot().resumos.values()].every(r=>r.estado==='pendente')).toBe(true);
 sair();client.clear();
});
it('recriar fonte não hidrata novamente cache fresco após invalidação explícita',()=>{
 vi.stubGlobal('window',new EventTarget());const client=new QueryClient();client.setQueryData(['materiais',1,0],[]);
 const geracao=new ResumoMateriaisGeracao([1]);const primeira=criarFonteMateriais(client,0,[],geracao);
 expect(primeira.snapshot().resumos.get(1)?.estado).toBe('pronto');geracao.invalidarTudo();
 expect(criarFonteMateriais(client,0,[1],geracao).snapshot().resumos.get(1)?.estado).toBe('pendente');client.clear();
});
