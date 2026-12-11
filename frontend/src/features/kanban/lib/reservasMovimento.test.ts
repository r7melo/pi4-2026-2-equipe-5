import { expect, it } from 'vitest';
import { MovimentoJaPendente, reservarMovimento } from './reservasMovimento';
it('reserva cobre todas as entradas até settlement e libera somente o próprio token', () => {
 const liberarA = reservarMovimento(1, 100);
 expect(() => reservarMovimento(1,100)).toThrow(MovimentoJaPendente);
 const liberarOutra = reservarMovimento(1,200);liberarOutra();
 const liberarSessaoNova = reservarMovimento(2,100);liberarSessaoNova();
 liberarA();
 const liberarB=reservarMovimento(1,100);
 liberarA();
 expect(() => reservarMovimento(1,100)).toThrow(MovimentoJaPendente);
 liberarB();
 const liberarC=reservarMovimento(1,100);liberarC();
});
