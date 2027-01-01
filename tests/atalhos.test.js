// Aba "Atalhos" do painel (v6.4.0). O que estes testes prendem:
//  1. o álbum com domínio próprio tem o link de cada função para a turma
//     (os links diretos de docs/ALBUM.md) e para quem cuida, no domínio dele;
//  2. o evento só para aprovados tem a página da festa e as duas páginas de
//     aprovar; um projeto comum não ganha bloco de festa;
//  3. nenhum link do Drive é escrito na aba (a janela busca na hora, só para
//     o dono), e o título que veio do painel é escapado;
//  4. a aba está na nav, com a sua <section>, e os botões abrem as janelas.

import { aposAbertura } from './helpers/trechos.js';
import { describe, it, expect } from 'vitest';
import { atalhosHTML } from '../src/ui/painel-atalhos.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { DOMINIOS_DE_ALBUM } from '../src/config.js';

const [DOMINIO, { slug: ALBUM }] = Object.entries(DOMINIOS_DE_ALBUM)[0];
const BASE = `https://${DOMINIO}`;
const DRIVE = 'https://drive.google.com/drive/folders/PASTASECRETA00001';
const EVENTOS = [
  { id: 'a1', slug: ALBUM, title: 'Álbum', accessType: 'public', status: 'entregue', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTAALBUM000001', galeriaCapitulos: true, photos: [] },
  { id: 'f1', slug: 'festa-teste', title: 'Festa <b>teste</b>', accessType: 'aprovacao', albumPai: ALBUM, status: 'entregue', visible: true, driveUrl: DRIVE, photos: [] },
  { id: 'c1', slug: 'casamento', title: 'Casamento', accessType: 'public', status: 'entregue', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTACASAMENTO01', photos: [] },
];
const hrefs = html => [...html.matchAll(/<a href="([^"]+)"/g)].map(m => m[1]);

describe('atalhosHTML', () => {
  const html = atalhosHTML(EVENTOS);
  const links = hrefs(html);

  it('o álbum: cada função para a turma e para quem cuida, no domínio dele', () => {
    for (const caminho of ['/', '/#eventos', '/#enviar', '/#rosto', '/#sair-da-busca', '/#buscar', '/#avisar', '/#apoiar', '/numeros', '/ajuda', '/entrar']) {
      expect(links, caminho).toContain(BASE + caminho);
    }
    expect(links).toContain(`/galeria/${ALBUM}`);
    expect(html).toContain(`data-atalho="pastas" data-id="a1"`);
    expect(html).toContain(`data-atalho="qr" data-id="a1"`);
  });

  it('a festa: a página dela e as duas páginas de aprovar; o projeto comum não ganha bloco', () => {
    expect(links).toContain(`${BASE}/festa-teste`);
    expect(links).toContain('/acesso/festa-teste');
    expect(links).toContain(`${BASE}/acesso/festa-teste`);
    expect(html).toContain(`data-atalho="pastas" data-id="f1"`);
    expect(html).not.toContain(`data-atalho="qr" data-id="f1"`);
    expect(links.some(l => l.includes('casamento'))).toBe(false);
  });

  it('nenhum link do Drive na aba, e o título vindo do painel é escapado', () => {
    expect(html).not.toContain('drive.google.com');
    expect(html).toContain('Festa &lt;b&gt;teste&lt;/b&gt;');
    expect(html).not.toContain('<b>teste</b>');
  });

  it('o site e a operação: as páginas e as ferramentas', () => {
    for (const l of ['/', '/suporte', '/sobre', '/equipamentos', '/legal', '/privacidade', '/termos', '/api/healthz', 'https://status.lucafchala.com']) expect(links, l).toContain(l);
    // A regra do site: link para o GitHub só no rodapé de código-fonte.
    expect(html).not.toContain('github.com');
  });

  it('todo link abre noutra aba com noopener', () => {
    const tags = html.match(/<a [^>]+>/g) || [];
    expect(tags.length).toBeGreaterThan(20);
    for (const t of tags) expect(t).toContain('target="_blank" rel="noopener"');
  });

  it('sem projetos: ainda desenha o álbum, o site e a operação, sem botões', () => {
    const vazio = atalhosHTML([]);
    expect(hrefs(vazio)).toContain(`${BASE}/#rosto`);
    expect(vazio).not.toContain('data-atalho=');
  });
});

describe('a aba no painel', () => {
  const html = dashboardHTML(EVENTOS, [], 'NONCE');

  it('os links do álbum estão na aba Entre Nós (antes de Ajustes) e os do site em Ajustes → Links', () => {
    const aba = aposAbertura(html, 'data-tab="entrenos"');
    const cauda = 'Entre Nós</span></button>';
    const k = aba ? aba.resto.indexOf(cauda) : -1;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(aba?.resto.slice(k + cauda.length)).toMatch(/^\s*<button class="tab" data-onclick="switchTab" data-tab="settings"/);
    expect(html).not.toContain('data-tab="atalhos"');
    expect(html).not.toContain('id="tab-atalhos"');
    const entre = html.slice(html.indexOf('<section id="tab-entrenos"'), html.indexOf('<section id="tab-settings"'));
    expect(entre).toContain(`${BASE}/#enviar`);
    expect(entre).not.toContain('/privacidade');
    const ajustes = html.slice(html.indexOf('<section id="tab-settings"'));
    expect(ajustes).toContain('id="grupo-links"');
    expect(ajustes).toContain('href="/privacidade"');
    expect(ajustes).not.toContain(`${BASE}/#enviar`);
  });

  it('a aba Entre Nós só aparece com um projeto com texto de abertura', () => {
    expect(dashboardHTML([{ ...EVENTOS[0], galeriaAbertura: 'Oi, turma.' }], [], 'N')).toMatch(/id="tab-btn-entrenos" data-onclick="switchTab" data-tab="entrenos">/);
    expect(dashboardHTML([{ ...EVENTOS[0], galeriaAbertura: '' }], [], 'N')).toMatch(/id="tab-btn-entrenos" data-onclick="switchTab" data-tab="entrenos" hidden>/);
  });

  it('os botões da aba abrem as janelas do menu "⋯"', () => {
    expect(html).toContain("const b = ev.target.closest('[data-atalho]');");
    expect(html).toContain("if (acao === 'pastas') abrePastas(id, b);");
    expect(html).toContain("else if (acao === 'qr') abreQr(id, b);");
    // E os do Entre Nós abrem a edição já na aba certa.
    for (const acao of ['editar', 'apagadas', 'saidas']) expect(html).toContain(`acao === '${acao}'`);
  });
});
