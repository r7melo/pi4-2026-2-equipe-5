import { describe, expect, it } from 'vitest';
import { gzipSync, strFromU8, strToU8 } from 'fflate';
import { compactarCenario, descompactarCenario } from './persistenciaCenario';

describe('persistência compactada da demonstração', () => {
  it('preserva integralmente o acervo, inclusive Unicode e caracteres de controle', () => {
    const json = JSON.stringify(Array.from({ length: 10000 }, (_, id) => ({ id, nome: 'João — São José ☀️', descricao: 'linha\naspas " e barra \\' })));
    expect(descompactarCenario(compactarCenario(json))).toBe(json);
    expect(compactarCenario(json)).toBe(compactarCenario(json));
  });

  it('continua lendo o mesmo formato gzip gravado em nível 9', () => {
    const json = JSON.stringify({ status: 'Concluido', observacao: 'Assistência técnica' });
    const salvo = 'zl-demo-gzip-1:' + btoa(strFromU8(gzipSync(strToU8(json), { level: 9, mtime: 0 }), true));
    expect(descompactarCenario(salvo)).toBe(json);
  });

  it('mantém a rejeição de formato desconhecido e acervo corrompido', () => {
    expect(() => descompactarCenario('{}')).toThrow();
    expect(() => descompactarCenario('zl-demo-gzip-1:AAAA')).toThrow();
  });
});
