import { describe, it, expect } from 'vitest';
import { validarProgramacoes } from '@/shared/lib/validarProgramacoes';
import { resumirEquipe, diasComFaltaCobertura, temVinculosParciais } from '@/shared/lib/equipeTemporal';
import { projetarReordenacao } from '@/shared/lib/reordenarProgramacoes';
import { projetarCronograma } from './projecaoCronograma';
import type { Programacao } from '@/shared/types/programacoes';

function programacao(id: number, pessoas: number[], inicio = '2026-11-23', fim = '2026-11-25'): Programacao {
  return { id, obraId: id+300, dataInicio: inicio, dataFim: fim, prioridade: 1,
    equipe: { pessoasPrevistas: 2, pessoasAlocadas: pessoas.length, pessoasFaltantes: Math.max(0,2-pessoas.length), pessoaDia: 0,
      integrantes: pessoas.map(usuarioId => ({ usuarioId, nome: `Pessoa ${usuarioId}`, dataEntrada: inicio, dataSaida: fim })) } };
}
describe('Equipes temporais — contrato e cobertura', () => {
  it('aceita contrato privado real sem equipeId e rejeita ausência de equipe', () => {
    const p = programacao(1,[1]);
    expect(validarProgramacoes([p])).toEqual([p]);
    expect(() => validarProgramacoes([{ ...p, equipe: undefined, equipeId: 1 }])).toThrow();
  });
  it('rejeita integrantes duplicados, datas fora da programação e quantidade inválida', () => {
    const p=programacao(1,[1,1]);
    expect(() => validarProgramacoes([p])).toThrow();
    p.equipe!.integrantes=[{usuarioId:1,nome:'Ana',dataEntrada:'2026-11-20',dataSaida:p.dataFim}];
    expect(() => validarProgramacoes([p])).toThrow();
    p.equipe!.integrantes=[]; p.equipe!.pessoasPrevistas=0;
    expect(() => validarProgramacoes([p])).toThrow();
  });
  it('mantém 2/2 com parcial, separa mínimo 1 e soma esforço útil', () => {
    const p=programacao(1,[1,2]); p.equipe!.integrantes[1].dataEntrada='2026-11-24';
    expect(resumirEquipe(p.equipe!,p.dataInicio,p.dataFim)).toEqual({vinculadas:2,minima:1,faltantes:1,esforcoUtil:5});
    const [task]=projetarCronograma({programacoes:[p],obras:[],hojeCivil:'2026-11-23'}).tarefas;
    expect(task.equipeRotulo).toBe('2/2'); expect(task.pessoasFaltantes).toBe(1); expect(task.type).toBe('task');
  });
  it('esforço fim de semana é zero e saída é inclusiva', () => {
    const p=programacao(1,[1],'2026-11-23','2026-11-30');
    p.equipe!.integrantes[0].dataEntrada='2026-11-28'; p.equipe!.integrantes[0].dataSaida='2026-11-29';
    expect(resumirEquipe(p.equipe!,p.dataInicio,p.dataFim).esforcoUtil).toBe(0);
    p.equipe!.integrantes[0].dataEntrada='2026-11-23';p.equipe!.integrantes[0].dataSaida='2026-11-23';
    expect(resumirEquipe(p.equipe!,p.dataInicio,p.dataFim).esforcoUtil).toBe(1);
  });
  it('equipe vazia fica incompleta e não cria grupo fixo', () => {
    const p=programacao(1,[]);
    expect(resumirEquipe(p.equipe!,p.dataInicio,p.dataFim)).toEqual({vinculadas:0,minima:0,faltantes:2,esforcoUtil:0});
    expect(projetarCronograma({programacoes:[p],obras:[],hojeCivil:'2026-11-23'}).tarefas).toHaveLength(1);
  });
  it('lista exatamente os dias úteis descobertos em diasComFaltaCobertura', () => {
    const p = programacao(1, [1, 2], '2026-11-23', '2026-11-27');
    p.equipe!.integrantes[0].dataSaida = '2026-11-24';
    p.equipe!.integrantes[1].dataEntrada = '2026-11-26';
    expect(diasComFaltaCobertura(p.equipe!, p.dataInicio, p.dataFim)).toEqual([
      { data: '2026-11-23', faltantes: 1 },
      { data: '2026-11-24', faltantes: 1 },
      { data: '2026-11-25', faltantes: 2 },
      { data: '2026-11-26', faltantes: 1 },
      { data: '2026-11-27', faltantes: 1 },
    ]);
  });
});
describe('Reagendamento livre sem cascata e revisão', () => {
  it('move apenas a programação alvo sem arrastar outras obras que compartilham instalador', () => {
    const progs=[programacao(1,[1]),programacao(2,[1,2],'2026-11-26','2026-11-27'),programacao(3,[2],'2026-11-30','2026-12-01'),programacao(4,[3]),programacao(5,[])];
    const r=projetarReordenacao(progs,1,'2026-11-25')!;
    expect(r.afetadas).toEqual([]);
    expect(r.alteradas.map(p=>p.id)).toEqual([1]);
    expect(r.principal.dataFim).toBe('2026-11-27');
    expect(r.conflito).toBe(true);
  });
  it('permite separar duas obras em conflito movendo uma delas para frente', () => {
    const progs=[programacao(1,[1],'2026-11-23','2026-11-25'),programacao(2,[1],'2026-11-23','2026-11-25')];
    const r=projetarReordenacao(progs,1,'2026-11-26')!;
    expect(r.afetadas).toEqual([]);
    expect(r.principal.dataInicio).toBe('2026-11-26');
    expect(r.conflito).toBe(false);
  });
  it('detecta conflito inclusivo com membro em programação fixa', () => {
    const progs=[programacao(1,[1]),programacao(2,[1],'2026-11-19','2026-11-20')];
    expect(projetarReordenacao(progs,1,'2026-11-20')!.conflito).toBe(true);
    expect(projetarReordenacao(progs,1,'2026-11-23')!.conflito).toBe(false);
  });
  it('identifica parcial no alvo e projeta datas para revisão sem mutar base', () => {
    const p=programacao(1,[1,2]); p.equipe!.integrantes[1].dataEntrada='2026-11-24';
    expect(temVinculosParciais([p],1)).toBe(true);
    const r=projetarReordenacao([p],1,'2026-11-26')!;
    expect(r.principal.equipe!.integrantes[1].dataEntrada).toBe('2026-11-27');
    expect(r.principal.equipe!.pessoaDia).toBe(5);
    expect(p.equipe!.integrantes[1].dataEntrada).toBe('2026-11-24');
  });
});
