import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Connect } from 'vite';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';

// A separate single-file player lets the recipient keep a working copy offline.
async function player() {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    oxc: { jsx: { development: false } },
    define: {
      'import.meta.env.DEV': false,
      'import.meta.env.PROD': true,
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      write: false,
      cssCodeSplit: false,
      lib: { entry: 'src/main.tsx', name: 'Museum', formats: ['iife'] },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!('output' in bundle)) throw Error('Missing output');
  const js = bundle.output.find((item) => item.type === 'chunk');
  const styling = bundle.output.find(
    (item) => item.type === 'asset' && item.fileName.endsWith('.css'),
  );
  if (!js || !styling || styling.type !== 'asset') throw Error('Incomplete player');
  return JSON.stringify({ js: js.code, css: String(styling.source) });
}

// Local testing only. Production uses api/gift.js and a connected Blob store.
function localGifts(server: { middlewares: Connect.Server }) {
  server.middlewares.use('/api/local-gifts', async (req, res) => {
    const path = req.url?.slice(1);
    if (!path || !/^[a-f0-9-]{36}$/.test(path)) {
      res.writeHead(400).end();
      return;
    }
    const dir = join(process.cwd(), 'node_modules', '.cache', 'museum-gifts');
    const file = join(dir, path);
    try {
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end(await readFile(file));
        return;
      }
      if (
        req.method !== 'POST' ||
        req.headers['x-museum'] !== '1' ||
        req.headers.origin !== 'http://' + req.headers.host
      ) {
        res.writeHead(403).end();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 32 * 1024 ** 2) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      await mkdir(dir, { recursive: true });
      await writeFile(file, Buffer.concat(chunks), { flag: 'wx' });
      res.writeHead(201).end();
    } catch {
      res.writeHead(404).end();
    }
  });
}

function giftPlayer(): Plugin {
  let offline: string | undefined;
  return {
    async configResolved(config) {
      if (config.command === 'build') offline = await player();
    },
    name: 'gift-player',
    configurePreviewServer: localGifts,
    configureServer(server) {
      localGifts(server);
      let cache: Promise<string> | undefined;
      server.watcher.on('change', () => {
        cache = undefined;
      });
      server.middlewares.use('/museum-player.json', async (_, res, next) => {
        try {
          res.setHeader('Content-Type', 'application/json');
          res.end(await (cache ??= player()));
        } catch (error) {
          cache = undefined;
          next(error);
        }
      });
    },
    buildStart() {
      if (!offline) return;
      this.emitFile({
        type: 'asset',
        fileName: 'museum-player.json',
        source: offline,
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), giftPlayer()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'geometry', test: /three\.core\.js/ },
            { name: 'renderer', test: /three\.module\.js/ },
            { name: 'react', test: /node_modules[\\/]react(-dom)?[\\/]/ },
          ],
        },
      },
    },
  },
});
