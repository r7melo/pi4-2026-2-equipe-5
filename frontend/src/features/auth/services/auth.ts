import { instanteISOValido } from "@/shared/lib/datas/instantes";
import axios, { type AxiosRequestConfig } from "axios";
import { api, ApiErro } from "@/shared/api/api";
import type { NomePerfil, Usuario } from "@/shared/types/autorizacao";
import type { LoginResposta } from "../types/auth";
import { NOMES_PERFIS } from "@/shared/constants/perfis";

const PERFIS_PADRAO: Record<NomePerfil, { id: number; permissoes: string[] }> = {
  Administrador: { id: 1, permissoes: ["*"] },
  Engenharia: { id: 2, permissoes: ["obras:criar", "obras:mover", "programacoes:editar"] },
  Financeiro: { id: 3, permissoes: ["financeiro:visualizar", "relatorios:visualizar"] },
  InstaladorCampo: { id: 4, permissoes: ["obras:visualizar", "materiais:confirmar"] },
};

function validarPerfil(perfil: unknown): NomePerfil {
  if (!NOMES_PERFIS.some(nome => nome === perfil)) {
    throw new ApiErro(502, "PERFIL_INVALIDO", "O servidor retornou um perfil de acesso inválido.");
  }
  return perfil as NomePerfil;
}

export function mapearRespostaParaUsuario(dados: LoginResposta["usuario"]): Usuario {
  const nomePerfil = validarPerfil(dados.perfil);
  const configPerfil = PERFIS_PADRAO[nomePerfil];

  return {
    id: dados.id,
    nome: dados.nome,
    email: dados.email,
    perfil: {
      id: configPerfil.id,
      nomePerfil: nomePerfil,
      permissoes: configPerfil.permissoes,
    },
  };
}

// Autenticação HTTP (RF-01 / CT-01)
export async function fazerLogin(email: string, senha: string): Promise<LoginResposta> {
  try {
    const { data } = await api.post<LoginResposta>("/auth/login", { email, senha });
    if (!instanteISOValido(data.expiresAt)) throw new ApiErro(502, "EXPIRACAO_INVALIDA", "O servidor retornou uma expiração de sessão inválida.");
    return data;
  } catch (error) {
    if (error instanceof ApiErro) throw error;
    if (axios.isAxiosError(error) && error.response) {
      const status = error.response.status;
      const erroData = error.response.data as { error?: { code?: string; message?: string } } | undefined;
      const codigo = erroData?.error?.code || "";

      if (status === 401 || codigo === "INVALID_CREDENTIALS") {
        throw new ApiErro(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos");
      }
      if (status === 423 || codigo === "ACCOUNT_LOCKED") {
        throw new ApiErro(423, "ACCOUNT_LOCKED", "Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.");
      }
      throw new ApiErro(
        status,
        codigo || "ERRO_LOGIN",
        erroData?.error?.message || "Erro ao efetuar login. Tente novamente."
      );
    }
    throw new Error("Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.", { cause: error });
  }
}

export async function buscarUsuarioLogado(config?: AxiosRequestConfig): Promise<Usuario | null> {
  const { data } = await api.get<Usuario | null>("/auth/me", config);
  if (data === null) return null;
  validarPerfil(data.perfil.nomePerfil);
  return data;
}

export async function fazerLogout(): Promise<void> {
  try {
    await api.post("/auth/logout");
  } catch {
    // Silencia falha de rede para não impedir a saída do usuário na UI
  }
}
