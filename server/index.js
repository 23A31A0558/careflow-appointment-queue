import { server } from './app.js'
import { config } from './config.js'
import { connect } from './models.js'
import { seed } from './seed.js'
try {
  const options = config()
  await connect(options.uri)
  if (process.env.SEED_DEMO === 'true') await seed()
  server(options).listen(options.port, () =>
    console.log('CareFlow API listening on port', options.port),
  )
} catch (err) {
  console.error(
    'Startup failed. Check environment, database connectivity and replica set.',
    err.name,
  )
  process.exit(1)
}
