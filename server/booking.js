import mongoose from 'mongoose'
import {
  Appointment,
  Hospital,
  HospitalService,
  Schedule,
  Slot,
  TokenCounter,
  QueueSession,
  AuditEvent,
  Notification,
} from './models.js'
import { dayOf, daysFrom, at, check, availability } from './time.js'
export const tx = (fn) =>
  mongoose.connection.transaction(fn, {
    readPreference: 'primary',
    readConcern: { level: 'snapshot' },
    writeConcern: { w: 'majority' },
  })
export const audit = (actor, action, target) =>
  AuditEvent.create({ actor: actor.id, action, target: String(target) })
export const same = (a, b) => String(a) === String(b)
export function allowed(user, hospital) {
  check(
    user.role === 'admin' ||
      (user.role === 'staff' && user.hospitals.some((h) => same(h, hospital))),
    'Hospital access denied',
    403,
  )
}
export const scopeOf = (a) => ({ config: a.config, day: a.day })
export const order = { start: 1, checkedAt: 1, _id: 1 }
export const notify = (a, message = a.status) =>
  Notification.create({ patient: a.patient, appointment: a.id, message: a.token + ' · ' + message })
export async function scheduleFor({ config, day }) {
  const schedule =
    (await Schedule.findOne({ config, day })) || (await Schedule.findOne({ config, day: '*' }))
  check(schedule, 'Schedule not found', 404)
  return schedule
}
export async function slotsFor(scope, now) {
  const schedule = await scheduleFor(scope)
  const slots = await Slot.find(scope)
  return availability(schedule, slots, scope.day, now)
}
export function canChange(a, now) {
  return a.status === 'Confirmed' && a.start.getTime() - now.getTime() > 30 * 60000
}
async function release(a, now, replacement) {
  check(canChange(a, now), 'Changes close 30 minutes before a confirmed appointment.', 409)
  const result = await Slot.updateOne(
    { ...scopeOf(a), time: a.time, used: { $gt: 0 } },
    { $inc: { used: -1 } },
  )
  check(result.modifiedCount === 1, 'Reservation unavailable', 409)
  a.status = 'Cancelled'
  a.reason = replacement ? 'Rescheduled' : 'Cancelled by patient'
  a.replacement = replacement
  await a.save()
  await notify(a, a.reason)
}
export const cancel = (user, id, clock) =>
  tx(async () => {
    const a = await Appointment.findOne({ _id: id, patient: user.id })
    check(a, 'Appointment not found', 404)
    await release(a, clock())
    await audit(user, 'Cancelled', a.id)
    return a
  })
// Updating the configuration serializes reservations against edits to its schedule.
export async function book(user, input, key, clock, original) {
  const { config, day, time } = input
  const identity = { patient: user.id, key }
  const replay = (a) => {
    check(
      same(a.config, config) && a.day === day && a.time === time && same(a.original, original),
      'Key already used for a different request',
      409,
    )
    return a
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await tx(async () => {
        const existing = await Appointment.findOne(identity)
        if (existing) return replay(existing)
        const cfg = await HospitalService.findOneAndUpdate(
          { _id: config, active: true },
          { $inc: { revision: 1 } },
        )
        check(cfg, 'Service unavailable', 409)
        const h = await Hospital.findOneAndUpdate(
          { _id: cfg.hospital, active: true },
          { $inc: { revision: 1 } },
        )
        check(h, 'Hospital unavailable', 409)
        let old
        if (original) {
          old = await Appointment.findOne({ _id: original, patient: user.id })
          check(old, 'Appointment not found', 404)
          check(
            !same(old.config, config) || old.day !== day || old.time !== time,
            'Choose a different slot',
            409,
          )
        }
        const scope = { config, day }
        const start = at(day, time)
        const today = dayOf(clock())
        check(day >= today && day <= daysFrom(today, 60), 'Choose a date within 60 days', 409)
        const schedule = await scheduleFor(scope)
        const filter = { ...scope, time }
        const slot = await Slot.findOne(filter)
        const choice = availability(schedule, slot ? [slot] : [], day, clock()).find(
          (s) => s.time === time,
        )
        check(
          choice?.status === 'Available',
          (choice?.status || 'Unavailable') + '. Choose another slot.',
          409,
        )
        check(
          !(await Appointment.exists({
            ...filter,
            patient: user.id,
            status: { $in: ['Confirmed', 'Checked In', 'In Consultation'] },
          })),
          'You already have this slot.',
          409,
        )
        const reserved = await Slot.updateOne(
          { ...filter, ...(slot ? { used: { $lt: schedule.capacity } } : {}) },
          { $inc: { used: 1 }, $set: { capacity: schedule.capacity } },
          { upsert: !slot },
        )
        check(
          reserved.modifiedCount || reserved.upsertedCount,
          'Fully booked. Choose another slot.',
          409,
        )
        const counter = await TokenCounter.findOneAndUpdate(
          { hospital: h.id, day },
          { $inc: { seq: 1 } },
          { upsert: true, returnDocument: 'after' },
        )
        const token = [h.code, day.replaceAll('-', ''), String(counter.seq).padStart(4, '0')].join(
          '-',
        )
        const a = await Appointment.create({
          ...filter,
          ...identity,
          hospital: h.id,
          start,
          token,
          original,
        })
        if (old) await release(old, clock(), a.id)
        await audit(user, old ? 'Rescheduled' : 'Booked', a.id)
        await notify(a)
        check(start > clock(), 'Time passed. Choose another slot.', 409)
        return a
      })
    } catch (error) {
      if (error.code !== 11000) throw error
      const a = await Appointment.findOne(identity)
      if (a) return replay(a)
    }
  }
  check(false, 'Please retry this booking', 409)
}
export async function queueInfo(a, now) {
  const scope = scopeOf(a)
  const paused = !!(await QueueSession.findOne(scope))?.paused
  const line = await Appointment.find({
    ...scope,
    status: { $in: ['Checked In', 'In Consultation'] },
  })
    .sort(order)
    .select('status')
  const position = line.filter((x) => x.status === 'Checked In').findIndex((x) => x.id === a.id)
  const ahead =
    a.status === 'In Consultation'
      ? 0
      : a.status === 'Checked In' && position >= 0
        ? line.filter((x) => x.status === 'In Consultation').length + position
        : null
  const active = a.day === dayOf(now)
  return {
    past: a.day < dayOf(now),
    ahead: active && ahead >= 0 ? ahead : null,
    paused,
    active,
    updated: now,
    canChange: canChange(a, now),
  }
}
export const operations = ['check-in', 'next', 'complete', 'no-show', 'pause', 'resume']
export async function operate(user, scope, action, appointment, clock) {
  return tx(async () => {
    const cfg = await HospitalService.findById(scope.config)
    check(cfg, 'Unknown service', 404)
    allowed(user, cfg.hospital)
    const now = clock()
    check(dayOf(now) === scope.day, 'Operate on today’s session only', 409)
    const control = ['pause', 'resume'].includes(action)
    const queue = await QueueSession.findOneAndUpdate(
      scope,
      { $inc: { revision: 1 }, ...(control ? { $set: { paused: action === 'pause' } } : {}) },
      { upsert: true, returnDocument: 'after' },
    )
    if (control) {
      await audit(user, action, queue.id)
      return { queue }
    }
    let a
    if (action === 'next') {
      check(!queue.paused, 'Queue is paused', 409)
      check(
        !(await Appointment.exists({ ...scope, status: 'In Consultation' })),
        'Complete the current consultation first',
        409,
      )
      a = await Appointment.findOne({ ...scope, status: 'Checked In' }).sort(order)
      check(a, 'Nobody is waiting', 409)
      a.status = 'In Consultation'
    } else {
      check(appointment, 'Appointment required')
      a = await Appointment.findOne({ ...scope, _id: appointment })
      check(a, 'Appointment not found', 404)
      if (action === 'check-in' && a.status === 'Confirmed') {
        a.status = 'Checked In'
        a.checkedAt = now
      } else if (action === 'complete' && a.status === 'In Consultation') a.status = 'Completed'
      else if (
        action === 'no-show' &&
        ['Confirmed', 'Checked In'].includes(a.status) &&
        a.start <= now
      )
        a.status = 'No Show'
      else check(false, 'Transition not allowed or visit has not started yet', 409)
    }
    await a.save()
    await notify(a)
    await audit(user, action, a.id)
    return { queue, appointment: a }
  })
}
