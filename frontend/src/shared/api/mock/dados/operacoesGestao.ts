import { listarContasBaseMock } from "./usuarios";
import { contaGestaoSchema, lerGestao, gravarGestao } from "./estadoGestao";
import { obterProgramacoesArmazenadas } from "./programacoes";
import { salvarDadosCenario } from "../core/estadoCenario";

export class FalhaGestao extends Error {
  status: number; codigo: string;
  constructor(status: number, codigo: string, mensagem: string) { super(mensagem); this.status = status; this.codigo = codigo; }
}
export function contasEfetivas() {
  return listarContasBaseMock().map(u =>
    contaGestaoSchema.parse({ ...u, perfil: u.perfil.nomePerfil, ativo: u.ativo !== false })
  );
}
export function itemUsuario(id: number) {
  const conta = contasEfetivas().find(u => u.id === id);
  if (!conta) throw new FalhaGestao(404, "USUARIO_NOT_FOUND", "Usuário não encontrado.");
  const estado = lerGestao();
  return { ...conta, revisao: estado.revisoes[id] ?? "0" };
}
export function instaladoresEfetivos() {
  return contasEfetivas().filter(c => c.ativo && c.perfil === "InstaladorCampo").map(c => ({ id: c.id, nome: c.nome, email: c.email }));
}
export function modificarUsuario(
  id: number,
  dados: { nome?: string; email?: string; perfil?: string; ativo?: boolean; revisao?: string },
  operador: number,
) {
  const atual = itemUsuario(id);
  if (dados.revisao !== undefined && atual.revisao !== dados.revisao) {
    throw new FalhaGestao(409, "USER_VERSION_CONFLICT", "Este usuário foi alterado. Recarregue os dados antes de salvar.");
  }
  const emailNormalizado = dados.email !== undefined ? dados.email.trim().toLowerCase() : atual.email;
  const proxima = contaGestaoSchema.parse({ ...atual, ...dados, email: emailNormalizado });
  if (proxima.email !== atual.email && contasEfetivas().some(c => c.id !== id && c.email.toLowerCase() === proxima.email.toLowerCase())) {
    throw new FalhaGestao(409, "EMAIL_ALREADY_EXISTS", "Este e-mail já está cadastrado.");
  }
  if (id === operador && (!proxima.ativo || proxima.perfil !== "Administrador")) throw new FalhaGestao(400, "VALIDATION_ERROR", "Não é possível alterar o acesso da própria conta.");
  const estado = lerGestao();
  const mudou = JSON.stringify(contaGestaoSchema.parse(atual)) !== JSON.stringify(proxima);
  if (!mudou) return atual;
  estado.contas[id] = proxima;
  estado.revisoes[id] = crypto.randomUUID();
  if (proxima.nome !== atual.nome) {
    const programacoes = obterProgramacoesArmazenadas().map(p => Object.assign({}, p, { equipe: Object.assign({}, p.equipe, {
      integrantes: p.equipe.integrantes.map(i => i.usuarioId === id ? Object.assign({}, i, { nome: proxima.nome }) : i),
    }) }));
    salvarDadosCenario("mock_programacoes_v4", programacoes);
  }
  if ((atual.ativo && !proxima.ativo) || proxima.email !== atual.email || proxima.perfil !== atual.perfil) {
    estado.acessos[atual.email] = (estado.acessos[atual.email] ?? 0) + 1;
    if (proxima.email !== atual.email) {
      estado.acessos[proxima.email] = (estado.acessos[proxima.email] ?? 0) + 1;
    }
  }
  gravarGestao(estado);
  return itemUsuario(id);
}
