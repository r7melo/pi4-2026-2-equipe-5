import type { GanttStatic, Task } from 'dhtmlx-gantt';
import { ehLinhaProjeto } from '../types/gantt';

function mesmoValor(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  return Object.is(a, b);
}

export function criarAtualizacaoParcialGantt(gantt: GanttStatic) {
  let camposAnteriores: Map<string, string[]> | undefined;
  const registrar = (dados: Task[]) => {
    camposAnteriores = new Map(dados.map(t => [String(t.id), Object.keys(t)]));
  };
  const tentarAtualizar = (dados: Task[], renderizar: boolean): boolean => {
    // A atualização localizada preserva os vínculos do fornecedor; estrutura e lotes grandes seguem pelo parse.
    const root = gantt.config.root_id ?? 0;
    if (!camposAnteriores || gantt.getTaskCount() !== dados.length || dados.some(t =>
      ehLinhaProjeto(t) || (t.type != null && t.type !== 'task') || t.open !== undefined ||
      typeof t.duration !== 'number' || !Number.isFinite(t.duration) ||
      (t.parent != null && String(t.parent) !== String(root)))) return false;
    const filhos = gantt.getChildren(root);
    if (filhos.length !== dados.length || filhos.some((id, i) => String(id) !== String(dados[i].id))) return false;

    const alteradas: { dados: Task; atual: Task; remover: string[] }[] = [];
    let datasMudaram = false;
    for (const dadosTarefa of dados) {
      const atual = gantt.getTask(dadosTarefa.id);
      if (ehLinhaProjeto(atual)) return false;
      const chaves = Object.keys(dadosTarefa);
      const valorIgual = (chave: string) => {
        if (mesmoValor(atual[chave], dadosTarefa[chave])) return true;
        // O parse normaliza duration pelo calendário nativo; dias úteis seguem nos campos de domínio.
        return chave === 'duration' && dadosTarefa.start_date instanceof Date && dadosTarefa.end_date instanceof Date &&
          mesmoValor(atual.duration, gantt.calculateDuration({ start_date: dadosTarefa.start_date, end_date: dadosTarefa.end_date, task: dadosTarefa }));
      };
      const anteriores = camposAnteriores.get(String(dadosTarefa.id)) ?? [];
      const remover = anteriores.filter(k => !Object.hasOwn(dadosTarefa, k));
      if (remover.some(k => ['parent', 'type', 'duration'].includes(k))) return false;
      if (remover.length || chaves.length !== anteriores.length) camposAnteriores.set(String(dadosTarefa.id), chaves);
      if (remover.length || chaves.some(k => !valorIgual(k))) {
        datasMudaram ||= !mesmoValor(atual.start_date, dadosTarefa.start_date) || !mesmoValor(atual.end_date, dadosTarefa.end_date);
        alteradas.push({ dados: dadosTarefa, atual, remover });
        if (alteradas.length > 64) return false;
      }
    }
    if (alteradas.length) {
      gantt.batchUpdate(() => {
        for (const { dados: novos, atual, remover } of alteradas) {
          for (const chave of remover) delete atual[chave];
          for (const chave of Object.keys(novos)) {
            const valor: unknown = novos[chave];
            atual[chave] = Array.isArray(valor) ? [...(valor as unknown[])] : valor;
          }
          gantt.updateTask(novos.id);
        }
      }, true); // O desenho fica para a régua final ou para as linhas alteradas.
    }
    // refreshTask não recompõe a régua automática após um batch sem desenho.
    const recalcularRegua = datasMudaram && (!gantt.config.start_date || !gantt.config.end_date);
    if (renderizar || recalcularRegua) gantt.render();
    else for (const { dados: novos } of alteradas) gantt.refreshTask(novos.id);
    return true;
  };
  return { registrar, tentarAtualizar };
}
