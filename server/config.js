import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)), quiet: true })
export function config() {
  const {
    MONGODB_URI: uri,
    JWT_SECRET: secret,
    PORT: port,
    FRONTEND_ORIGIN,
    PROXY_HOPS: proxy,
  } = z
    .object({
      MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
      JWT_SECRET: z.string().min(40),
      PORT: z.coerce.number().int().min(1).max(65535).default(4000),
      FRONTEND_ORIGIN: z.string(),
      PROXY_HOPS: z.coerce.number().int().min(0).max(3).default(0),
    })
    .parse(process.env)
  const origins = FRONTEND_ORIGIN.split(',').map((x) => x.trim())
  for (const origin of origins) {
    const u = new URL(origin)
    if (
      u.origin !== origin ||
      !(u.protocol === 'https:' || ['127.0.0.1', 'localhost'].includes(u.hostname))
    )
      throw Error('Invalid origin')
  }
  return { uri, secret, port, origins, proxy }
}
