import { describe, expect, it } from 'vitest';
import { motivoRejeicaoKanban } from './motivoRejeicao';

describe('motivo da rejeição do movimento', () => {
  it('preserva a orientação enviada pela API', () => {
    const message = 'Transição MaterialComprado → Separado inválida. Permitidos: NoDeposito.';
    expect(motivoRejeicaoKanban({ response: { data: { error: { code: 'INVALID_STATUS_TRANSITION', message } } } })).toBe(message);
  });
  it.each([null, new Error('Network Error'), {}, { response: { data: null } },
    { response: { data: { error: { message: 42 } } } }, { response: { data: { error: { message: '  ' } } } }])('mantém a mensagem padrão sem motivo válido: %j', erro => expect(motivoRejeicaoKanban(erro)).toBeUndefined());
});
