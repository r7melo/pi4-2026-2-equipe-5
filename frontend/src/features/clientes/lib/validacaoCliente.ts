import {
  limparDocumento,
  validarCpfCnpj,
} from "@/shared/lib/validacoesDocumento";
import type { CriarClientePayload } from "@/shared/types/clientes";

export type CampoValidacaoCliente =
  | "nome"
  | "cpfCnpj"
  | "cidade"
  | "endereco"
  | "telefone"
  | "email";

export interface FalhaValidacaoCliente {
  campo: CampoValidacaoCliente;
  mensagem: string;
}

export interface EntradaValidacaoCliente {
  nome: string;
  cpfCnpj: string;
  cidade?: string;
  endereco?: string;
  telefone?: string;
  email?: string;
  dadosContrato?: string;
}

export type ResultadoValidacaoCliente =
  | { ok: true; dados: CriarClientePayload }
  | { ok: false; falha: FalhaValidacaoCliente };

export const LIMITES_CLIENTE = {
  nome: 200,
  cidade: 100,
  endereco: 255,
  telefone: 30,
  email: 200,
} as const;

export const MENSAGENS_VALIDACAO_CLIENTE = {
  nomeObrigatorio: "Informe o nome completo ou razão social do cliente.",
  nomeMuitoLongo: `O nome do cliente não pode exceder ${LIMITES_CLIENTE.nome} caracteres.`,
  cpfCnpjObrigatorio: "Informe o CPF ou CNPJ do cliente.",
  cpfCnpjInvalido: "CPF ou CNPJ inválido. Verifique os dígitos informados.",
  cidadeMuitoLonga: `A cidade não pode exceder ${LIMITES_CLIENTE.cidade} caracteres.`,
  enderecoMuitoLongo: `O endereço não pode exceder ${LIMITES_CLIENTE.endereco} caracteres.`,
  telefoneMuitoLongo: `O telefone não pode exceder ${LIMITES_CLIENTE.telefone} caracteres.`,
  emailMuitoLongo: `O e-mail não pode exceder ${LIMITES_CLIENTE.email} caracteres.`,
  emailInvalido: "Informe um endereço de e-mail válido.",
} as const;

const REGEX_EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validarFormularioCliente(
  entrada: EntradaValidacaoCliente
): ResultadoValidacaoCliente {
  const nome = entrada.nome.trim();
  if (!nome) {
    return {
      ok: false,
      falha: { campo: "nome", mensagem: MENSAGENS_VALIDACAO_CLIENTE.nomeObrigatorio },
    };
  }
  if (nome.length > LIMITES_CLIENTE.nome) {
    return {
      ok: false,
      falha: { campo: "nome", mensagem: MENSAGENS_VALIDACAO_CLIENTE.nomeMuitoLongo },
    };
  }

  const cpfCnpjLimpo = limparDocumento(entrada.cpfCnpj);
  if (!cpfCnpjLimpo) {
    return {
      ok: false,
      falha: { campo: "cpfCnpj", mensagem: MENSAGENS_VALIDACAO_CLIENTE.cpfCnpjObrigatorio },
    };
  }
  if (!validarCpfCnpj(cpfCnpjLimpo)) {
    return {
      ok: false,
      falha: { campo: "cpfCnpj", mensagem: MENSAGENS_VALIDACAO_CLIENTE.cpfCnpjInvalido },
    };
  }

  const cidade = entrada.cidade?.trim() || null;
  if (cidade && cidade.length > LIMITES_CLIENTE.cidade) {
    return {
      ok: false,
      falha: { campo: "cidade", mensagem: MENSAGENS_VALIDACAO_CLIENTE.cidadeMuitoLonga },
    };
  }

  const endereco = entrada.endereco?.trim() || null;
  if (endereco && endereco.length > LIMITES_CLIENTE.endereco) {
    return {
      ok: false,
      falha: { campo: "endereco", mensagem: MENSAGENS_VALIDACAO_CLIENTE.enderecoMuitoLongo },
    };
  }

  const telefone = entrada.telefone?.trim() || null;
  if (telefone && telefone.length > LIMITES_CLIENTE.telefone) {
    return {
      ok: false,
      falha: { campo: "telefone", mensagem: MENSAGENS_VALIDACAO_CLIENTE.telefoneMuitoLongo },
    };
  }

  const email = entrada.email?.trim() || null;
  if (email) {
    if (email.length > LIMITES_CLIENTE.email) {
      return {
        ok: false,
        falha: { campo: "email", mensagem: MENSAGENS_VALIDACAO_CLIENTE.emailMuitoLongo },
      };
    }
    if (!REGEX_EMAIL_SIMPLES.test(email)) {
      return {
        ok: false,
        falha: { campo: "email", mensagem: MENSAGENS_VALIDACAO_CLIENTE.emailInvalido },
      };
    }
  }

  const dadosContrato = entrada.dadosContrato?.trim() || null;

  return {
    ok: true,
    dados: {
      nome,
      cpfCnpj: cpfCnpjLimpo,
      cidade,
      endereco,
      telefone,
      email,
      dadosContrato,
    },
  };
}
