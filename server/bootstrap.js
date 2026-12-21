import { config } from './config.js'
import { connect, User } from './models.js'
import { seed, provision } from './seed.js'
import mongoose from 'mongoose'
import { z } from 'zod'
try {
  await connect(config().uri)
  await seed()
  if (process.env.ADMIN_EMAIL) {
    const email = z.email().toLowerCase().parse(process.env.ADMIN_EMAIL)
    await provision(email, process.env.ADMIN_PASSWORD, 'admin')
    if (!(await User.exists({ email, role: 'admin' }))) throw Error('Account in use')
  }
  console.log('Seed complete')
} catch {
  console.error('Seed failed. Check configuration and use an unused admin email.')
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
