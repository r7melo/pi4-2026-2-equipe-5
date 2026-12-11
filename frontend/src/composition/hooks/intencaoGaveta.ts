/** Uma intenção recente, sem acumular uma fila ao atravessar os cards. */
export function criarIntencaoGaveta(criarLeituras: (id: number, desejada: () => boolean) => Array<() => Promise<void>>, vigente: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let versao = 0, alvo: number | null = null, ocupado = false, destruido = false;
  let pedido: { id: number; versao: number } | undefined;

  async function drenar() {
    if (ocupado) return;
    ocupado = true;
    try {
      while (pedido) {
        if (destruido || !vigente()) break;
        const atual = pedido;
        pedido = undefined;
        const leituras = criarLeituras(atual.id, () => !destruido && atual.versao === versao && vigente());
        for (let i = 0; i < leituras.length; i += 2) {
          if (destruido || atual.versao !== versao || !vigente()) break;
          // Duas leituras por vez; a abertura normal pode compartilhar as mesmas promises.
          // oxlint-disable-next-line no-await-in-loop -- o próximo par depende do término deste e da intenção ainda vigente
          await Promise.allSettled(leituras.slice(i, i + 2).map(ler => ler()));
        }
      }
    } finally { ocupado = false; }
  }

  function solicitar(id: number | null, imediata = false) {
    if (destruido || id === alvo && (!imediata || !timer)) return;
    clearTimeout(timer); timer = undefined; pedido = undefined; versao++;
    alvo = id;
    if (!id || !Number.isSafeInteger(id) || id <= 0 || !vigente()) return;
    const atual = { id, versao };
    const iniciar = () => {
      timer = undefined;
      if (destruido || atual.versao !== versao || !vigente()) return;
      pedido = atual; void drenar();
    };
    if (imediata) iniciar(); else timer = setTimeout(iniciar, 120);
  }

  return {
    solicitar,
    destruir() { destruido = true; versao++; pedido = undefined; clearTimeout(timer); },
  };
}
