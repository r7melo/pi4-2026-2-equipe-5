import type { Programacao } from "@/shared/types/programacoes";
import type { AvisoConflitoAgenda } from "@/shared/types/equipeTemporal";
import { formatarDataBR } from "@/shared/lib/datas/br";

export interface ResumoObraConflito {
  readonly nome?: string;
  readonly status?: string;
}

export interface ConflitoAgenda {
  readonly programacaoId: number;
  readonly obraId: number;
  readonly obraNome: string;
  readonly outraProgramacaoId: number;
  readonly outraObraId: number;
  readonly outraObraNome: string;
  readonly usuarioId: number;
  readonly usuarioNome: string;
  readonly dataInicio: string;
  readonly dataFim: string;
}

export interface ObraComConflito {
  readonly programacaoId: number;
  readonly obraId: number;
  readonly obraNome: string;
  readonly dataInicio: string;
  readonly resumo: string;
  readonly conflitos: readonly ConflitoAgenda[];
}

export interface MapaConflitosCronograma {
  readonly todos: readonly ConflitoAgenda[];
  readonly porProgramacao: ReadonlyMap<number, readonly ConflitoAgenda[]>;
  readonly porIntegranteNaProgramacao: ReadonlyMap<string, readonly ConflitoAgenda[]>;
  readonly obrasComConflito: readonly ObraComConflito[];
}

function intervaloCurto(inicio: string, fim: string): string {
  const deBR = formatarDataBR(inicio);
  const ateBR = formatarDataBR(fim);
  if (inicio.slice(0, 4) !== fim.slice(0, 4)) {
    return `${deBR}–${ateBR}`;
  }
  const de = deBR && deBR !== "—" ? deBR.slice(0, 5) : inicio;
  const ate = ateBR && ateBR !== "—" ? ateBR.slice(0, 5) : fim;
  return de === ate ? de : `${de}–${ate}`;
}

export function chaveIntegranteProgramacao(programacaoId: number, usuarioId: number): string {
  return `${programacaoId}:${usuarioId}`;
}

export function formatarResumoConflito(conflitos: readonly ConflitoAgenda[]): string {
  if (!conflitos.length) return "";
  return conflitos
    .map(
      (c) =>
        `Sobreposição com ${c.outraObraNome} (${intervaloCurto(c.dataInicio, c.dataFim)} · ${c.usuarioNome})`,
    )
    .join("; ");
}

export function formatarConflitoIntegrante(conflitos: readonly ConflitoAgenda[]): string {
  if (!conflitos.length) return "";
  return conflitos
    .map((c) => `${c.outraObraNome} (${intervaloCurto(c.dataInicio, c.dataFim)})`)
    .join("; ");
}

export function formatarOcupacoesInstalador(
  ocupacoes: readonly { obraId: number; dataInicio: string; dataFim: string }[],
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>,
): string {
  if (!ocupacoes.length) return "";
  return ocupacoes
    .map((o) => {
      const periodo = intervaloCurto(o.dataInicio, o.dataFim);
      const nome = obrasPorId?.get(o.obraId)?.nome?.trim();
      return nome ? `${nome} (${periodo})` : periodo;
    })
    .join(" · ");
}

export function formatarAvisosConflitoApi(
  avisos: readonly AvisoConflitoAgenda[],
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>,
): string {
  if (!avisos.length) return "";
  return avisos
    .map((a) => {
      const periodo = intervaloCurto(a.dataInicio, a.dataFim);
      const obra =
        a.obraConflitanteNome?.trim() ||
        obrasPorId?.get(a.obraConflitanteId)?.nome?.trim();
      return obra ? `${a.nome} — ${obra} (${periodo})` : `${a.nome} (${periodo})`;
    })
    .join("; ");
}

/**
 * Detecta sobreposições inclusivas de instaladores entre programações distintas e ativas.
 * Obras com status "Concluido" são ignoradas (alinhado a reserva_agenda = false).
 */
export function detectarConflitosProgramacoes(
  programacoes: readonly Programacao[],
  obrasPorId?: ReadonlyMap<number, ResumoObraConflito>,
): MapaConflitosCronograma {
  const ativas = programacoes.filter((p) => obrasPorId?.get(p.obraId)?.status !== "Concluido");

  const todos: ConflitoAgenda[] = [];
  const porProgramacao = new Map<number, ConflitoAgenda[]>();
  const porIntegranteNaProgramacao = new Map<string, ConflitoAgenda[]>();
  const dataInicioPorProgramacao = new Map<number, string>();

  const nomeObra = (obraId: number) => obrasPorId?.get(obraId)?.nome?.trim() || `Obra ${obraId}`;

  const registrar = (item: ConflitoAgenda, inicioProg: string) => {
    todos.push(item);
    dataInicioPorProgramacao.set(item.programacaoId, inicioProg);
    const listaProg = porProgramacao.get(item.programacaoId);
    if (listaProg) listaProg.push(item);
    else porProgramacao.set(item.programacaoId, [item]);

    const chave = chaveIntegranteProgramacao(item.programacaoId, item.usuarioId);
    const listaInt = porIntegranteNaProgramacao.get(chave);
    if (listaInt) listaInt.push(item);
    else porIntegranteNaProgramacao.set(chave, [item]);
  };

  interface VinculoAtivo {
    programacaoId: number;
    obraId: number;
    programacaoInicio: string;
    usuarioId: number;
    usuarioNome: string;
    dataEntrada: string;
    dataSaida: string;
  }

  const porUsuario = new Map<number, VinculoAtivo[]>();
  for (const p of ativas) {
    for (const integrante of p.equipe?.integrantes ?? []) {
      const lista = porUsuario.get(integrante.usuarioId);
      const vinculo: VinculoAtivo = {
        programacaoId: p.id,
        obraId: p.obraId,
        programacaoInicio: p.dataInicio,
        usuarioId: integrante.usuarioId,
        usuarioNome: integrante.nome,
        dataEntrada: integrante.dataEntrada,
        dataSaida: integrante.dataSaida,
      };
      if (lista) lista.push(vinculo);
      else porUsuario.set(integrante.usuarioId, [vinculo]);
    }
  }

  for (const vinculos of porUsuario.values()) {
    if (vinculos.length < 2) continue;
    vinculos.sort(
      (a, b) => a.dataEntrada.localeCompare(b.dataEntrada) || a.programacaoId - b.programacaoId,
    );

    for (let i = 0; i < vinculos.length; i += 1) {
      const a = vinculos[i];
      for (let j = i + 1; j < vinculos.length; j += 1) {
        const b = vinculos[j];
        if (b.dataEntrada > a.dataSaida) break;
        if (a.programacaoId === b.programacaoId) continue;

        const inicio = b.dataEntrada;
        const fim = a.dataSaida < b.dataSaida ? a.dataSaida : b.dataSaida;
        const nomeA = nomeObra(a.obraId);
        const nomeB = nomeObra(b.obraId);

        registrar(
          {
            programacaoId: a.programacaoId,
            obraId: a.obraId,
            obraNome: nomeA,
            outraProgramacaoId: b.programacaoId,
            outraObraId: b.obraId,
            outraObraNome: nomeB,
            usuarioId: a.usuarioId,
            usuarioNome: a.usuarioNome,
            dataInicio: inicio,
            dataFim: fim,
          },
          a.programacaoInicio,
        );
        registrar(
          {
            programacaoId: b.programacaoId,
            obraId: b.obraId,
            obraNome: nomeB,
            outraProgramacaoId: a.programacaoId,
            outraObraId: a.obraId,
            outraObraNome: nomeA,
            usuarioId: b.usuarioId,
            usuarioNome: b.usuarioNome,
            dataInicio: inicio,
            dataFim: fim,
          },
          b.programacaoInicio,
        );
      }
    }
  }

  const obrasComConflito: ObraComConflito[] = [];
  for (const [programacaoId, lista] of porProgramacao.entries()) {
    const primeira = lista[0];
    obrasComConflito.push({
      programacaoId,
      obraId: primeira.obraId,
      obraNome: primeira.obraNome,
      dataInicio: dataInicioPorProgramacao.get(programacaoId) ?? primeira.dataInicio,
      resumo: formatarResumoConflito(lista),
      conflitos: lista,
    });
  }

  return {
    todos,
    porProgramacao,
    porIntegranteNaProgramacao,
    obrasComConflito,
  };
}
