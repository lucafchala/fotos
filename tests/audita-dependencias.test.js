// O gate de dependências do CI (scripts/audita-dependencias.mjs): o que vai ao
// ar reprova sempre; ferramenta de dev só reprova quando há conserto publicado.
import process from 'node:process';
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { advisoriesDoRelatorio, decide, ADIADOS } from '../scripts/audita-dependencias.mjs';

/** Relatório no formato do `npm audit --json` (v7+). */
function relatorio(/** @type {{ nome: string, ghsa: string, sev: string }[]} */ itens) {
  /** @type {Record<string, any>} */
  const vulnerabilities = {};
  for (const { nome, ghsa, sev } of itens) {
    vulnerabilities[nome] = {
      name: nome, severity: sev, isDirect: false, fixAvailable: true,
      via: [{ source: 1, name: nome, title: `falha em ${nome}`, url: `https://github.com/advisories/${ghsa}`, severity: sev, range: '<=1.0.0' }],
    };
    // Quem puxa o pacote aparece com `via` em texto: não é um advisory novo.
    vulnerabilities[`pai-de-${nome}`] = { name: `pai-de-${nome}`, severity: sev, via: [nome] };
  }
  return { vulnerabilities };
}

const PICO = { nome: 'picomatch', ghsa: 'GHSA-fc5q-39xc-vjpf', sev: 'high' };
const vazio = { vulnerabilities: {} };

describe('gate de dependências', () => {
  it('lê um advisory por GHSA e pacote, sem contar quem só puxa o pacote', () => {
    const ads = advisoriesDoRelatorio(relatorio([PICO]));
    expect(ads).toEqual([{ ghsa: 'GHSA-fc5q-39xc-vjpf', pacote: 'picomatch', severidade: 'high', titulo: 'falha em picomatch', faixa: '<=1.0.0' }]);
  });

  it('ferramenta de dev, alto, sem conserto publicado: aviso, não reprova', () => {
    const r = decide({ prod: vazio, todos: relatorio([PICO]), temConserto: () => false });
    expect(r.reprova).toEqual([]);
    expect(r.avisos.map((a) => a.pacote)).toEqual(['picomatch']);
  });

  it('o mesmo aviso reprova sozinho quando o conserto sai', () => {
    const r = decide({ prod: vazio, todos: relatorio([PICO]), temConserto: () => true });
    expect(r.reprova.map((a) => a.motivo)).toEqual(['tem versão corrigida: atualize']);
  });

  it('ferramenta de dev abaixo de alto não reprova nem avisa', () => {
    const r = decide({ prod: vazio, todos: relatorio([{ nome: 'x', ghsa: 'GHSA-aaaa-bbbb-cccc', sev: 'moderate' }]), temConserto: () => true });
    expect(r).toEqual({ reprova: [], avisos: [] });
  });

  it('o que vai ao ar reprova a partir de moderado, com ou sem conserto', () => {
    const prod = relatorio([{ nome: 'lib', ghsa: 'GHSA-aaaa-bbbb-cccc', sev: 'moderate' }]);
    const r = decide({ prod, todos: prod, temConserto: () => false });
    expect(r.reprova.map((a) => `${a.pacote}: ${a.motivo}`)).toEqual(['lib: vai ao ar']);
    expect(r.avisos).toEqual([]);
  });

  it('severidade desconhecida conta como a pior', () => {
    const r = decide({ prod: vazio, todos: relatorio([{ nome: 'y', ghsa: 'GHSA-aaaa-bbbb-dddd', sev: 'estranha' }]), temConserto: () => true });
    expect(r.reprova).toHaveLength(1);
  });
});

describe('o que vai ao ar só importa o que está em dependencies', () => {
  // Um pacote em devDependencies que entrasse no site passaria pela régua mais branda do
  // gate. O Worker não importa nenhum; quem importa é src/navegador/, montado no build.
  /** @param {string} dir @returns {string[]} */
  const arquivos = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : p.endsWith('.js') ? [p] : [];
  });
  const RAIZ = new URL('../src', import.meta.url).pathname;
  const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  /** @type {{ f: string, alvo: string }[]} */
  const pacotes = [];
  for (const f of arquivos(RAIZ)) {
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) {
      const alvo = m[1] || m[2] || m[3];
      if (!/^(\.{1,2}\/|cloudflare:|node:)/.test(alvo)) pacotes.push({ f: f.slice(RAIZ.length), alvo });
    }
  }
  it('fora de src/navegador/, nenhum pacote do npm', () => {
    expect(pacotes.filter(p => !p.f.startsWith('/navegador/'))).toEqual([]);
  });
  it('em src/navegador/, só os de dependencies, com a versão exata, e todos em uso', () => {
    const usados = new Set(pacotes.map(p => p.alvo.split('/').slice(0, p.alvo[0] === '@' ? 2 : 1).join('/')));
    expect([...usados].sort()).toEqual(Object.keys(dependencies).sort());
    for (const [nome, versao] of Object.entries(dependencies)) expect(versao, nome).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('adiamento com prazo', () => {
  const CS = { nome: 'cross-spawn', ghsa: 'GHSA-ghv9-86vm-4v8m', sev: 'critical' };
  const lista = [{ ghsa: CS.ghsa, pacote: 'cross-spawn', ate: '2026-12-08', porque: 'teste' }];
  it('dentro do prazo: aviso, mesmo com conserto publicado', () => {
    const r = decide({ prod: vazio, todos: relatorio([CS]), temConserto: () => true, hoje: '2026-12-08', adiados: lista });
    expect(r.reprova).toEqual([]);
    expect(r.avisos.map((a) => a.motivo)).toEqual(['adiado até 2026-12-08: teste']);
  });
  it('passado o prazo, reprova sozinho', () => {
    const r = decide({ prod: vazio, todos: relatorio([CS]), temConserto: () => true, hoje: '2026-12-09', adiados: lista });
    expect(r.reprova.map((a) => a.pacote)).toEqual(['cross-spawn']);
  });
  it('não vale para o que vai ao ar', () => {
    const r = decide({ prod: relatorio([CS]), todos: relatorio([CS]), temConserto: () => true, hoje: '2026-12-01', adiados: lista });
    expect(r.reprova.map((a) => a.motivo)).toEqual(['vai ao ar']);
  });
  it('todo adiamento tem prazo de no máximo 30 dias a partir de hoje e um motivo', () => {
    const limite = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    for (const a of ADIADOS) {
      expect(a.ate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.ate <= limite).toBe(true);
      expect(a.porque.length).toBeGreaterThan(5);
    }
  });
});

describe('npm fora do ar', () => {
  // O script de verdade, com um `npm` falso no PATH.
  const roda = (/** @type {object} */ saida, /** @type {number} */ codigo) => {
    const dir = mkdtempSync(join(tmpdir(), 'npm-falso-'));
    try {
      writeFileSync(join(dir, 'npm'), `#!/bin/sh\ncat <<'FIM'\n${JSON.stringify(saida)}\nFIM\nexit ${codigo}\n`);
      chmodSync(join(dir, 'npm'), 0o755);
      return spawnSync(process.execPath, ['scripts/audita-dependencias.mjs'], {
        encoding: 'utf8', env: { PATH: `${dir}${delimiter}${process.env.PATH}` },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('reprova, em vez de ler o erro do npm como "nenhum aviso"', () => {
    const r = roda({ message: 'request failed', error: { summary: '', detail: '' } }, 1);
    expect(r.status).not.toBe(0);
    expect(r.stdout).not.toContain('Nenhum aviso');
  });

  it('um relatório limpo continua passando', () => {
    const r = roda(vazio, 0);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Nenhum aviso');
  });
});
