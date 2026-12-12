import { expect, it } from 'vitest';
import { gerarDadosCenario } from './gerarCenario';
import { gerarCatalogoProdutos } from './produtos';
import { CHAVE_CENARIO } from '../core/estadoCenario';
import { cenarioSchema } from '../core/contratosCenario';
import { compactarCenario, descompactarCenario } from '../core/persistenciaCenario';
import { validarProgramacoes } from '@/shared/lib/validarProgramacoes';
import type { ObraDetalhe } from '@/shared/types/obras';
import { validarCpfCnpj } from '@/shared/lib/validacoesDocumento';
import { COLUNAS_QUADRO_KANBAN, resolverColunaKanban } from '@/shared/constants/kanbanStatus';
import type { ObraCard } from '@/shared/types/obras';

it('massa10k tem volumes, todas as colunas e agenda natural2025–2026 completos no cenário único', () => {
 const volume={obras:10000,clientes:9500,usuarios:10000,produtos:10000};
 const dataBase='2026-12-11',dados=gerarDadosCenario(dataBase,volume);
 const obras=JSON.parse(dados.mock_obras_v3),clientes=JSON.parse(dados.mock_clientes_v1);
 const gestao=JSON.parse(dados.mock_gestao_usuarios_v1);
 const programacoes=validarProgramacoes(JSON.parse(dados.mock_programacoes_v4));
 const detalhes=Object.values(JSON.parse(dados.mock_detalhes_v1) as Record<number,ObraDetalhe>);
 expect(obras).toHaveLength(10000);expect(clientes).toHaveLength(9500);expect(programacoes).toHaveLength(10000);
 expect(new Set(programacoes.map(p=>p.obraId)).size).toBe(10000);
 expect(new Set(detalhes.map(d=>d.cliente.id)).size).toBe(9500);
 expect(new Set(clientes.map((c:{cpfCnpj:string})=>c.cpfCnpj)).size).toBe(9500);
 expect(clientes.every((c:{cpfCnpj:string})=>validarCpfCnpj(c.cpfCnpj))).toBe(true);
 expect(new Set([1,2,3,4,...gestao.novos.map((u:{id:number})=>u.id)]).size).toBe(10000);
 expect(gerarCatalogoProdutos(volume.produtos)).toHaveLength(10000);
 const usuarios=new Set([1,2,3,4,...gestao.novos.map((u:{id:number})=>u.id)]);
 expect(programacoes.every(p=>p.dataInicio>='2025-01-01'&&p.dataFim<='2026-12-31'&&p.equipe.integrantes.every(i=>usuarios.has(i.usuarioId)))).toBe(true);
 expect(programacoes.some(p=>p.dataInicio.startsWith('2025'))).toBe(true);expect(programacoes.some(p=>p.dataInicio.startsWith('2026'))).toBe(true);
 const cards=obras as ObraCard[];
 for(const coluna of COLUNAS_QUADRO_KANBAN){expect(cards.filter(o=>resolverColunaKanban(o)===coluna.id).length).toBeGreaterThan(0);}
 expect(detalhes.every(d=>d.dataInicioEstimada!<=d.dataFimEstimada!)).toBe(true);
 expect(detalhes.filter(d=>['MaterialComprado','NoDeposito','Separado'].includes(d.status)).every(d=>d.dataInicioReal===null&&d.dataFimReal===null)).toBe(true);
 expect(CHAVE_CENARIO).toBe('mock_demonstracao_overcharge_v2');
 const ultimoFim=new Map<number,string>();
 for(const p of programacoes.toSorted((a,b)=>a.dataInicio.localeCompare(b.dataInicio))){
  for(const integrante of p.equipe.integrantes){expect((ultimoFim.get(integrante.usuarioId)??'')<integrante.dataEntrada).toBe(true);ultimoFim.set(integrante.usuarioId,integrante.dataSaida);}
 }
 const cenario={versao:1,massa:3,geracao:crypto.randomUUID(),dataBase,revisao:0,dados};
 expect(cenarioSchema.safeParse(cenario).success).toBe(true);
 const json=JSON.stringify(cenario),compactado=compactarCenario(json);
 expect(descompactarCenario(compactado)).toBe(json);
 console.info(JSON.stringify({obras:obras.length,programacoes:programacoes.length,clientes:clientes.length,usuarios:usuarios.size,produtos:10000,bytesUTF16:compactado.length*2}));
 expect(compactado.length*2).toBeLessThan(5*1024*1024);
},60000);
