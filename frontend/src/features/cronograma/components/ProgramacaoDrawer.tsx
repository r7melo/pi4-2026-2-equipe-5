import type { ReactNode } from 'react';
import { formatarDataBR } from '@/shared/lib/datas/br';
import { diasUteisCivis } from '@/shared/lib/datas/civil';
import { Drawer } from '@/shared/components/ui/Drawer';
import type { Programacao } from '@/shared/types/programacoes';
import type { MapaConflitosCronograma, ResumoObraConflito } from '@/shared/lib/conflitosCronograma';
import type { ObraGanttResumo, HomologacaoGanttResumo } from '../types/visaoCronograma';
import type { FaseReagendamento } from '../types/gavetaGantt';
import { PainelEquipeTemporal } from './PainelEquipeTemporal';
import { FormularioReagendamento } from './drawer/FormularioReagendamento';
import { PainelProntidao } from './drawer/PainelProntidao';
import { etapaObraCronograma } from '../lib/etapaObra';

export function ProgramacaoDrawer({ programacao, programacoes, obrasPorId, obra, homologacao, onClose, canEdit, podeEditar, onReagendar, bloqueado, fase, aviso, renderizarAcoesObra, mapaConflitos }: {
  programacao: Programacao; programacoes: Programacao[]; obrasPorId?: ReadonlyMap<number, ResumoObraConflito>; obra?: ObraGanttResumo; homologacao?: HomologacaoGanttResumo;
  onClose: () => void; canEdit: boolean; podeEditar: () => boolean;
  onReagendar: (id: number, inicio: string, assinaturaRevisada?: string) => Promise<boolean | null>; bloqueado: boolean; fase: FaseReagendamento; aviso: string | null;
  renderizarAcoesObra?: (id: number) => ReactNode;
  mapaConflitos?: MapaConflitosCronograma;
}) {
  const nomeCliente = obra?.clienteNome || 'Obra sem cliente';
  const diasUteis = diasUteisCivis(programacao.dataInicio, programacao.dataFim);

  return (
    <Drawer
      isOpen
      onClose={onClose}
      ariaLabel={`Programação de ${nomeCliente}`}
      tamanho="lg"
      acoesHeader={renderizarAcoesObra?.(programacao.obraId)}
      headerCustomizado={
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-foreground truncate">{nomeCliente}</h2>
            {obra?.categoria && (
              <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground shrink-0">
                {obra.categoria}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">Programação da instalação</p>
        </div>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-border-subtle">
        <section className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Período e reagendamento
            </h3>
            <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
              {diasUteis} {diasUteis === 1 ? 'dia útil' : 'dias úteis'}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[11px] text-muted-foreground">Início da programação</dt>
              <dd className="font-semibold text-foreground tabular-nums mt-0.5">
                {formatarDataBR(programacao.dataInicio)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Término da programação</dt>
              <dd className="font-semibold text-foreground tabular-nums mt-0.5">
                {formatarDataBR(programacao.dataFim)}
              </dd>
            </div>
          </dl>

          <FormularioReagendamento
            programacoes={programacoes}
            obrasPorId={obrasPorId}
            tarefaId={programacao.id}
            dataInicio={programacao.dataInicio}
            canEdit={canEdit}
            podeEditar={podeEditar}
            onReagendar={onReagendar}
            reagendamentoBloqueado={bloqueado}
            reagendamentoFase={fase}
            avisoReagendamento={aviso}
          />
        </section>

        <div className="p-5">
          <PainelEquipeTemporal
            key={programacao.id}
            programacao={programacao}
            programacoes={programacoes}
            obrasPorId={obrasPorId}
            mapaConflitosPreparado={mapaConflitos}
            canEdit={canEdit}
            podeEditar={podeEditar}
          />
        </div>

        <div className="p-5">
          <PainelProntidao
            materialStatus={etapaObraCronograma(obra)}
            parecerHomologacao={homologacao?.parecerAcesso}
            registroTecnico={homologacao?.artTrt}
            prazoVistoria={homologacao?.prazoVistoria}
          />
        </div>
      </div>
    </Drawer>
  );
}
