import mongoose from 'mongoose'
const { Schema } = mongoose
const ref = (name, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required })
const str = { type: String, trim: true, required: true }
const active = { type: Boolean, default: true }
const number = { type: Number, default: 0, min: 0, validate: Number.isSafeInteger }
const day = { ...str, match: /^\d{4}-\d\d-\d\d$/ }
const time = { ...str, match: /^([01]\d|2[0-3]):[0-5]\d$/ }
function model(name, fields, unique = [], queries = []) {
  const schema = new Schema(fields, { timestamps: true, versionKey: false })
  for (const keys of unique) schema.index(keys, { unique: true })
  for (const keys of queries) schema.index(keys)
  return mongoose.model(name, schema)
}
export const User = model(
  'User',
  {
    name: str,
    email: { ...str, lowercase: true },
    password: { ...str, select: false },
    role: { type: String, enum: ['admin', 'staff', 'patient'], default: 'patient' },
    hospitals: [ref('Hospital')],
    active,
    version: number,
  },
  [{ email: 1 }],
)
export const Hospital = model(
  'Hospital',
  {
    name: str,
    locality: str,
    code: { ...str, immutable: true, match: /^[A-Z0-9]{3,12}$/ },
    source: String,
    active,
    revision: number,
  },
  [{ code: 1 }],
)
export const Service = model('Service', { name: str }, [{ name: 1 }])
export const HospitalService = model(
  'HospitalService',
  {
    hospital: ref('Hospital'),
    service: ref('Service'),
    department: { type: String, default: '' },
    minutes: { type: Number, min: 1, max: 240, required: true },
    active,
    revision: number,
  },
  [{ hospital: 1, service: 1, department: 1 }],
)
const scope = { config: ref('HospitalService'), day }
export const Schedule = model(
  'Schedule',
  {
    config: ref('HospitalService'),
    day: { type: String, default: '*' },
    times: [time],
    capacity: { type: Number, min: 1, max: 100, required: true },
    closed: [time],
    weekdays: [Number],
  },
  [{ config: 1, day: 1 }],
)
export const Slot = model(
  'Slot',
  { ...scope, time, used: number, capacity: { type: Number, min: 1, max: 100, required: true } },
  [{ config: 1, day: 1, time: 1 }],
)
export const TokenCounter = model('TokenCounter', { hospital: ref('Hospital'), day, seq: number }, [
  { hospital: 1, day: 1 },
])
export const QueueSession = model(
  'QueueSession',
  { ...scope, paused: { type: Boolean, default: false }, revision: number },
  [{ config: 1, day: 1 }],
)
export const states = [
  'Confirmed',
  'Checked In',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
]
export const Appointment = model(
  'Appointment',
  {
    ...scope,
    hospital: ref('Hospital'),
    patient: ref('User'),
    time,
    start: { type: Date, required: true },
    token: str,
    key: str,
    status: { type: String, enum: states, default: 'Confirmed' },
    checkedAt: Date,
    reason: String,
    original: ref('Appointment', false),
    replacement: ref('Appointment', false),
  },
  [{ token: 1 }, { patient: 1, key: 1 }],
  [
    { patient: 1, start: -1 },
    { hospital: 1, day: 1 },
    { config: 1, day: 1, status: 1, start: 1, checkedAt: 1 },
  ],
)
export const Notification = model(
  'Notification',
  {
    patient: ref('User'),
    appointment: ref('Appointment'),
    message: str,
    read: { type: Boolean, default: false },
  },
  [],
  [{ patient: 1, createdAt: -1 }],
)
export const AuditEvent = model(
  'AuditEvent',
  { actor: ref('User'), action: str, target: str },
  [],
  [{ createdAt: -1 }],
)
export async function connect(uri) {
  mongoose.set('transactionAsyncLocalStorage', true)
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 12000 })
  const hello = await mongoose.connection.db.admin().command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid') throw Error('Replica set required')
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
}
