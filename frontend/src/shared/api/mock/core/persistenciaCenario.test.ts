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

  it('preserva o formato compacto10k com bytes Latin-1 e Unicode do acervo', () => {
    const json = JSON.stringify({ texto: 'João — ☀️', bytes: Array.from({ length: 256 }, (_, n) => String.fromCharCode(n)).join('') });
    const salvo = compactarCenario(json);
    expect(salvo.startsWith('zl-demo-gzip-bin-1:')).toBe(true);
    expect(descompactarCenario(salvo)).toBe(json);
    expect(() => descompactarCenario('zl-demo-gzip-bin-1:inválido')).toThrow();
  });

  it('empacota envelopes grandes sem perder Unicode, controles ou bytes compactados', () => {
    const bytes = new Uint8Array(2_200_001);
    let semente = 731;
    for (let i = 0; i < bytes.length; i++) {
      semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
      bytes[i] = semente >>> 24;
    }
    const json = JSON.stringify({ texto: 'São José ☀️\n', dados: strFromU8(bytes, true) });
    const salvo = compactarCenario(json);
    expect(salvo.startsWith('zl-demo-gzip-u16-1:')).toBe(true);
    expect(descompactarCenario(salvo)).toBe(json);
    expect(salvo.length * 2).toBeLessThan(5 * 1024 * 1024);
    expect(() => descompactarCenario(salvo.slice(0, -1))).toThrow();
  });

  it.each(['NaN:x', '0:', '9007199254740991:x', '3:x'])('rejeita comprimento inválido no envelope denso: %s', corpo => {
    expect(() => descompactarCenario('zl-demo-gzip-u16-1:' + corpo)).toThrow();
  });
});
