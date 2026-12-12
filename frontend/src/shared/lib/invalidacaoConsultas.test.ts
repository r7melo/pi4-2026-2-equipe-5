import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { invalidarConsultasMateriais } from './invalidacaoMateriais';
import { invalidarConsultasObras } from './invalidacaoObras';
describe.each([{ chave: 'materiais', invalidar: invalidarConsultasMateriais }, { chave: 'obras', invalidar: invalidarConsultasObras }])('invalidacao de $chave', ({ chave, invalidar }) => {

it('cancela primeiros GETs em invalidações sucessivas e não publica respostas antigas', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = [chave, 1, 1];
  const respostas: Array<(valor: string[]) => void> = [];
  const publicados: unknown[] = [];
  const observer = new QueryObserver(client, { queryKey, queryFn: () => new Promise<string[]>(resolve => respostas.push(resolve)) });
  const sair = observer.subscribe(r => { if (r.data) publicados.push(r.data); });
  try {
    const primeira = invalidar(client);
    await vi.waitFor(() => expect(respostas).toHaveLength(2));
    const segunda = invalidar(client);
    await vi.waitFor(() => expect(respostas).toHaveLength(3));
    respostas[0](['antiga1']); respostas[1](['antiga2']); respostas[2](['atual']);
    await Promise.all([primeira, segunda]);
    expect(client.getQueryData(queryKey)).toEqual(['atual']);
    expect(publicados).not.toContainEqual(['antiga1']); expect(publicados).not.toContainEqual(['antiga2']);
  } finally { sair(); client.clear(); }
});

it('invalidação entre resolução e publicação cancela o sucesso obsoleto', async () => {
  const client = new QueryClient(); const queryKey = [chave, 1];
  const respostas: Array<(valor: string[]) => void> = [];
  const observer = new QueryObserver(client, { queryKey, queryFn: () => new Promise<string[]>(resolve => respostas.push(resolve)) });
  const publicados: unknown[] = []; const sair = observer.subscribe(r => { if (r.data) publicados.push(r.data); });
  try {
    respostas[0](['antiga']);
    const invalidacao = invalidar(client);
    await vi.waitFor(() => expect(respostas).toHaveLength(2));
    respostas[1](['atual']); await invalidacao;
    expect(client.getQueryData(queryKey)).toEqual(['atual']); expect(publicados).not.toContainEqual(['antiga']);
  } finally { sair(); client.clear(); }
});

});
