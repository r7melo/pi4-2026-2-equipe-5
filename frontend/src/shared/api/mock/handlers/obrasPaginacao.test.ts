import {expect,it,vi} from 'vitest';import axios from 'axios';import MockAdapter from 'axios-mock-adapter';
const {obras}=vi.hoisted(()=>({obras:Array.from({length:10000},(_,i)=>({id:i+1,clienteNome:'Cliente '+(i+1),status:'Separado',categoria:'Residencial',quantidadePaineis:9}))}));
vi.mock('../core/auth',()=>({resolverUsuarioAutenticadoMock:()=>({id:1,nome:'Admin',perfil:{nomePerfil:'Administrador'}})}));
vi.mock('../core/estadoCenario',()=>({armazenamentoCenario:{getItem:()=>JSON.stringify(obras)},lerDadosCenario:()=>structuredClone(obras)}));
import {registrarObras} from './obras';
it('GET obras pagina10k registros com metadados consistentes e sem repetir IDs',async()=>{
 const api=axios.create({baseURL:'http://mock/api'}),mock=new MockAdapter(api);registrarObras(mock);
 try{const vistos=new Set<number>();for(let page=1;page<=10;page++){const {data}=await api.get('/obras',{params:{page,pageSize:1000}});expect(data).toMatchObject({page,pageSize:1000,total:10000});expect(data.itens).toHaveLength(1000);for(const obra of data.itens){expect(vistos.has(obra.id)).toBe(false);vistos.add(obra.id);}}
 expect(vistos.size).toBe(10000);expect(vistos.has(10000)).toBe(true);
 expect((await api.get('/obras',{params:{page:11,pageSize:1000}})).data.itens).toHaveLength(0);
 const {data}=await api.get('/obras',{params:{clienteNome:'Cliente 10000',page:1,pageSize:1}});expect(data.total).toBe(1);expect(data.itens[0].id).toBe(10000);
 await expect(api.get('/obras',{params:{page:0}})).rejects.toMatchObject({response:{status:400}});
 }finally{mock.restore();}
});
