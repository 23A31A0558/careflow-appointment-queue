import { useState, lazy, Suspense } from 'react'
import { Pause, Play, ArrowRight } from 'lucide-react'
import {
  api,
  useData,
  useAction,
  useApp,
  Pending,
  ErrorBox,
  Save,
  Demo,
  Status,
  hour,
  service,
  Pager,
  Empty,
} from './common'
const Chart = lazy(() => import('./Chart'))
const post = (path, body, method) => api('manage/' + path, body, method)
const values = (e) => {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget))
}
function Reports({ full }) {
  const state = useData('manage/reports', 15000)
  if (!state.data) return <Pending state={state} />
  const { users, hospitals, data } = state.data
  return (
    <div className="stack">
      <h2>{full ? 'Appointment reports' : 'Admin overview'}</h2>
      <div className="stats">
        <div>
          <strong>{hospitals}</strong>Active hospitals
        </div>
        <div>
          <strong>{users}</strong>Users
        </div>
        <div>
          <strong>{data.reduce((n, d) => n + d.count, 0)}</strong>All visits
        </div>
      </div>
      <div className="panel stack">
        <h3>Visits by status · all dates</h3>
        <Suspense fallback={<div className="skeleton" />}>
          <Chart data={data} />
        </Suspense>
        {full &&
          data.map((d) => (
            <div className="item between" key={d.status}>
              <Status value={d.status} />
              <strong>{d.count}</strong>
            </div>
          ))}
      </div>
    </div>
  )
}
function HospitalSelect({ hospitals, value, onChange }) {
  return (
    <label>
      Hospital
      <select required name="hospital" value={value} onChange={onChange}>
        {hospitals.map((h) => (
          <option key={h._id} value={h._id}>
            {h.name}
            {!h.active ? ' · inactive' : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
function Daily({ directory, schedule }) {
  const { hospitals, configs, today } = directory
  const [hid, hospital] = useState(hospitals[0]?._id),
    [selected, select] = useState(''),
    [day, date] = useState(today)
  const list = configs.filter((c) => c.hospital === hid)
  const config = list.find((c) => c._id === selected)?._id || list[0]?._id
  const [weekly, toggle] = useState(true)
  const scope = weekly && schedule ? '*' : day
  const path =
    config &&
    scope &&
    (schedule ? 'schedule/' + config + '/' + scope : 'queue?config=' + config + '&day=' + day)
  return (
    <div className="stack">
      <h2>{schedule ? 'Schedule & capacity' : 'Daily queue'}</h2>
      <div className="panel fields">
        <HospitalSelect
          hospitals={hospitals}
          value={hid}
          onChange={(e) => {
            hospital(e.target.value)
            select('')
          }}
        />
        <label>
          Service
          <select value={config || ''} onChange={(e) => select(e.target.value)}>
            {list.map((c) => (
              <option key={c._id} value={c._id}>
                {service(c)}
                {!c.active ? ' · inactive' : ''}
              </option>
            ))}
          </select>
        </label>
        {schedule && (
          <label>
            Apply to
            <select
              value={weekly ? 'weekly' : 'date'}
              onChange={(e) => toggle(e.target.value === 'weekly')}
            >
              <option value="weekly">Weekly schedule</option>
              <option value="date">Specific date</option>
            </select>
          </label>
        )}
        {(!weekly || !schedule) && (
          <label>
            Date · IST
            <input
              type="date"
              min={schedule ? today : undefined}
              value={day}
              onChange={(e) => date(e.target.value)}
            />
          </label>
        )}
      </div>
      {!path ? (
        <Empty>Select a configured service and date.</Empty>
      ) : schedule ? (
        <Schedule key={path} path={path} />
      ) : (
        <Queue key={path} path={path} config={config} day={day} today={today} />
      )}
    </div>
  )
}
function Schedule({ path }) {
  const state = useData('manage/' + path)
  if (!state.data) return <Pending state={state} />
  return (
    <Editor key={state.data.updatedAt} schedule={state.data} path={path} refresh={state.refresh} />
  )
}
function Editor({ schedule: s, path, refresh }) {
  const [times, edit] = useState([...s.times].sort()),
    [closed, close] = useState(s.closed),
    [days, set] = useState(s.weekdays),
    [extra, time] = useState('')
  const { run, busy, error } = useAction()
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        const data = values(e)
        run(async () => {
          await post(path, { capacity: +data.capacity, times, closed, weekdays: days }, 'PUT')
          refresh()
        }, 'Schedule saved')
      }}
    >
      <h3>Booking rules</h3>
      <p>
        Date overrides take priority over weekly hours. Changes leave existing reservations intact.
      </p>
      <label>
        Capacity per time
        <input type="number" min="1" max="100" name="capacity" required defaultValue={s.capacity} />
      </label>
      <h4>Open weekdays</h4>
      <div className="row">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
          <button
            type="button"
            className="secondary"
            key={d}
            aria-pressed={days.includes(i)}
            onClick={() => set(toggle(days, i))}
          >
            {d}
          </button>
        ))}
      </div>
      <h4>Time slots · select to close or reopen</h4>
      <div className="slots">
        {times.map((t) => (
          <button
            className="slot"
            key={t}
            type="button"
            aria-pressed={!closed.includes(t)}
            onClick={() => close(toggle(closed, t))}
          >
            {hour(t)}
            <small>{closed.includes(t) ? 'Closed' : 'Open'}</small>
          </button>
        ))}
      </div>
      <div className="row">
        <input
          type="time"
          aria-label="New time"
          value={extra}
          onChange={(e) => time(e.target.value)}
        />
        <button
          type="button"
          className="secondary"
          disabled={!extra || times.includes(extra)}
          onClick={() => {
            edit([...times, extra].sort())
            time('')
          }}
        >
          Add time
        </button>
      </div>
      <ErrorBox message={error} />
      <Save busy={busy}>Save schedule</Save>
    </form>
  )
}
function Queue({ path, config, day, today }) {
  const [page, set] = useState(1)
  const state = useData('manage/' + path + '&page=' + page, 7000),
    { run, busy, error } = useAction()
  if (!state.data) return <Pending state={state} />
  const { items, total, stats, paused, now } = state.data
  const act = (action, id) =>
    run(async () => {
      await post('queue/' + action, { config, day, appointment: id })
      state.refresh()
    }, 'Queue updated')
  const enabled = today === day
  return (
    <>
      <h3>Hospital totals · selected day</h3>
      <div className="stats">
        {['Confirmed', 'Checked In', 'In Consultation', 'Completed'].map((s) => (
          <div key={s}>
            <strong>{stats.find((d) => d._id === s)?.count || 0}</strong>
            {s}
          </div>
        ))}
      </div>
      <section className="panel stack">
        <div className="between">
          <h3>Service queue ({total})</h3>
          <Status value={paused ? 'Paused' : 'Open'} />
        </div>
        {enabled ? (
          <div className="row">
            <button className="primary" disabled={paused || busy} onClick={() => act('next')}>
              Call next & start <ArrowRight />
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => act(paused ? 'resume' : 'pause')}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        ) : (
          <p>Check-in and queue actions open on the appointment date.</p>
        )}
        <ErrorBox message={error} />
        {!total ? (
          <Empty>No visits in this session.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Visit · IST</th>
                  <th>Patient</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a._id}>
                    <td>
                      {hour(a.time)}
                      <br />
                      <small>{a.token}</small>
                    </td>
                    <td>{a.patient?.name}</td>
                    <td>
                      <Status value={a.status} />
                    </td>
                    <td>
                      {enabled && (
                        <div className="row">
                          {a.status === 'Confirmed' && (
                            <button disabled={busy} onClick={() => act('check-in', a._id)}>
                              Check in
                            </button>
                          )}
                          {a.status === 'In Consultation' && (
                            <button disabled={busy} onClick={() => act('complete', a._id)}>
                              Complete
                            </button>
                          )}
                          {['Confirmed', 'Checked In'].includes(a.status) && a.start <= now && (
                            <button
                              disabled={busy}
                              className="danger"
                              onClick={() => act('no-show', a._id)}
                            >
                              No show
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} set={set} total={total} />
      </section>
    </>
  )
}
function Centres({ directory, mutate, busy }) {
  return (
    <>
      <div className="between">
        <h2>Hospitals</h2>
        <button className="secondary" disabled={busy} onClick={() => mutate('seed', {})}>
          Restore missing demo entries
        </button>
      </div>
      <form className="panel stack" onSubmit={(e) => mutate('hospitals', values(e))}>
        <h3>Add demo hospital</h3>
        <div className="fields">
          <label>
            Hospital name
            <input required name="name" minLength="2" />
          </label>
          <label>
            Locality
            <input required name="locality" minLength="2" />
          </label>
          <label>
            Permanent code
            <input
              name="code"
              required
              pattern="[A-Z0-9]{3,12}"
              placeholder="3–12 uppercase letters or digits"
            />
          </label>
        </div>
        <Save busy={busy}>Add hospital</Save>
      </form>
      {directory.hospitals.map((h) => (
        <div key={h._id} className="panel between">
          <div>
            <h3>{h.name}</h3>
            <p>
              {h.code} · {h.locality}
            </p>
          </div>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => mutate('hospitals/' + h._id, { active: !h.active }, 'PATCH')}
          >
            {h.active ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      ))}
    </>
  )
}
function Services({ directory, mutate, busy }) {
  const { hospitals, services, configs } = directory
  const [h, set] = useState(hospitals[0]?._id)
  return (
    <>
      <h2>Services</h2>
      <form className="panel row" onSubmit={(e) => mutate('services', values(e))}>
        <label>
          New service category
          <input name="name" minLength="2" required />
        </label>
        <Save busy={busy}>Add category</Save>
      </form>
      <form
        className="panel stack"
        onSubmit={(e) => {
          const data = values(e)
          mutate('configs', { ...data, minutes: +data.minutes })
        }}
      >
        <h3>Configure a service</h3>
        <div className="fields">
          <HospitalSelect hospitals={hospitals} value={h} onChange={(e) => set(e.target.value)} />
          <label>
            Category
            <select name="service" required>
              {services.map((s) => (
                <option value={s._id} key={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Department (optional)
            <input name="department" />
          </label>
          <label>
            Average minutes
            <input required type="number" name="minutes" min="1" max="240" defaultValue="15" />
          </label>
        </div>
        <Save busy={busy}>Assign service</Save>
      </form>
      {configs
        .filter((c) => c.hospital === h)
        .map((c) => (
          <form
            className="panel between"
            key={c._id}
            onSubmit={(e) => {
              const data = values(e)
              mutate('configs/' + c._id, { minutes: +data.minutes, active: !!data.active }, 'PATCH')
            }}
          >
            <h4>{service(c)}</h4>
            <label>
              Minutes
              <input
                type="number"
                name="minutes"
                required
                defaultValue={c.minutes}
                min="1"
                max="240"
              />
            </label>
            <label className="check">
              <input type="checkbox" name="active" defaultChecked={c.active} />
              Active
            </label>
            <Save busy={busy}>Save</Save>
          </form>
        ))}
    </>
  )
}
function Records({ page, hospitals }) {
  const [num, set] = useState(1),
    state = useData('manage/' + page + '?page=' + num)
  if (!state.data) return <Pending state={state} />
  return (
    <>
      <h2>{page === 'events' ? 'Audit events' : 'Users & staff'}</h2>
      {state.data.items.map((u) =>
        page === 'events' ? (
          <div className="item between" key={u._id}>
            <div>
              <h4>
                {u.action} · {u.actor?.name}
              </h4>
              <small>Record {u.target}</small>
            </div>
            <small>
              {new Date(u.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
            </small>
          </div>
        ) : (
          <UserRow key={u._id + u.updatedAt} u={u} hospitals={hospitals} refresh={state.refresh} />
        ),
      )}
      <Pager page={num} set={set} total={state.data.total} />
    </>
  )
}
function UserRow({ u, hospitals, refresh }) {
  const [role, set] = useState(u.role),
    { run, error, busy } = useAction()
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        run(async () => {
          await post(
            'users/' + u._id,
            { role, active: data.has('active'), hospitals: data.getAll('hospital') },
            'PATCH',
          )
          refresh()
        }, 'Access updated')
      }}
    >
      <div className="between">
        <div>
          <h3>{u.name}</h3>
          <p>{u.email}</p>
        </div>
        <Status value={u.role} />
      </div>
      {u.role !== 'admin' && (
        <>
          <div className="row">
            <select aria-label="Role" value={role} onChange={(e) => set(e.target.value)}>
              <option value="patient">Patient</option>
              <option value="staff">Staff</option>
            </select>
            <label className="check">
              <input name="active" type="checkbox" defaultChecked={u.active} />
              Active
            </label>
            <Save busy={busy}>Update access</Save>
          </div>
          {role === 'staff' &&
            hospitals.map((h) => (
              <label className="check" key={h._id}>
                <input
                  name="hospital"
                  type="checkbox"
                  value={h._id}
                  defaultChecked={u.hospitals.includes(h._id)}
                />
                {h.name}
              </label>
            ))}
          <ErrorBox message={error} />
        </>
      )}
    </form>
  )
}
export default function Manage({ page }) {
  const { user, dir } = useApp(),
    state = useData('manage/directory', 30000),
    { run, busy, error } = useAction()
  const mutate = (path, data, method) =>
    run(async () => {
      await post(path, data, method)
      state.refresh()
      dir.refresh()
    }, 'Changes saved')
  const props = { directory: state.data, mutate, busy }
  if (!state.data) return <Pending state={state} />
  return (
    <div className="stack">
      <ErrorBox message={error} />
      {page === 'schedules' || page === 'queue' || user.role === 'staff' ? (
        <Daily directory={state.data} schedule={page === 'schedules'} />
      ) : page === 'centres' ? (
        <Centres {...props} />
      ) : page === 'services' ? (
        <Services {...props} />
      ) : page === 'users' || page === 'events' ? (
        <Records page={page} hospitals={state.data.hospitals} />
      ) : (
        <Reports full={page === 'reports'} />
      )}
      <Demo />
    </div>
  )
}
