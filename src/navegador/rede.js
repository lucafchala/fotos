// A rede de quem está olhando. Cópia de redeLenta() de src/ui/subida.js, que vai à página
// como texto; tests/retro.test.js executa as duas.

/** Lenta, ou a pessoa pediu economia de dados (o Safari não diz nenhuma das duas). */
export function redeLenta() {
  const c = /** @type {any} */ (navigator).connection;
  return !!c && (!!c.saveData || /^((slow-)?2g|3g)$/.test(String(c.effectiveType || '')));
}
