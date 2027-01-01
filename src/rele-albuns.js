// Relê no Drive, aos poucos, as pastas dos álbuns com busca que ninguém abriu na
// última hora. Sem visita a lista não se renova, e o resto depende dela: a foto
// nova entrar na busca (src/disparo.js), a que sumiu gerar o aviso
// (src/sumiram.js), o cartão do evento mostrar a contagem certa.
//
// Até a 6.36.2 quem fazia isso, de carona e sem estar escrito em lugar nenhum, era o
// indexador de rostos: em laço, ele pedia todas as páginas do álbum a cada 10 min.

import { RELE_ALBUM_S, RELE_POR_PASSADA } from './config.js';
import { alvoDaGaleria, listaPasta, normalizaOcultas, planoPago, politicaDaGaleria, registraResumo, semOcultas } from './drive.js';
import { opcoesDaLista } from './sumiram.js';

/**
 * @param {import('./utils.js').Env} env
 * @param {any[]} eventos
 * @param {number} [agora]
 * @returns {Promise<number>} quantas pastas foram relidas
 */
export async function releAlbunsParados(env, eventos, agora = Date.now()) {
  const db = env.CONSENT_DB;
  // No plano gratuito são 50 subrequisições por execução, e o cron já gasta as dele.
  if (!db || !planoPago(env)) return 0;
  /** @type {{ idade: number, rele: () => Promise<void> }[]} */
  const paradas = [];
  for (const e of Array.isArray(eventos) ? eventos : []) {
    if (!e || (e.buscaRosto !== true && e.buscaTexto !== true)) continue;
    const { auto, periodo } = politicaDaGaleria(e);
    // Lista congelada é moderação: só o "Atualizar agora" do dono a muda.
    if (!auto) continue;
    const alvo = await alvoDaGaleria(env, e);
    if (alvo.kind !== 'ok') continue;
    const r = await db.prepare('SELECT chave, em FROM galeria_snapshot WHERE slug = ?').bind(e.slug).all();
    const lidaEm = new Map((r.results || []).map(l => [String(l.chave), Date.parse(String(l.em))]));
    const pastas = alvo.caps ? alvo.caps.caps.map(c => ({ id: c.id, resourceKey: c.rk, capitulo: c })) : [{ ...alvo.raiz, capitulo: null }];
    for (const { id, resourceKey, capitulo } of pastas) {
      const idade = agora - (lidaEm.get(id) || 0);
      if (idade < Math.max(RELE_ALBUM_S, periodo) * 1000) continue;
      paradas.push({
        idade,
        rele: async () => {
          const lista = await listaPasta(env, { id, resourceKey }, { ...opcoesDaLista(e, alvo.maxChamadas, capitulo), atualizar: true });
          if (capitulo) await registraResumo(alvo.raiz.id, id, semOcultas(lista, normalizaOcultas(e.fotosOcultas)), env);
        },
      });
    }
  }
  const lote = paradas.sort((a, b) => b.idade - a.idade).slice(0, RELE_POR_PASSADA);
  const fim = await Promise.allSettled(lote.map(p => p.rele()));
  for (const f of fim) if (f.status === 'rejected') console.error('galeria: a releitura de um álbum parado falhou', f.reason);
  return fim.filter(f => f.status === 'fulfilled').length;
}
