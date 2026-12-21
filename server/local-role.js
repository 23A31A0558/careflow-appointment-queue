// Local-only helper. The database and permitted demo roles are intentionally fixed.
import mongoose from 'mongoose'
import { User, Hospital, AuditEvent } from './models.js'
const [role, email] = process.argv.slice(2)
try {
  if (!['admin', 'staff'].includes(role) || !email)
    throw Error('Usage: npm run demo:role -- staff user@example.test')
  await mongoose.connect('mongodb://127.0.0.1:27417/careflow?directConnection=true', {
    serverSelectionTimeoutMS: 4000,
  })
  const user = await User.findOne({ email: email.toLowerCase(), role: 'patient' })
  if (!user) throw Error('Register this patient account in your local demo first.')
  const h = await Hospital.findOne({ code: 'CFK01' })
  if (!h) throw Error('Demo directory unavailable')
  await mongoose.connection.transaction(async (session) => {
    user.role = role
    user.hospitals = role === 'staff' ? [h.id] : []
    user.version++
    await user.save({ session })
    await new AuditEvent({
      actor: user.id,
      action: 'Local demo promotion to ' + role,
      target: user.id,
    }).save({ session })
  })
  console.log('Local role updated. Sign in again.')
} catch (err) {
  console.error(err.name === 'Error' ? err.message : 'Start the built-in local demo first.')
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
