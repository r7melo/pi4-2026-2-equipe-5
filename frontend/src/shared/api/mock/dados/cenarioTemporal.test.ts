import { describe, expect, it } from "vitest";
import { gerarDadosCenario } from "./gerarCenario";
import { cenarioSchema } from "../core/contratosCenario";
import { validarProgramacoes } from "@/shared/lib/validarProgramacoes";
import { obterProdutosArmazenados } from "./produtos";
import type { ObraCard, ObraDetalhe, HistoricoObra } from "@/shared/types/obras";
import { diaUtilCivil, diasUteisCivis } from "@/shared/lib/datas/civil";
import { validarCpfCnpj } from "@/shared/lib/validacoesDocumento";
import { compactarCenario, descompactarCenario } from "../core/persistenciaCenario";
const volume = { obras: 200, clientes: 200, usuarios: 200, produtos: 200 };

describe("cenário sem equipes fixas", () => {
  it("gera a massa configurada com clientes, usuários e agendas consistentes e cabe no armazenamento", () => {
    const base = "2026-12-04";
    const dados = gerarDadosCenario(base, volume);
    expect(gerarDadosCenario(base, volume)).toEqual(dados);
    const obras: ObraCard[] = JSON.parse(dados.mock_obras_v3);
    const detalhes: Record<number, ObraDetalhe> = JSON.parse(dados.mock_detalhes_v1);
    const historico: HistoricoObra[] = JSON.parse(dados.mock_historico);
    const programacoes = validarProgramacoes(JSON.parse(dados.mock_programacoes_v4));
    const antigas = programacoes.filter(p => p.obraId >= 325);
    expect(obras).toHaveLength(volume.obras);
    expect(new Set(programacoes.map(p => p.obraId)).size).toBe(volume.obras);
    expect(antigas).toHaveLength(volume.obras - 24);
    expect(new Set(antigas.map(p => p.dataInicio.slice(0, 7))).size).toBeGreaterThan(12);
    expect(programacoes.some(p => p.dataInicio.startsWith("2025"))).toBe(true);
    expect(programacoes.some(p => p.dataInicio.startsWith("2026"))).toBe(true);
    expect(programacoes.some(p => p.dataInicio <= base && p.dataFim >= base)).toBe(true);
    const obrasPorId = new Map(obras.map(o => [o.id, o]));
    const concluidas = new Map(historico.filter(h => h.statusNovo === "Concluido").map(h => [h.obraId, h.dataAlteracao]));
    const ultimoFimPorUsuario = new Map<number, string>();
    for (const p of programacoes.toSorted((a, b) => a.dataInicio.localeCompare(b.dataInicio))) {
      for (const integrante of p.equipe.integrantes) {
        expect((ultimoFimPorUsuario.get(integrante.usuarioId) ?? "") < integrante.dataEntrada).toBe(true);
        ultimoFimPorUsuario.set(integrante.usuarioId, integrante.dataSaida);
      }
    }
    for (const p of antigas) {
      expect(p.dataInicio >= "2025-01-01" && p.dataFim <= "2026-12-31").toBe(true);
      expect(diaUtilCivil(p.dataInicio) && diaUtilCivil(p.dataFim)).toBe(true);
      expect(p.duracaoEstimadaDias).toBe(diasUteisCivis(p.dataInicio, p.dataFim));
      if (obrasPorId.get(p.obraId)?.status === "Concluido") {
        expect(obrasPorId.get(p.obraId)).toMatchObject({ dataFimReal: p.dataFim });
        expect(detalhes[p.obraId]).toMatchObject({ dataInicioReal: p.dataInicio, dataFimReal: p.dataFim });
        expect(concluidas.get(p.obraId)?.startsWith(p.dataFim)).toBe(true);
      } else if (["MaterialComprado", "NoDeposito", "Separado"].includes(obrasPorId.get(p.obraId)!.status)) {
        expect(detalhes[p.obraId]).toMatchObject({ dataInicioReal: null, dataFimReal: null });
      }
    }
    const clientes: { id: number; cpfCnpj: string }[] = JSON.parse(dados.mock_clientes_v1);
    expect(clientes).toHaveLength(volume.clientes);
    expect(new Set(clientes.map(c => c.cpfCnpj)).size).toBe(volume.clientes);
    expect(clientes.every(c => validarCpfCnpj(c.cpfCnpj))).toBe(true);
    const idsClientes = new Set(clientes.map(c => c.id));
    expect(Object.values(detalhes).every(d => idsClientes.has(d.cliente.id))).toBe(true);
    expect(new Set(Object.values(detalhes).map(d => d.cliente.id)).size).toBe(volume.clientes);
    const gestao = JSON.parse(dados.mock_gestao_usuarios_v1);
    expect(gestao.novos.length + 4).toBe(volume.usuarios);
    expect(new Set([1, 2, 3, 4, ...gestao.novos.map((u: { id: number }) => u.id)]).size).toBe(volume.usuarios);
    expect(obterProdutosArmazenados().length).toBeGreaterThanOrEqual(5);
    const json = JSON.stringify({ versao: 1, massa: 3, geracao: crypto.randomUUID(), dataBase: base, revisao: 0, dados });
    const compactado = compactarCenario(json);
    console.info(`Massa mock: JSON ${json.length} caracteres; persistido ${compactado.length} caracteres.`);
    expect(descompactarCenario(compactado) === json).toBe(true);
    expect(compactado.length * 2).toBeLessThan(5 * 1024 * 1024);
  }, 30000);

  it("gera programações válidas com participações temporais e contas sem equipe fixa", () => {
    const dados = gerarDadosCenario("2026-12-01", volume);
    const cenario = { versao: 1, massa: 3, geracao: crypto.randomUUID(), dataBase: "2026-12-01", revisao: 0, dados };
    expect(cenarioSchema.safeParse(cenario).success).toBe(true);
    expect(cenarioSchema.safeParse({ ...cenario, massa: 1 }).success).toBe(false);
    expect(cenarioSchema.safeParse({ ...cenario, massa: 2 }).success).toBe(false);
    const materiais = JSON.parse(dados.mock_materiais);
    const produtos = new Map(obterProdutosArmazenados().map(p => [p.id, p.nome]));
    expect(materiais.every((material: { produtoId: number; produtoNome: string }) => produtos.get(material.produtoId) === material.produtoNome)).toBe(true);
    const semCatalogo = materiais.map(({ produtoId: _id, produtoNome: _nome, ...material }: Record<string, unknown>) => material);
    expect(cenarioSchema.safeParse({ ...cenario, dados: { ...dados, mock_materiais: JSON.stringify(semCatalogo) } }).success).toBe(false);
    const programacoes = validarProgramacoes(JSON.parse(dados.mock_programacoes_v4));
    expect(programacoes.length).toBeGreaterThan(0);
    for (const p of programacoes) {
      expect(p).not.toHaveProperty("equipeId");
      expect(p.equipe.integrantes.length).toBeGreaterThan(0);
    }
    const gestao = JSON.parse(dados.mock_gestao_usuarios_v1);
    expect(gestao).not.toHaveProperty("equipes");
    for (const usuario of [...gestao.novos, ...Object.values(gestao.contas)]) {
      expect(usuario).not.toHaveProperty("equipeId");
    }
  });
});
