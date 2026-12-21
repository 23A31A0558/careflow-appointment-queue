import { z } from 'zod'
export function check(condition, message = 'Invalid request', status = 400) {
  if (!condition) throw Object.assign(Error(message), { status, public: true })
}
export const id = z.string().regex(/^[a-f0-9]{24}$/)
export const date = z.iso.date()
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const dayOf = (now) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(now)
export const at = (day, time) => new Date(day + 'T' + time + ':00+05:30')
export const daysFrom = (day, n) => dayOf(new Date(+at(day, '00:00') + n * 86400000))
export const scopeSchema = z.object({ config: id, day: date })
export function availability(schedule, slots, day, now) {
  const { capacity, times, closed, weekdays } = schedule
  return [...times].sort().map((time) => {
    const used = slots.find((s) => s.time === time)?.used || 0
    const remaining = Math.max(0, capacity - used)
    const status =
      at(day, time) <= now
        ? 'Time passed'
        : !weekdays.includes(new Date(day).getUTCDay()) || closed.includes(time)
          ? 'Unavailable'
          : !remaining
            ? 'Fully booked'
            : 'Available'
    return { time, status, remaining: status === 'Available' ? remaining : 0 }
  })
}
