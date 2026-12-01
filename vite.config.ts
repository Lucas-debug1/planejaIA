import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Em desenvolvimento (npm run dev) serve a função api/gemini.ts localmente,
// imitando o que a Vercel faz em produção. Lê GEMINI_API_KEY do .env.local.
function localApiPlugin(apiKey: string | undefined): Plugin {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      if (apiKey) process.env.GEMINI_API_KEY = apiKey

      server.middlewares.use('/api/gemini', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }

        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)

        const headers = new Headers()
        for (const [key, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers.set(key, String(value))
        }

        try {
          const mod = await server.ssrLoadModule('/api/gemini.ts')
          const response: Response = await mod.POST(
            new Request(`http://${req.headers.host}/api/gemini`, {
              method: 'POST',
              headers,
              body: Buffer.concat(chunks),
            }),
          )

          res.statusCode = response.status
          res.setHeader('Content-Type', 'application/json')
          res.end(await response.text())
        } catch (error) {
          server.config.logger.error(String(error))
          res.statusCode = 500
          res.end(JSON.stringify({ error: 'Erro interno.' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss(), localApiPlugin(env.GEMINI_API_KEY)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }
})
