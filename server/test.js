import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import mongoose from 'mongoose'
import { replica } from './replica.js'
import {
  connect,
  Appointment,
  TokenCounter,
  Slot,
  HospitalService,
  Schedule,
  User,
  Hospital,
} from './models.js'
import { book, cancel, operate, queueInfo, slotsFor } from './booking.js'
import { at, dayOf, daysFrom } from './time.js'
import { seed, provision } from './seed.js'
import { server } from './app.js'
let db, http, url, staff, admin, config, other, users, pass, hospital
const day = '2026-12-22',
  tomorrow = daysFrom(day, 1)
const clock = () => at(day, '10:15')
const slot = (time, d = tomorrow, c = config) => ({ config: c, time, day: d })
const create = (i, time, d, c) => book(users[i], slot(time, d, c), randomUUID(), clock)
const api = async (path, body, token, method) => {
  const r = await fetch(url + '/api/' + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: r.status, data: await r.json() }
}
before(async () => {
  db = await replica()
  await connect(db.getUri('test'))
  await seed()
  hospital = await Hospital.findOne({ code: 'CFK01' })
  config = (await HospitalService.findOne({ hospital: hospital.id })).id
  other = (await HospitalService.findOne({ hospital: { $ne: hospital.id } })).id
  pass = randomBytes(14).toString('hex')
  for (const role of ['staff', 'admin', 'patient'])
    await provision(role + '@example.test', pass, role, role === 'staff' ? [hospital.id] : [])
  staff = await User.findOne({ role: 'staff' })
  admin = await User.findOne({ role: 'admin' })
  users = [await User.findOne({ role: 'patient' }), ...Array.from({ length: 10 }, () => new User())]
  http = server({ secret: randomBytes(40), origins: [], clock })
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  url = 'http://127.0.0.1:' + http.address().port
})
after(async () => {
  http?.close()
  await mongoose.disconnect()
  await db?.stop()
})
test('UTC to IST midnight boundary', () => {
  assert.equal(dayOf(new Date('2026-12-21T18:29:59Z')), '2026-12-21')
  assert.equal(dayOf(new Date('2026-12-21T18:30:00Z')), day)
})
test('past, same day, future 9 and 10 and closed times', async () => {
  const statuses = async (d) => (await slotsFor({ config, day: d }, clock())).map((x) => x.status)
  assert.ok((await statuses('2026-12-21')).every((s) => s === 'Time passed'))
  assert.deepEqual((await statuses(day)).slice(0, 4), [
    'Time passed',
    'Time passed',
    'Time passed',
    'Available',
  ])
  assert.ok((await statuses(tomorrow)).every((s) => s === 'Available'))
  await Schedule.updateOne({ config }, { $set: { closed: ['17:00'] } })
  assert.equal((await statuses(tomorrow)).at(-1), 'Unavailable')
})
test('expiry during commit rolls back capacity and counter', async () => {
  let n = 0
  await assert.rejects(
    book(users[0], slot('10:30', day), randomUUID(), () => (++n >= 3 ? at(day, '10:30') : clock())),
    /Time passed/,
  )
  assert.equal(await Slot.countDocuments(), 0)
  assert.equal(await TokenCounter.countDocuments(), 0)
})
test('last seat under contention', async () => {
  await create(0, '09:00')
  await create(1, '09:00')
  const results = await Promise.allSettled([2, 3, 4, 5].map((i) => create(i, '09:00')))
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await Slot.findOne(slot('09:00'))).used, 3)
  assert.equal((await slotsFor({ config, day: tomorrow }, clock()))[0].status, 'Fully booked')
})
test('concurrent tokens scoped across services and dates', async () => {
  const second = (await HospitalService.findOne({ hospital: hospital.id, _id: { $ne: config } })).id
  const results = await Promise.all(
    ['10:00', '11:00', '12:00', '14:00', '15:00', '16:00'].map((t, i) =>
      create(i, t, tomorrow, i % 2 ? config : second),
    ),
  )
  assert.equal(new Set(results.map((x) => x.token)).size, 6)
  assert.ok(results.every((x) => /^CFK01-20261223-000[4-9]$/.test(x.token)))
  assert.equal((await create(6, '11:00', day, other)).token.slice(-4), '0001')
})
test('concurrent retries deduplicate and mismatched key is rejected', async () => {
  const key = randomUUID()
  const [a, b] = await Promise.all([1, 2].map(() => book(users[0], slot('10:30'), key, clock)))
  assert.equal(a.id, b.id)
  await assert.rejects(book(users[0], slot('11:30'), key, clock), /Key already/)
})
test('cancellation releases once and never reissues token', async () => {
  const a = await create(2, '15:30')
  const results = await Promise.allSettled([1, 2].map(() => cancel(users[2], a.id, clock)))
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await Slot.findOne(slot('15:30'))).used, 0)
  assert.notEqual((await create(2, '15:30')).token, a.token)
})
test('reschedule links records and preserves original on failure', async () => {
  const a = await create(7, '14:30')
  const move = (t) => book(users[7], slot(t), randomUUID(), clock, a.id)
  await assert.rejects(move('09:00'), /Fully booked/)
  assert.equal((await Appointment.findById(a.id)).status, 'Confirmed')
  const b = await move('16:30')
  assert.equal(String(b.original), a.id)
  assert.equal(String((await Appointment.findById(a.id)).replacement), b.id)
  assert.equal((await Slot.findOne(slot('14:30'))).used, 0)
})
test('late reschedule rolls back newly reserved slot', async () => {
  const a = await create(7, '10:30', day)
  await assert.rejects(book(users[7], slot('11:30'), randomUUID(), clock, a.id), /30 minutes/)
  assert.equal(await Slot.countDocuments(slot('11:30')), 0)
})
const login = async (role) =>
  (await api('login', { email: role + '@example.test', password: pass })).data.token
test('staff assignment enforced on reads and writes, admin reports protected', async () => {
  const token = await login('staff')
  assert.equal((await api('manage/queue?config=' + other + '&day=' + day, null, token)).status, 403)
  assert.equal((await api('manage/queue/pause', { config: other, day }, token)).status, 403)
  assert.equal((await api('manage/reports', null, token)).status, 403)
  assert.equal((await api('manage/reports', null, await login('admin'))).status, 200)
  assert.equal((await api('manage/schedule/' + config + '/*', null, token)).status, 200)
})
test('queue orders by visit, isolates sessions, excludes inactive records and validates transitions', async () => {
  const scope = { config, day }
  const run = (op, a) => operate(staff, scope, op, a?.id, clock)
  const late = await create(3, '14:00', day),
    early = await create(4, '11:00', day),
    gone = await create(5, '12:00', day)
  await cancel(users[5], gone.id, clock)
  await assert.rejects(run('check-in', gone), /Transition/)
  await assert.rejects(run('complete', early), /Transition/)
  await run('check-in', late)
  await run('check-in', early)
  const ahead = async () => (await queueInfo(await Appointment.findById(late.id), clock())).ahead
  assert.equal(await ahead(), 1)
  await run('pause')
  await assert.rejects(run('next'), /paused/)
  await run('resume')
  assert.equal((await run('next')).appointment.id, early.id)
  assert.equal(await ahead(), 1)
  await run('complete', early)
  assert.equal(await ahead(), 0)
  await run('next')
  await run('complete', late)
  await assert.rejects(run('next'), /Nobody/)
  assert.equal(admin.role, 'admin')
})
test('HTTP booking, patient isolation, authenticated socket event without payload and logout', async () => {
  const token = await login('patient')
  const socket = io(url, { auth: { token }, transports: ['websocket'] })
  try {
    await once(socket, 'connect', { signal: AbortSignal.timeout(5000) })
    const r = await fetch(url + '/api/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify(slot('16:30', day)),
    })
    assert.equal(r.status, 200)
    const a = await r.json()
    const another = (
      await api('register', {
        email: 'new@example.test',
        password: pass,
        name: 'Test User',
        role: 'admin',
      })
    ).data
    assert.equal(another.user.role, 'patient')
    assert.equal((await api('appointments/' + a._id, null, another.token)).status, 404)
    const event = once(socket, 'refresh', { signal: AbortSignal.timeout(5000) })
    const result = await api(
      'manage/queue/check-in',
      { config, day, appointment: a._id },
      await login('staff'),
    )
    assert.equal(result.status, 200)
    assert.deepEqual(await event, [])
    assert.equal((await api('appointments/' + a._id, null, token)).data.queue.ahead, 0)
    await api('logout', {}, token)
    assert.equal((await api('me', null, token)).status, 401)
  } finally {
    socket.close()
  }
})
test('immutable hospital codes and counters beyond 9999', async () => {
  const day = daysFrom(tomorrow, 7)
  await TokenCounter.create({ hospital: hospital.id, day, seq: 9999 })
  await Hospital.updateOne({ _id: hospital.id }, { $set: { code: 'OTHER' } })
  assert.equal((await create(0, '09:00', day)).token, 'CFK01-20261230-10000')
})
test('staff closure on a future date overrides the default, preserves reservations and enforces capacity floor', async () => {
  const token = await login('staff')
  const path = 'manage/schedule/' + config + '/' + tomorrow
  const { data } = await api(path, null, token)
  assert.equal((await api(path, { ...data, capacity: 1 }, token, 'PUT')).status, 409)
  assert.equal((await api(path, { ...data, closed: ['10:00'] }, token, 'PUT')).status, 200)
  await assert.rejects(create(9, '10:00'), /Unavailable/)
  assert.ok(
    (await slotsFor({ config, day: daysFrom(tomorrow, 1) }, clock())).some(
      (s) => s.time === '10:00' && s.status === 'Available',
    ),
  )
})
test('staff cannot mark an early no-show and cannot check a no-show back in', async () => {
  const a = await create(9, '11:30', day)
  const op = (action, now) => operate(staff, { config, day }, action, a.id, () => now)
  await assert.rejects(op('no-show', clock()), /Transition/)
  assert.equal((await op('no-show', at(day, '11:30'))).appointment.status, 'No Show')
  await assert.rejects(op('check-in', at(day, '11:35')), /Transition/)
})
test('role updates revoke previous tokens and new staff can only see assigned hospitals', async () => {
  const admin = await login('admin')
  const user = (
    await api('register', { name: 'Staff Test', email: 'person@example.test', password: pass })
  ).data
  const response = await api(
    'manage/users/' + user.user._id,
    { hospitals: [hospital.id], role: 'staff', active: true },
    admin,
    'PATCH',
  )
  assert.equal(response.status, 200)
  assert.equal((await api('me', null, user.token)).status, 401)
  const token = await login('person')
  assert.equal((await api('manage/directory', null, token)).data.hospitals.length, 1)
})
