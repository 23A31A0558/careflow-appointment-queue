import { Router } from 'express'
import { z } from 'zod'
import {
  Hospital,
  HospitalService,
  Service,
  Schedule,
  Slot,
  User,
  Appointment,
  AuditEvent,
  states,
} from './models.js'
import { allowed, audit, tx, scheduleFor } from './booking.js'
import { id, date, time, check, dayOf } from './time.js'
import { configure, seed } from './seed.js'
export const label = z.string().trim().min(2).max(90)
export function page(query) {
  const { page, limit } = z
    .object({
      page: z.coerce.number().int().min(1).max(100000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .parse(query)
  return { skip: (page - 1) * limit, limit }
}
export async function list(Model, filter, query, sort = { createdAt: -1, _id: -1 }, populate = []) {
  const { skip, limit } = page(query)
  const items = await Model.find(filter).sort(sort).skip(skip).limit(limit).populate(populate)
  return { items, total: await Model.countDocuments(filter) }
}
const scheduleInput = z.object({
  times: z.array(time).min(1).max(96),
  closed: z.array(time).max(96),
  capacity: z.number().int().min(1).max(100),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
})
export function management(clock, disconnect) {
  const router = Router()
  router.get('/schedule/:config/:day', async (req, res) => {
    const { config, day } = z
      .object({ config: id, day: z.union([date, z.literal('*')]) })
      .parse(req.params)
    const cfg = await HospitalService.findById(config)
    check(cfg, 'Service missing', 404)
    allowed(req.user, cfg.hospital)
    res.json(await scheduleFor({ config, day }))
  })
  router.put('/schedule/:config/:day', async (req, res) => {
    const { config, day } = z
      .object({ config: id, day: z.union([date, z.literal('*')]) })
      .parse(req.params)
    const data = scheduleInput.parse(req.body)
    check(
      new Set(data.times).size === data.times.length &&
        data.closed.every((t) => data.times.includes(t)),
      'Check for duplicate or missing times',
    )
    const today = dayOf(clock())
    check(day === '*' || day >= today, 'Select today or a future date')
    res.json(
      await tx(async () => {
        const cfg = await HospitalService.findByIdAndUpdate(config, { $inc: { revision: 1 } })
        check(cfg, 'Service missing', 404)
        allowed(req.user, cfg.hospital)
        const overrides =
          day === '*' ? await Schedule.distinct('day', { config, day: { $ne: '*' } }) : []
        const affected = { config, day: day === '*' ? { $gte: today, $nin: overrides } : day }
        check(
          !(await Slot.exists({ ...affected, used: { $gt: data.capacity } })),
          'Capacity cannot be below reservations',
          409,
        )
        await Slot.updateMany(affected, { $set: { capacity: data.capacity } })
        const saved = await Schedule.findOneAndUpdate(
          { config, day },
          { $set: data },
          { upsert: true, returnDocument: 'after', runValidators: true },
        )
        await audit(req.user, 'Schedule updated', saved.id)
        return saved
      }),
    )
  })
  router.use((req, res, next) => {
    check(req.user.role === 'admin', 'Admin only', 403)
    next()
  })
  router.get('/users', async (req, res) => res.json(await list(User, {}, req.query)))
  router.get('/events', async (req, res) =>
    res.json(await list(AuditEvent, {}, req.query, undefined, [{ path: 'actor', select: 'name' }])),
  )
  router.get('/reports', async (req, res) => {
    const counts = await Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }])
    res.json({
      users: await User.countDocuments(),
      hospitals: await Hospital.countDocuments({ active: true }),
      data: states.map((status) => ({
        status,
        count: counts.find((c) => c._id === status)?.count || 0,
      })),
    })
  })
  const mutate = (method, path, action, handler) =>
    router[method](path, async (req, res) => {
      const result = await tx(async () => {
        const record = await handler(req)
        check(record, 'Record not found', 404)
        await audit(req.user, action, record.id || action)
        return record
      })
      if (path === '/users/:id') disconnect(result.id)
      res.json(result)
    })
  mutate('patch', '/users/:id', 'User access changed', async (req) => {
    const uid = id.parse(req.params.id)
    check(req.user.id !== uid, 'You cannot change your own access')
    const data = z
      .object({
        active: z.boolean(),
        role: z.enum(['patient', 'staff']),
        hospitals: z.array(id).max(100),
      })
      .parse(req.body)
    if (data.role === 'staff')
      check(
        data.hospitals.length &&
          (await Hospital.countDocuments({ _id: { $in: data.hospitals } })) ===
            data.hospitals.length,
        'Select assigned hospitals',
      )
    else data.hospitals = []
    return User.findOneAndUpdate(
      { _id: uid, role: { $ne: 'admin' } },
      { $set: data, $inc: { version: 1 } },
      { returnDocument: 'after' },
    )
  })
  mutate('post', '/hospitals', 'Demo hospital added', (req) =>
    Hospital.create(
      z
        .object({ code: z.string().regex(/^[A-Z0-9]{3,12}$/), name: label, locality: label })
        .parse(req.body),
    ),
  )
  mutate('patch', '/hospitals/:id', 'Hospital changed', (req) =>
    Hospital.findByIdAndUpdate(
      id.parse(req.params.id),
      { $set: z.object({ active: z.boolean() }).parse(req.body) },
      { returnDocument: 'after' },
    ),
  )
  mutate('post', '/services', 'Service added', (req) => {
    const name = label.parse(req.body.name)
    check(!/emergency/i.test(name), 'Emergency services cannot be scheduled')
    return Service.create({ name })
  })
  mutate('post', '/configs', 'Service configured', async (req) => {
    const { hospital, service, department, minutes } = z
      .object({
        hospital: id,
        service: id,
        department: z.string().trim().max(60),
        minutes: z.number().int().min(1).max(240),
      })
      .parse(req.body)
    check(
      (await Hospital.exists({ _id: hospital })) && (await Service.exists({ _id: service })),
      'Unknown hospital or service',
    )
    check(
      !(await HospitalService.exists({ hospital, service, department })),
      'Already configured',
      409,
    )
    return configure(hospital, service, department, minutes)
  })
  mutate('patch', '/configs/:id', 'Service changed', (req) =>
    HospitalService.findByIdAndUpdate(
      id.parse(req.params.id),
      {
        $set: z
          .object({ active: z.boolean(), minutes: z.number().int().min(1).max(240) })
          .parse(req.body),
      },
      { returnDocument: 'after' },
    ),
  )
  mutate('post', '/seed', 'Missing demo entries restored', async () => {
    await seed()
    return { ok: true }
  })
  return router
}
