import type { ObraCard, ObraDetalhe, HistoricoObra, ComentarioObra } from "@/shared/types/obras";
import type { Material } from "@/shared/types/materiais";
import type { ApuracaoFinanceiraEntrada } from "../geradores/contratosFinanceiros";
import type { Programacao } from "@/shared/types/programacoes";
import type { StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";
import { COLUNAS_QUADRO_KANBAN } from "@/shared/constants/kanbanStatus";
import { dataCivilValida, diaUtilCivil, somarDiasCivisUTC, diasUteisCivis } from "@/shared/lib/datas/civil";
import { INICIO_HISTORICO_CENARIO, VOLUME_CENARIO, type VolumeCenario } from "./volumeCenario";

export class FalhaGeracaoCenario extends Error {
  constructor(mensagem: string) { super(mensagem); this.name = 'FalhaGeracaoCenario'; }
}

function documentoCliente(indice: number): string {
  let cpf = String(100_000_000 + indice);
  for (const tamanho of [9, 10]) {
    const soma = [...cpf].reduce((total, digito, posicao) => total + Number(digito) * (tamanho + 1 - posicao), 0);
    const resto = soma % 11;
    cpf += resto < 2 ? "0" : String(11 - resto);
  }
  return cpf;
}

/** Gerador puro: datas de negocio dependem apenas da ancora; segredos ficam fora. */
export function gerarDadosCenario(base: string, volume: Readonly<VolumeCenario> = VOLUME_CENARIO): Record<string, string> {
  if (!dataCivilValida(base)) throw new FalhaGeracaoCenario("Data inicial inválida.");
  if (base < INICIO_HISTORICO_CENARIO) throw new FalhaGeracaoCenario("Data inicial anterior ao histórico do cenário.");
  if (Object.values(volume).some(n => !Number.isSafeInteger(n)) || volume.obras < 1 || volume.clientes < 12 || volume.usuarios < 20 || volume.produtos < 5) throw new FalhaGeracaoCenario("Volumes do cenário inválidos: use ao menos 1 obra, 12 clientes, 20 usuários e 5 produtos.");
  const dia = (delta: number) => somarDiasCivisUTC(base, delta);
  function util(valor: string, direcao = 1): string {
    while (!diaUtilCivil(valor)) valor = somarDiasCivisUTC(valor, direcao);
    return valor;
  }
  function deslocarUteis(valor: string, quantidade: number): string {
    const passo = quantidade < 0 ? -1 : 1;
    for (let n = 0; n < Math.abs(quantidade); n++) valor = util(somarDiasCivisUTC(valor, passo), passo);
    return valor;
  }
  const clientes = ["Mercado Horizonte", "Residencial Ipês", "Centro Educacional Aurora", "Clínica Bem Viver", "Padaria Boa Massa", "Condomínio Jardim Solar", "Oficina Ponte Nova", "Família Oliveira", "Escritório Alameda", "Loja Casa Clara", "Residencial Serra Azul", "Cooperativa Novo Dia"].map((nome, i) => ({
    id: i + 1, nome, cidade: ["Campinas", "Sorocaba", "Itu", "Jundiaí"][i % 4], endereco: `Rua do Cenário ${i + 1}, ${100 + i * 11}`,
  }));
  for (let i = clientes.length; i < volume.clientes; i++) {
    clientes.push({ id: i + 1, nome: `Cliente Demonstração ${String(i + 1).padStart(5, "0")}`, cidade: ["Campinas", "Sorocaba", "Itu", "Jundiaí"][i % 4], endereco: `Rua do Cenário ${i + 1}, ${100 + i % 900}` });
  }
  const clientesComDocumento = clientes.map((cliente, indice) => ({ ...cliente, cpfCnpj: documentoCliente(indice) }));
  const pessoas = [
    { id: 5, nome: "Diego Nascimento", email: "diego.campo@zl.com.br", grupo: 1 },
    { id: 6, nome: "Beatriz Lima", email: "beatriz.campo@zl.com.br", grupo: 1 },
    { id: 7, nome: "João Ribeiro", email: "joao.campo@zl.com.br", grupo: 2 },
    { id: 8, nome: "Camila Alves", email: "camila.campo@zl.com.br", grupo: 2 },
    { id: 4, nome: "Marcos Instalador", email: "instalador@zl.com.br", grupo: 3 },
    { id: 9, nome: "Renata Costa", email: "renata.campo@zl.com.br", grupo: 3 },
    { id: 10, nome: "Pedro Martins", email: "pedro.campo@zl.com.br", grupo: 4 },
    { id: 11, nome: "Luiza Fernandes", email: "luiza.campo@zl.com.br", grupo: 4 },
    { id: 12, nome: "Rafael Santos", email: "rafael.campo@zl.com.br", grupo: 5 },
    { id: 13, nome: "Helena Dias", email: "helena.campo@zl.com.br", grupo: 5 },
    { id: 14, nome: "Bruno Melo", email: "bruno.campo@zl.com.br", grupo: 6 },
    { id: 15, nome: "Sofia Rocha", email: "sofia.campo@zl.com.br", grupo: 6 },
  ];
  const outrasContas = [];
  let instaladoresExtras = 0;
  for (let id = 17; id <= volume.usuarios; id++) {
    const perfil = id % 10 === 0 ? "Engenharia" : id % 10 === 1 ? "Financeiro" : "InstaladorCampo";
    const conta = { id, nome: `Usuário Demonstração ${String(id).padStart(3, "0")}`, email: `usuario${id}@demo.zl.com.br`, perfil, ativo: true };
    outrasContas.push(conta);
    if (perfil === "InstaladorCampo") {
      pessoas.push({ id, nome: conta.nome, email: conta.email, grupo: 7 + Math.floor(instaladoresExtras++ / 2) });
    }
  }
  const senhaHash = "e8d3af75ae4bc94a8632b75fa79d56e600e9efce2b4f1dcdecd4713d29400a47";
  const novos = pessoas.filter(p => p.id !== 4 && p.id < 17).map(({ grupo: _grupo, ...p }) => Object.assign({}, p, { perfil: "InstaladorCampo", ativo: true, senhaHash }));
  const inativa = { id: 16, nome: "Paula Arquivo", email: "paula.arquivo@zl.com.br", perfil: "Financeiro", ativo: true, senhaHash };
  const contas = Object.fromEntries([...pessoas.filter(p => p.id < 17).map(({ grupo: _grupo, ...p }) => Object.assign({}, p, { perfil: "InstaladorCampo", ativo: true })), { ...inativa, ativo: false }, ...outrasContas].map(p => [p.id, p]));
  const gestao = { versao: 1, novos: [...novos, inativa, ...outrasContas.map(p => ({ ...p, senhaHash }))], contas, revisoes: {}, acessos: {} };
  const valores = [26000, 42000, 31500, 28000, 72000, 38000, 25000, 29500, 46000, 58000, 37000, 18000, 20000, 67000, 32000, 49000, 54000, 22000, 36000, 51000, 27500, 44000, 63000];
  const obras: ObraCard[] = [];
  const detalhes: Record<number, ObraDetalhe> = {};
  const programacoes: Programacao[] = [];
  const materiais: Material[] = [];
  const historico: HistoricoObra[] = [];
  const comentarios: ComentarioObra[] = [];
  const relatorios: Record<number, ApuracaoFinanceiraEntrada> = {};
  const custosObras: Record<number, { custoMaoObra: number; custoInsumos: number; valorObra: number }> = {};
  const pessoasPorGrupo = new Map<number, typeof pessoas>();
  for (const pessoa of pessoas) {
    const grupo = pessoasPorGrupo.get(pessoa.grupo) ?? [];
    grupo.push(pessoa); pessoasPorGrupo.set(pessoa.grupo, grupo);
  }
  function alocar(obraId: number, grupo: number, inicio: string, duracao: number): Programacao {
    const dataInicio = util(inicio);
    const dataFim = deslocarUteis(dataInicio, duracao - 1);
    const integrantes = (pessoasPorGrupo.get(grupo) ?? []).map(p => ({ usuarioId: p.id, nome: p.nome, dataEntrada: dataInicio, dataSaida: dataFim }));
    const item: Programacao = { id: 601 + programacoes.length, obraId, dataInicio, dataFim, prioridade: 1, duracaoEstimadaDias: diasUteisCivis(dataInicio, dataFim),
      equipe: { pessoasPrevistas: integrantes.length, pessoasAlocadas: integrantes.length, pessoasFaltantes: 0, pessoaDia: integrantes.length * diasUteisCivis(dataInicio, dataFim), integrantes } };
    programacoes.push(item); return item;
  }
  const diasHistoricos: string[] = [];
  for (let data = INICIO_HISTORICO_CENARIO; data <= "2026-12-31"; data = somarDiasCivisUTC(data, 1)) if (diaUtilCivil(data)) diasHistoricos.push(data);
  const gruposHistoricos = [...pessoasPorGrupo.keys()];
  // Variação reproduzível: equipes diferentes trabalham em paralelo, sem duplicar um instalador.
  let semente = 20252026;
  function sortear(minimo: number, maximo: number): number {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
    return minimo + Math.floor(semente / 4294967296 * (maximo - minimo + 1));
  }
  const hojeIndice = Math.max(0, diasHistoricos.findLastIndex(data => data <= base));
  const ocupacoes = new Map<number, { inicio: number; fim: number }[]>();
  function reservar(inicioDesejado: number, duracao: number, primeiroDia: number, ultimoDia: number) {
    const ultimoInicio = Math.max(primeiroDia, ultimoDia - duracao + 1);
    const inicioBase = Math.max(primeiroDia, Math.min(inicioDesejado, ultimoInicio));
    const primeiroGrupo = sortear(0, gruposHistoricos.length - 1);
    for (let deslocamento = 0; deslocamento <= ultimoInicio - primeiroDia; deslocamento++) {
      const inicio = primeiroDia + (inicioBase - primeiroDia + deslocamento) % (ultimoInicio - primeiroDia + 1);
      const fim = inicio + duracao - 1;
      for (let g = 0; g < gruposHistoricos.length; g++) {
        const grupo = gruposHistoricos[(primeiroGrupo + g) % gruposHistoricos.length];
        const intervalos = ocupacoes.get(grupo) ?? [];
        if (intervalos.some(p => p.inicio <= fim && p.fim >= inicio)) continue;
        intervalos.push({ inicio, fim }); ocupacoes.set(grupo, intervalos);
        return { inicio: diasHistoricos[inicio], duracao, grupo };
      }
    }
    return undefined;
  }
  const distribuicao = ['Concluido', 'Concluido', 'Concluido', 'Concluido', 'Concluido', 'AssistenciaConcluida', 'Assistencia', 'EmAndamento', 'Separado', 'NoDeposito', 'MaterialComprado'] as const;
  for (let i = 0; i < volume.obras; i++) {
    const cliente = clientesComDocumento[i % clientes.length];
    let coluna = i < COLUNAS_QUADRO_KANBAN.length ? COLUNAS_QUADRO_KANBAN[i].id : distribuicao[sortear(0, distribuicao.length - 1)];
    let status: StatusObra = coluna === "Assistencia" || coluna === "AssistenciaConcluida" ? "Concluido" : coluna;
    const diasPedidos = status === 'EmAndamento' ? sortear(5, 12) : sortear(0, 9) < 8 ? sortear(2, 7) : sortear(8, 15);
    const primeiroDia = status === 'Concluido' ? 0 : status === 'EmAndamento' ? Math.max(0, hojeIndice - diasPedidos + 1) : Math.min(hojeIndice + 1, diasHistoricos.length - 1);
    const limiteFim = status === 'Concluido' ? Math.max(0, hojeIndice - (coluna === 'Concluido' ? 2 : 15)) : diasHistoricos.length - 1;
    const diasPrevistos = Math.min(diasPedidos, limiteFim - primeiroDia + 1);
    const inicioDesejado = status === 'EmAndamento' ? Math.max(primeiroDia, hojeIndice - sortear(0, diasPrevistos - 1)) : sortear(primeiroDia, Math.max(primeiroDia, limiteFim - diasPrevistos + 1));
    let reserva = reservar(inicioDesejado, diasPrevistos, primeiroDia, status === 'EmAndamento' ? Math.min(limiteFim, hojeIndice + diasPrevistos - 1) : limiteFim);
    // Uma equipe pequena comporta menos obras simultâneas: o excedente pertence ao histórico.
    if (!reserva && status !== 'Concluido') {
      coluna = 'Concluido'; status = 'Concluido';
      const limiteHistorico = Math.max(0, hojeIndice - 2);
      const duracaoHistorica = Math.min(diasPedidos, limiteHistorico + 1);
      reserva = reservar(sortear(0, Math.max(0, limiteHistorico - duracaoHistorica + 1)), duracaoHistorica, 0, limiteHistorico);
    }
    if (!reserva) throw new FalhaGeracaoCenario("Não foi possível distribuir todas as obras entre as equipes em 2025–2026. Reduza as obras ou aumente os usuários instaladores na configuração do mock.");
    const { inicio, duracao, grupo } = reserva;
    const id = 301 + i, quantidadePaineis = duracao * 9 - sortear(0, 8);
    const primeira = alocar(id, grupo, inicio, duracao);
    const inicioReal = ["EmAndamento", "Concluido", "Assistencia"].includes(status) ? primeira.dataInicio : null;
    const fimReal = status === "Concluido" ? primeira.dataFim : null;
    const estimadoInicio = primeira.dataInicio;
    const estimadoFim = primeira.dataFim;
    const valorTotal = valores[i % valores.length];
    const parcial = id === 301;
    const observacoes = parcial ? undefined : `Acesso combinado com ${cliente.nome}. Instalar proteção antes do comissionamento.`;
    const pagamentoEm = somarDiasCivisUTC(inicioReal ?? (estimadoInicio < base ? estimadoInicio : util(dia(-12))), -20);
    const prazoContratualDias = Math.max(1, Math.round((Date.parse(estimadoFim) - Date.parse(pagamentoEm)) / 86400000));
    const subStatusPosObra: SubStatusPosObra | null = coluna === "Assistencia" || coluna === "AssistenciaConcluida" ? coluna : null;
    const obra: ObraCard = { id, clienteNome: cliente.nome, nome: `Instalação ${cliente.nome} ${i < 12 ? "Cobertura" : "Ampliação"}`, status, subStatusPosObra, categoria: i % 2 ? "Comercial" : "Residencial", cidade: cliente.cidade, uf: "SP", quantidadePaineis, dataFimEstimada: estimadoFim, ...(fimReal ? { dataFimReal: fimReal } : {}), ...(valorTotal !== undefined ? { valorTotal } : {}), atualizadoPor: "Ana Souza", prazoContratualDias, ...(parcial ? {} : { endereco: cliente.endereco, observacoes }) };
    obras.push(obra);
    detalhes[id] = { id, status, subStatusPosObra, cliente: { id: cliente.id, nome: cliente.nome, cidade: cliente.cidade }, pagamento: { id: 1000 + id, prazoContratualDias, dataConfirmacao: pagamentoEm }, dataInicioEstimada: estimadoInicio, dataFimEstimada: estimadoFim, dataInicioReal: inicioReal, dataFimReal: fimReal, categoria: obra.categoria, quantidadePaineis, quantidadeInversores: 1 + i % 3, ...(parcial ? {} : { endereco: cliente.endereco, descricao: observacoes }), ...(valorTotal !== undefined ? { valorTotal } : {}) };
    if (!parcial) {
      const statusLogistico = ["EmAndamento", "Concluido", "Assistencia"].includes(status) ? "Utilizado" : status === "MaterialComprado" ? (i % 3 ? "EmTransito" : "Comprado") : "Disponivel";
      const itens = [
        { produtoId: 1, produtoNome: "Painel Solar Monocristalino 550W", tipo: "Módulo Fotovoltaico", quantidade: quantidadePaineis, unidade: "un", custoUnitario: 350 },
        { produtoId: 2, produtoNome: "Inversor Trifásico 15kW 380V", tipo: "Inversor", quantidade: 1 + i % 3, unidade: "un", custoUnitario: 1200 },
        { produtoId: 5, produtoNome: "Cabo Solar 6mm² Preto 1kV", tipo: "Cabeamento", quantidade: 40 + i * 10, unidade: "m", custoUnitario: 8.5 },
      ];
      itens.forEach(item => materiais.push({ id: 501 + materiais.length, obraId: id, ...item, statusLogistico }));
    }
    const caminho: StatusObra[] = ["MaterialComprado", "NoDeposito", "Separado", "EmAndamento", "Concluido", "Assistencia"];
    const ultima = caminho.indexOf(status);
    const ultimoDia = fimReal ?? inicioReal ?? dia(-1);
    for (let etapa = 0; etapa <= ultima; etapa++) {
      const dataAlteracao = etapa === 3 && inicioReal ? inicioReal : etapa === 4 && fimReal ? fimReal : etapa === ultima ? ultimoDia : somarDiasCivisUTC(pagamentoEm, etapa + 1);
      historico.push({ id: 9001 + historico.length, obraId: id, tipoAcao: etapa === 0 ? "Cadastro" : "MudancaStatus", statusAnterior: etapa === 0 ? "Criado" : caminho[etapa - 1], statusNovo: caminho[etapa], dataAlteracao: dataAlteracao + "T09:00:00Z", usuario: { id: 2, nome: "Ana Souza" }, observacao: etapa === ultima ? "Etapa registrada no cenário de demonstração." : "Avanço da instalação." });
    }
    if (i % 4 !== 0) comentarios.push({ id: 701 + comentarios.length, obraId: id, descricao: i % 2 ? "Acesso e local de descarga confirmados com o cliente." : "Conferir fixação e proteção durante a visita técnica.", dataRegistro: somarDiasCivisUTC(ultimoDia, -1) + "T14:00:00Z", usuario: { id: 2, nome: "Ana Souza" } });
    if (valorTotal !== undefined) {
      custosObras[id] = {
        valorObra: valorTotal,
        custoMaoObra: Math.round(valorTotal * 0.25),
        custoInsumos: Math.round(valorTotal * 0.45),
      };
    }
    if (status === "Concluido" && valorTotal !== undefined) {
      const itens = [{ descricao: "Equipamentos e instalação", valor: 17000 }, { descricao: "Projeto e comissionamento", valor: 3000 }];
      relatorios[id] = { obraId: id, receita: valorTotal, custoTotal: 20000, lucro: valorTotal - 20000, itens };
    }
  }
  const cronologicas = programacoes.toSorted((a, b) => a.dataInicio.localeCompare(b.dataInicio) || a.id - b.id);
  const anterioresPorUsuario = new Map<number, Set<number>>();
  for (const p of cronologicas) {
    const anteriores = new Set(p.equipe.integrantes.flatMap(a => [...(anterioresPorUsuario.get(a.usuarioId) ?? [])]));
    p.prioridade = 1 + anteriores.size;
    for (const integrante of p.equipe.integrantes) {
      const ids = anterioresPorUsuario.get(integrante.usuarioId) ?? new Set<number>();
      ids.add(p.id);
      anterioresPorUsuario.set(integrante.usuarioId, ids);
    }
  }
  const dados: Record<string, unknown> = {
    mock_obras_v3: obras, mock_detalhes_v1: detalhes, mock_clientes_v1: clientesComDocumento,
    mock_programacoes_v4: programacoes, mock_materiais: materiais, mock_historico: historico,
    mock_comentarios: comentarios, mock_relatorios_v1: relatorios,
    mock_custos_obras_v1: custosObras,
    mock_gestao_usuarios_v1: gestao,
    mock_links_cronograma_v1: [], mock_seguranca_senhas_v1: { versao: 1, contas: {}, links: {} },
    mock_tentativas_v1: {}, mock_excluidas_v1: {},
  };
  return Object.fromEntries(Object.entries(dados).map(([chave, valor]) => [chave, JSON.stringify(valor)]));
}
