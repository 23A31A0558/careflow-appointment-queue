import express from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import { createServer } from 'node:http'
import { z } from 'zod'
import {
  User,
  Hospital,
  Service,
  HospitalService,
  Appointment,
  Notification,
  QueueSession,
} from './models.js'
import { id, time, scopeSchema, dayOf, daysFrom, check } from './time.js'
import { management, list, label } from './admin.js'
import {
  book,
  cancel,
  allowed,
  queueInfo,
  slotsFor,
  operate,
  operations,
  order,
  scopeOf,
} from './booking.js'
const authData = z.object({
  email: z.email().max(180).toLowerCase(),
  password: z
    .string()
    .min(10)
    .refine((p) => Buffer.byteLength(p) <= 72),
})
const details = ['hospital', { path: 'config', populate: { path: 'service' } }]
const safe = (u) => ({
  name: u.name,
  email: u.email,
  role: u.role,
  hospitals: u.hospitals,
  _id: u.id,
})
export function server({ secret, origins, clock = () => new Date(), proxy = 0 }) {
  const app = express()
  app.set('trust proxy', proxy)
  app.disable('x-powered-by')
  const http = createServer(app)
  const io = new Server(http, {
    cors: { origin: origins },
    allowRequest: (req, cb) =>
      cb(null, !req.headers.origin || origins.includes(req.headers.origin)),
  })
  const room = (id) => 'user:' + id
  const disconnect = (id) => io.in(room(id)).disconnectSockets(true)
  async function authenticate(token) {
    let payload
    try {
      payload = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'careflow' })
    } catch {
      check(false, 'Sign in again', 401)
    }
    const user = await User.findOne({ _id: payload.sub, active: true, version: payload.v })
    check(user, 'Session expired', 401)
    return { user, exp: payload.exp }
  }
  io.use(async (socket, next) => {
    try {
      const { user, exp } = await authenticate(socket.handshake.auth.token)
      socket.data = { uid: user.id, exp }
      next()
    } catch {
      next(Error('Sign in again'))
    }
  })
  io.on('connection', (socket) => {
    socket.join(room(socket.data.uid))
    const timer = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.exp * 1000 - Date.now()),
    )
    socket.once('disconnect', () => clearTimeout(timer))
  })
  async function refresh(scope, uid) {
    const patients = await Appointment.distinct('patient', {
      ...scope,
      status: { $in: ['Confirmed', 'Checked In', 'In Consultation'] },
    })
    if (uid) patients.push(uid)
    if (patients.length) io.to(patients.map(room)).emit('refresh')
  }
  app.use(
    helmet(),
    (req, res, next) => {
      check(!req.headers.origin || origins.includes(req.headers.origin), 'Origin denied', 403)
      res.set('Cache-Control', 'no-store')
      next()
    },
    cors({ origin: origins }),
    express.json({ limit: '16kb' }),
  )
  app.get('/health', async (req, res) => {
    await mongoose.connection.db.admin().ping()
    res.json({ ok: true })
  })
  const api = express.Router()
  app.use('/api', api)
  api.get('/directory', async (req, res) => {
    res.json({
      hospitals: await Hospital.find({ active: true }).sort({ code: 1 }),
      configs: await HospitalService.find({
        active: true,
        hospital: { $in: await Hospital.distinct('_id', { active: true }) },
      }).populate('service'),
      today: dayOf(clock()),
      now: clock(),
    })
  })
  api.get('/slots', async (req, res) => {
    const scope = scopeSchema.parse(req.query)
    const cfg = await HospitalService.findOne({ _id: scope.config, active: true })
    check(
      cfg && (await Hospital.exists({ _id: cfg.hospital, active: true })),
      'Service unavailable',
      404,
    )
    const now = clock()
    check(scope.day <= daysFrom(dayOf(now), 60), 'Outside booking window')
    res.json({ slots: await slotsFor(scope, now), now })
  })
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again later.' },
  })
  api.post(['/login', '/register'], limiter, async (req, res) => {
    const { email, password } = authData.parse(req.body)
    let u
    if (req.path === '/register') {
      const name = label.parse(req.body.name)
      u = await User.create({ name, email, password: await bcrypt.hash(password, 12) })
    } else {
      u = await User.findOne({ email }).select('+password')
      check(
        u?.active && (await bcrypt.compare(password, u.password)),
        'Invalid sign-in details',
        401,
      )
    }
    res.json({
      user: safe(u),
      token: jwt.sign({ v: u.version }, secret, {
        subject: u.id,
        expiresIn: '6h',
        issuer: 'careflow',
      }),
    })
  })
  api.use(async (req, res, next) => {
    req.user = (await authenticate(req.get('authorization')?.replace(/^Bearer /, ''))).user
    next()
  })
  const roles =
    (...roles) =>
    (req, res, next) => {
      check(roles.includes(req.user.role), 'Access denied', 403)
      next()
    }
  api.get('/me', (req, res) => res.json(safe(req.user)))
  api.patch('/me', async (req, res) => {
    req.user.name = label.parse(req.body.name)
    await req.user.save()
    res.json(safe(req.user))
  })
  api.post('/logout', async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { version: 1 } })
    disconnect(req.user.id)
    res.json({ ok: true })
  })
  const patient = roles('patient')
  api.get('/appointments', patient, async (req, res) => {
    const past = req.query.view === 'past'
    const filter = { patient: req.user.id }
    if (req.query.view) {
      const archive = {
        $or: [
          { status: { $in: ['Cancelled', 'Completed', 'No Show'] } },
          { day: { $lt: dayOf(clock()) } },
        ],
      }
      Object.assign(filter, past ? archive : { $nor: [archive] })
    }
    res.json(await list(Appointment, filter, req.query, { start: past ? -1 : 1, _id: 1 }, details))
  })
  api.get('/appointments/:id', patient, async (req, res) => {
    const a = await Appointment.findOne({ _id: id.parse(req.params.id), patient: req.user.id })
    check(a, 'Appointment not found', 404)
    const queue = await queueInfo(a, clock())
    await a.populate(details)
    res.json({ appointment: a, queue })
  })
  api.post(['/appointments', '/appointments/:id/reschedule'], patient, async (req, res) => {
    const input = scopeSchema.extend({ time }).parse(req.body)
    const key = z.uuid().parse(req.get('Idempotency-Key'))
    const a = await book(
      req.user,
      input,
      key,
      clock,
      req.params.id ? id.parse(req.params.id) : undefined,
    )
    res.json(a)
  })
  api.post('/appointments/:id/cancel', patient, async (req, res) =>
    res.json(await cancel(req.user, id.parse(req.params.id), clock)),
  )
  api.get('/notifications', patient, async (req, res) =>
    res.json(await list(Notification, { patient: req.user.id }, req.query)),
  )
  api.post('/notifications/read', patient, async (req, res) => {
    await Notification.updateMany({ patient: req.user.id, read: false }, { read: true })
    res.json({ ok: true })
  })
  api.use('/manage', roles('admin', 'staff'))
  api.get('/manage/directory', async (req, res) => {
    const hospitals = await Hospital.find(
      req.user.role === 'admin' ? {} : { _id: { $in: req.user.hospitals } },
    )
    res.json({
      hospitals,
      configs: await HospitalService.find({
        hospital: { $in: hospitals.map((h) => h.id) },
      }).populate('service'),
      services: await Service.find(),
      today: dayOf(clock()),
    })
  })
  api.get('/manage/queue', async (req, res) => {
    const scope = scopeSchema.parse(req.query)
    const cfg = await HospitalService.findById(scope.config)
    check(cfg, 'Unknown service', 404)
    allowed(req.user, cfg.hospital)
    const stats = await Appointment.aggregate([
      { $match: { hospital: cfg.hospital, day: scope.day } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ])
    const queue = await QueueSession.findOne(scope)
    res.json({
      ...(await list(Appointment, scope, req.query, order, [{ path: 'patient', select: 'name' }])),
      stats,
      paused: !!queue?.paused,
      now: clock(),
    })
  })
  api.post('/manage/queue/:action', async (req, res) => {
    const scope = scopeSchema.parse(req.body)
    const result = await operate(
      req.user,
      scope,
      z.enum(operations).parse(req.params.action),
      id.optional().parse(req.body.appointment),
      clock,
    )
    refresh(scopeOf(result.queue), result.appointment?.patient).catch(() =>
      console.warn('Refresh deferred to polling'),
    )
    res.json(result)
  })
  api.use('/manage', management(clock, disconnect))
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }))
  app.use((err, req, res, _next) => {
    if (err.public) return res.status(err.status).json({ error: err.message })
    if (
      err instanceof z.ZodError ||
      err instanceof mongoose.Error.ValidationError ||
      err.status === 400 ||
      err.status === 413
    )
      return res.status(400).json({ error: 'Check your input and try again.' })
    if (err.code === 11000) return res.status(409).json({ error: 'This entry already exists.' })
    console.error('API failure', err.name)
    res.status(500).json({ error: 'Could not complete request. Please retry.' })
  })
  return http
}
