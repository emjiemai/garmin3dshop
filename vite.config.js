import { defineConfig, loadEnv } from 'vite';

// In `npm run dev`, POST /api/order runs the same handler Vercel runs.
// Without TELEGRAM_BOT_TOKEN in .env.local it is a dry run: the order is
// checked and printed in this terminal, nothing is sent.
function devOrderApi() {
  return {
    name: 'dev-order-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'ORDER_DRY_RUN']) if (env[k]) process.env[k] = env[k];
      if (!process.env.TELEGRAM_BOT_TOKEN) process.env.ORDER_DRY_RUN = '1';
      server.middlewares.use('/api/order', async (req, res) => {
        let raw = '';
        for await (const c of req) { raw += c; if (raw.length > 20000) break; }
        let status = 200;
        const out = {
          status(c) { status = c; return out; },
          setHeader: (k, v) => res.setHeader(k, v),
          json(o) { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); },
        };
        const { default: handler } = await server.ssrLoadModule('/api/order.js');
        await handler({ method: req.method, body: raw }, out);
      });
    },
  };
}

export default defineConfig({ plugins: [devOrderApi()] });
