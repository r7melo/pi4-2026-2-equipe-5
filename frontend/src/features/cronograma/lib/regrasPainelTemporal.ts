import type { Programacao } from "@/shared/types/programacoes";
import type { AlteracaoEquipeTemporal, DisponibilidadeInstalador, IntegranteTemporal } from "@/shared/types/equipeTemporal";
import { diasComFaltaCobertura, resumirEquipe } from "@/shared/lib/equipeTemporal";
import { dataCivilValida, diasUteisCivis, periodoCivilValido } from "@/shared/lib/datas/civil";
import { formatarDataBR } from "@/shared/lib/datas/br";

type ResultadoAlteracao = { ok: true; alteracao: AlteracaoEquipeTemporal } | { ok: false; mensagem: string };

export function resumirPainelTemporal(p: Programacao) {
  const resumo = resumirEquipe(p.equipe, p.dataInicio, p.dataFim);
  return {
    resumo,
    diasFaltantes: diasComFaltaCobertura(p.equipe, p.dataInicio, p.dataFim),
    equipeCompleta: resumo.faltantes === 0 && resumo.minima >= p.equipe.pessoasPrevistas,
  };
}

export function situacaoParticipacao(i: IntegranteTemporal, hojeCivil: string) {
  return { iniciada: hojeCivil >= i.dataEntrada, encerrada: i.dataSaida < hojeCivil };
}

export function periodoParticipacaoValido(p: Programacao, entrada: string, saida: string): boolean {
  return periodoCivilValido(entrada, saida) && entrada >= p.dataInicio && saida <= p.dataFim && diasUteisCivis(entrada, saida) > 0;
}

export function prepararPessoasPrevistas(valor: string): ResultadoAlteracao {
  const pessoasPrevistas = Number(valor);
  return Number.isSafeInteger(pessoasPrevistas) && pessoasPrevistas > 0
    ? { ok: true, alteracao: { tipo: "previstas", pessoasPrevistas } }
    : { ok: false, mensagem: "Informe uma quantidade inteira de pessoas maior que zero." };
}

export function prepararParticipacao({
  programacao: p, entrada, saida, usuarioId, edicao, disponibilidade, consultaConfirmada,
}: {
  programacao: Programacao; entrada: string; saida: string; usuarioId: string;
  edicao: IntegranteTemporal | null; disponibilidade?: readonly DisponibilidadeInstalador[];
  consultaConfirmada: boolean;
}): ResultadoAlteracao {
  if (!periodoParticipacaoValido(p, entrada, saida)) {
    return { ok: false, mensagem: `Informe Entrada e Saída válidas (dd/mm/aaaa), com ao menos um dia útil entre ${formatarDataBR(p.dataInicio)} e ${formatarDataBR(p.dataFim)}.` };
  }
  if (edicao) {
    if (!p.equipe.integrantes.some(i => i.usuarioId === edicao.usuarioId)) {
      return { ok: false, mensagem: "Integrante não encontrado nesta programação." };
    }
    return { ok: true, alteracao: { tipo: "datas", usuarioId: edicao.usuarioId, dataEntrada: entrada, dataSaida: saida } };
  }
  const id = Number(usuarioId);
  const instalador = disponibilidade?.find(i => i.usuarioId === id);
  if (!consultaConfirmada || !Number.isSafeInteger(id) || id <= 0 || !instalador || instalador.ocupado || p.equipe.integrantes.some(i => i.usuarioId === id)) {
    return { ok: false, mensagem: "Consulte a disponibilidade e escolha um instalador livre." };
  }
  return { ok: true, alteracao: { tipo: "incluir", usuarioId: id, dataEntrada: entrada, dataSaida: saida } };
}

export function prepararRemocao(i: IntegranteTemporal, saida: string, hojeCivil: string): ResultadoAlteracao {
  if (saida && (!dataCivilValida(saida) || saida < i.dataEntrada || saida > i.dataSaida)) {
    return { ok: false, mensagem: `Informe uma saída entre ${formatarDataBR(i.dataEntrada)} e ${formatarDataBR(i.dataSaida)}.` };
  }
  if (situacaoParticipacao(i, hojeCivil).iniciada && !saida) {
    return { ok: false, mensagem: "Informe a saída para preservar os dias trabalhados." };
  }
  return { ok: true, alteracao: { tipo: "remover", usuarioId: i.usuarioId, dataSaida: saida || undefined } };
}
