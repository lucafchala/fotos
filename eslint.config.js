import js from '@eslint/js';

export default [
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      // Cloudflare Workers runtime globals (browser JS lives inside template
      // strings and is not linted as code).
      globals: {
        crypto: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        Headers: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        console: 'readonly',
        caches: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        AbortSignal: 'readonly',
        AbortController: 'readonly',
        Blob: 'readonly',
        DecompressionStream: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none' }],
    },
  },
  {
    // Roda no navegador (src/navegador/, tsconfig.navegador.json): quem acha nome que não
    // existe ali é o tsc, com os tipos do DOM.
    files: ['src/navegador/**/*.js'],
    rules: { 'no-undef': 'off' },
  },
  {
    // The suite was previously unlinted, so a typo'd global or an unused import
    // in a test only surfaced as a confusing runtime failure. Same rules as src,
    // plus the Node/Vitest globals the tests legitimately reach for.
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        crypto: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        Headers: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        structuredClone: 'readonly',
        globalThis: 'readonly',
        File: 'readonly',
        WritableStream: 'readonly',
        // Válidos tanto em node quanto no workerd, então servem para as duas
        // suítes (`unit` e `workers`).
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none' }],
    },
  },
  {
    // O gerador de `src/content/legal-docs.js` roda em Node, fora do Worker, e
    // por isso ficava de fora do lint. Mas é ele que produz o conteúdo servido
    // ao público: um erro ali publica documento errado em doze páginas. Roda em
    // Node de verdade, então os globais são os de Node.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        Buffer: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        // Global no Node 22 (engines do package.json); o roteiro de navegador
        // lê o sitemap com ele.
        fetch: 'readonly',
        // scripts/worker-local.mjs monta Request/Response para o Worker de
        // verdade, como o runtime faria (Node 22 tem os três globais).
        Request: 'readonly',
        Response: 'readonly',
        Headers: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none' }],
    },
  },
];
