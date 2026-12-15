import { describe, expect, it } from 'vitest';
import type { GanttStatic } from 'dhtmlx-gantt';
import { configurarTemplatesGantt } from './ganttTemplates';

describe('pós-obra nos templates do Gantt', () => {
  it.each([
    ['Assistencia', 'Assistência', 'gantt-material-assistencia'],
    ['AssistenciaConcluida', 'Assistência Concluída', 'gantt-material-pronto'],
    [null, 'Concluído', 'gantt-material-pronto'],
  ] as const)('exibe %s sem alterar o status Concluido da API', (subStatusPosObra, rotulo, classe) => {
    const gantt = { templates: {} } as GanttStatic;
    configurarTemplatesGantt(gantt);
    const tarefa = { id: 1, statusObra: 'Concluido', subStatusPosObra, text: 'Cliente', pessoasFaltantes: 0 };
    const inicio = new Date(2026, 11, 14), fim = new Date(2026, 11, 16);
    expect(gantt.templates.task_class(inicio, fim, tarefa)).toBe(classe);
    const tooltip = gantt.templates.tooltip_text(inicio, fim, tarefa);
    expect(tooltip).toContain(`>${rotulo}</span>`);
    if (subStatusPosObra) expect(tooltip).not.toContain('>Concluído</span>');
    expect(tarefa.statusObra).toBe('Concluido');
  });
});
