import { Hospital, Service, HospitalService, Schedule, User } from './models.js'
import bcrypt from 'bcryptjs'
export const directory = [
  [
    'CFK01',
    'Apollo Hospitals',
    'Suryaraopeta Main Road, Kakinada',
    'https://www.apollohospitals.com/hospitals/apollo-hospitals-kakinada',
    [0, 1, 2, 3],
  ],
  [
    'CFK02',
    'Medicover Hospitals',
    'Near Achampet Junction, ADB Road, Kakinada',
    'https://www.medicoverhospitals.in/hospitals/andhra-pradesh/kakinada/',
    [0, 2, 3, 4],
  ],
  [
    'CFK03',
    'Government General Hospital',
    'Raja Ram Mohan Roy Road, Kakinada',
    'https://kakinada.ap.gov.in/directory/',
    [0, 2, 4, 5],
  ],
]
export const purposes = [
  'General consultation',
  'Specialist consultation',
  'Follow-up visit',
  'Diagnostics / lab visit',
  'Vaccination',
  'Other scheduled service',
]
export const defaults = {
  times: [
    '09:00',
    '09:30',
    '10:00',
    '10:30',
    '11:00',
    '11:30',
    '12:00',
    '14:00',
    '14:30',
    '15:00',
    '15:30',
    '16:00',
    '16:30',
    '17:00',
  ],
  capacity: 3,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  closed: [],
}
const ensure = (model, filter, data) =>
  model.findOneAndUpdate(
    filter,
    { $setOnInsert: data },
    { upsert: true, returnDocument: 'after', runValidators: true },
  )
export async function configure(hospital, service, department = '', minutes = 15) {
  const cfg = await ensure(HospitalService, { hospital, service, department }, { minutes })
  await ensure(Schedule, { config: cfg.id, day: '*' }, defaults)
  return cfg
}
export async function seed() {
  for (const [code, name, locality, source, list] of directory) {
    const h = await ensure(Hospital, { code }, { name, locality, source })
    for (const i of list) {
      const service = await ensure(Service, { name: purposes[i] }, { name: purposes[i] })
      for (const department of i === 1 ? ['Demo department A', 'Demo department B'] : [''])
        await configure(h.id, service.id, department)
    }
  }
}
export async function provision(email, password, role, hospitals = []) {
  if (!email || !password || password.length < 14 || Buffer.byteLength(password) > 72)
    throw Error('Invalid setup credentials')
  if (await User.exists({ email })) return
  await User.create({
    name: 'CareFlow ' + role,
    email,
    password: await bcrypt.hash(password, 12),
    role,
    hospitals,
  })
}
