import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import { replica } from './replica.js'
import { connect } from './models.js'
import { seed } from './seed.js'
import { server } from './app.js'
import { config } from './config.js'
import mongoose from 'mongoose'
let db, options
const random = () => randomBytes(32).toString('hex')
if (process.env.MONGODB_URI) options = config()
else {
  const dir = path.resolve('.local/data')
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  db = await replica(dir)
  options = {
    uri: db.getUri('careflow'),
    secret: random(),
    origins: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    port: 4000,
  }
}
await connect(options.uri)
if (db) {
  await seed()
  console.log('Register local demo accounts, then use npm run demo:role to assign staff or admin.')
}
const http = server(options)
http.listen(options.port, '127.0.0.1')
const vite = await createServer({
  root: 'client',
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
})
await vite.listen()
vite.printUrls()
async function stop() {
  http.close()
  await vite.close()
  await mongoose.disconnect()
  await db?.stop({ doCleanup: false })
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
