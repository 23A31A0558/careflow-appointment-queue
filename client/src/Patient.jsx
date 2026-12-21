import { useState, useEffect, useRef } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { io } from 'socket.io-client'
import {
  CalendarPlus,
  CalendarDays,
  Stethoscope,
  Microscope,
  Syringe,
  BriefcaseMedical,
  UserRound,
  ClipboardList,
  Check,
  CircleCheck,
  ArrowRight,
  ChevronRight,
  Radio,
  WifiOff,
  Clock3,
  CheckCheck,
} from 'lucide-react'
import {
  api,
  base,
  token,
  useData,
  useAction,
  useApp,
  Pending,
  ErrorBox,
  Demo,
  Save,
  fmt,
  hour,
  offset,
  service,
  Status,
  Pager,
  Empty,
} from './common'
const icons = {
  'General consultation': Stethoscope,
  'Specialist consultation': UserRound,
  'Follow-up visit': ClipboardList,
  'Diagnostics / lab visit': Microscope,
  Vaccination: Syringe,
}
const policy =
  'Cancel or reschedule a confirmed visit more than 30 minutes before it starts. Staff check you in on the day of your visit.'
function Summary({ hospital, config, day, time }) {
  const { user } = useApp()
  return (
    <dl>
      {[
        ['Patient', user.name + ' · ' + user.email],
        ['Hospital', hospital.name],
        ['Purpose', service(config)],
        ['Appointment', fmt(day) + ' · ' + hour(time) + ' IST'],
      ].map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Booking() {
  const { dir } = useApp(),
    { id } = useParams(),
    [query] = useSearchParams()
  const original = query.get('replace')
  if (!dir.data) return <Pending state={dir} />
  const hospital = dir.data.hospitals.find((h) => h._id === id)
  if (!hospital) return <Link to="/hospitals">Hospital unavailable. Choose another hospital.</Link>
  return (
    <Wizard
      hospital={hospital}
      configs={dir.data.configs.filter((c) => c.hospital === id)}
      today={dir.data.today}
      original={original}
    />
  )
}
function Wizard({ hospital, configs, today, original }) {
  const nav = useNavigate(),
    { busy, error, run, fail } = useAction()
  const [step, go] = useState(1),
    [purpose, choose] = useState(''),
    [cid, select] = useState(''),
    [day, date] = useState(today),
    [time, pick] = useState('')
  const key = useRef(null)
  const choices = configs.filter((c) => c.service.name === purpose)
  const cfg = choices.find((c) => c._id === cid)
  const state = useData(cfg && day ? 'slots?config=' + cid + '&day=' + day : null, 15000)
  const available = state.data?.slots.find((s) => s.time === time)?.status
  function reset() {
    pick('')
    key.current = null
    fail('')
  }
  useEffect(() => {
    if (step > 1 && !cfg) {
      go(1)
      fail('This service changed. Select again.')
      pick('')
    }
    if (time && state.data && available !== 'Available' && !busy) {
      pick('')
      go(2)
      fail('This time is no longer available. Choose another slot.')
    }
  }, [state.data, available, time, busy, cfg, step])
  function confirm() {
    const body = { config: cid, day, time }
    key.current ??= crypto.randomUUID()
    run(async () => {
      try {
        const a = await api(
          original ? 'appointments/' + original + '/reschedule' : 'appointments',
          body,
          'POST',
          key.current,
        )
        nav('/confirmed/' + a._id, { replace: true })
      } catch (e) {
        if (e.status === 409) {
          reset()
          go(2)
          state.refresh()
        }
        throw e
      }
    })
  }
  return (
    <div className="stack">
      <div>
        <h2>{original ? 'Reschedule visit' : 'Book appointment'}</h2>
        <p>
          {hospital.name} · {hospital.locality}
        </p>
      </div>
      <ol className="steps">
        {['Hospital', 'Purpose', 'Date & time', 'Review'].map((s, i) => (
          <li
            key={s}
            className={i <= step ? 'current' : ''}
            aria-current={step === i ? 'step' : undefined}
          >
            <span>{i < step ? <Check /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <section className="panel stack">
        {step === 1 && (
          <>
            <h3>What is your visit for?</h3>
            <div className="options">
              {[...new Set(configs.map((c) => c.service.name))].map((s) => {
                const Icon = icons[s] || BriefcaseMedical
                return (
                  <button
                    key={s}
                    aria-pressed={purpose === s}
                    onClick={() => {
                      choose(s)
                      reset()
                      const list = configs.filter((c) => c.service.name === s)
                      select(list.length === 1 ? list[0]._id : '')
                    }}
                  >
                    <Icon />
                    {s}
                    {purpose === s && <CircleCheck className="ml-auto" />}
                  </button>
                )
              })}
            </div>
            {choices.some((c) => c.department) && (
              <label>
                Department
                <select
                  value={cid}
                  onChange={(e) => {
                    select(e.target.value)
                    reset()
                  }}
                >
                  <option value="">Select department</option>
                  {choices.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.department || 'General'}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {step === 2 && cfg && (
          <>
            <div className="between">
              <h3>{service(cfg)}</h3>
              <label>
                Visit date
                <input
                  type="date"
                  required
                  min={today}
                  max={offset(today, 60)}
                  value={day}
                  onChange={(e) => {
                    date(e.target.value)
                    reset()
                  }}
                />
              </label>
            </div>
            <div className="dates">
              {Array.from({ length: 7 }, (_, i) => offset(today, i)).map((d) => (
                <button
                  key={d}
                  aria-pressed={day === d}
                  onClick={() => {
                    date(d)
                    reset()
                  }}
                >
                  <small>{d === today ? 'Today' : fmt(d, { weekday: 'short' })}</small>
                  {fmt(d, { day: 'numeric', month: 'short' })}
                </button>
              ))}
            </div>
            <h3>Choose a time · IST</h3>
            {!day || day < today || day > offset(today, 60) ? (
              <p>Choose a date in the next 60 days.</p>
            ) : !state.data ? (
              <Pending state={state} />
            ) : (
              <div className="slots">
                {state.data.slots.map((s) => (
                  <button
                    className="slot"
                    disabled={s.status !== 'Available'}
                    aria-pressed={time === s.time}
                    key={s.time}
                    onClick={() => {
                      reset()
                      pick(s.time)
                    }}
                  >
                    {hour(s.time)}
                    <small>{s.status === 'Available' ? s.remaining + ' left' : s.status}</small>
                  </button>
                ))}
              </div>
            )}
            <small>
              Availability updates every 15 seconds. Times are based on the hospital clock.
            </small>
          </>
        )}
        {step === 3 && cfg && time && (
          <>
            <h3>Review your visit</h3>
            <Summary hospital={hospital} config={cfg} day={day} time={time} />
            <p>{policy}</p>
            {original && (
              <p>Your original token will be cancelled once the replacement is confirmed.</p>
            )}
          </>
        )}
        <Demo />
        <ErrorBox message={error} />
        <div className="between">
          {step === 1 ? (
            <Link to={original ? '/visit/' + original : '/hospitals'}>Back</Link>
          ) : (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                go(step - 1)
                fail('')
              }}
            >
              Back
            </button>
          )}
          {step === 3 ? (
            <Save
              busy={busy}
              disabled={busy || !cfg || available !== 'Available'}
              onClick={confirm}
            >
              Confirm booking <Check />
            </Save>
          ) : (
            <button
              className="primary"
              disabled={!cfg || (step === 2 && (!time || available !== 'Available'))}
              onClick={() => {
                go(step + 1)
                fail('')
              }}
            >
              {step === 1 ? 'Continue' : 'Review details'}
              <ArrowRight />
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
export function Visits({ dashboard }) {
  const { user } = useApp()
  const [view, change] = useState('upcoming'),
    [page, set] = useState(1)
  const state = useData('appointments?view=' + view + '&page=' + page, 15000)
  return (
    <div className="stack">
      <div className="between">
        <div>
          <h2>{dashboard ? 'Hello, ' + user.name.split(' ')[0] : 'My appointments'}</h2>
          <p>
            {dashboard
              ? 'Here are your upcoming visits.'
              : 'Open a visit to see its token and queue.'}
          </p>
        </div>
        <Link className="primary" to="/hospitals">
          <CalendarPlus />
          Book a visit
        </Link>
      </div>
      {!dashboard && (
        <div className="tabs">
          {['upcoming', 'past'].map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                change(v)
                set(1)
              }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      {!state.data ? (
        <Pending state={state} />
      ) : (
        <>
          {!state.data.items.length && (
            <Empty>
              No {view} appointments. <Link to="/hospitals">Explore hospitals</Link>
            </Empty>
          )}
          {state.data.items.map((a) => (
            <Link className="panel between visit" key={a._id} to={'/visit/' + a._id}>
              <div className="stack tight">
                <Status value={a.status} />
                <h3>{a.hospital.name}</h3>
                <p>{service(a.config)}</p>
                <small>{a.token}</small>
              </div>
              <div className="row">
                <CalendarDays />
                {fmt(a.day)} · {hour(a.time)} IST
                <ChevronRight />
              </div>
            </Link>
          ))}
          <Pager page={page} set={set} total={state.data.total} />
        </>
      )}
      {dashboard && (
        <Link to="/notifications">
          View notifications <ArrowRight />
        </Link>
      )}
      <Demo />
    </div>
  )
}
export function Visit({ confirmed }) {
  const { id } = useParams(),
    state = useData('appointments/' + id, 15000),
    { busy, error, run } = useAction()
  const [live, setLive] = useState(false),
    dialog = useRef(null)
  useEffect(() => {
    const socket = io(base, { auth: { token: token() } })
    socket.on('connect', () => {
      setLive(true)
      state.refresh()
    })
    socket.on('disconnect', () => setLive(false))
    socket.on('refresh', state.refresh)
    return () => socket.disconnect()
  }, [id])
  if (!state.data) return <Pending state={state} />
  const { appointment: a, queue: q } = state.data
  const active = ['Confirmed', 'Checked In', 'In Consultation'].includes(a.status)
  return (
    <div className="stack narrow">
      {confirmed && a.status === 'Confirmed' && (
        <motion.div className="success" initial={{ scale: 0.96 }} animate={{ scale: 1 }}>
          <CircleCheck />
          Booking confirmed
        </motion.div>
      )}
      <section className="panel stack">
        <div className="between">
          <small>YOUR DEMO TOKEN</small>
          <Status value={a.status} />
        </div>
        <h2 className="token">{a.token}</h2>
        <Summary {...a} />
        {a.original && <Link to={'/visit/' + a.original}>View original appointment</Link>}
        {a.replacement && <Link to={'/visit/' + a.replacement}>View replacement appointment</Link>}
      </section>
      {active && (
        <section className="panel stack">
          <div className="between">
            <h3>Queue tracker</h3>
            {live ? (
              <span className="badge">
                <Radio />
                Live
              </span>
            ) : (
              <span className="badge" data-status="Checked In">
                <WifiOff />
                Reconnecting · 15s refresh
              </span>
            )}
          </div>
          <p aria-live="polite">
            {q.past
              ? 'This session has ended.'
              : !q.active
                ? 'Queue opens on your appointment date.'
                : a.status === 'Confirmed'
                  ? 'Waiting for staff check-in at the hospital.'
                  : a.status === 'In Consultation'
                    ? 'It’s your turn. Consultation started.'
                    : 'Checked in and waiting.'}{' '}
            {q.paused && 'Queue paused.'}
          </p>
          {q.ahead !== null && (
            <div className="stats">
              <div>
                <strong>{q.ahead}</strong>People ahead
              </div>
              {!q.paused && a.status === 'Checked In' && (
                <div>
                  <strong>{q.ahead * a.config.minutes} min</strong>Estimated wait
                </div>
              )}
            </div>
          )}
          {a.status === 'Checked In' && (
            <small>
              Estimated using {a.config.minutes} min per visit. Delays can change your wait.
            </small>
          )}
          <small>
            <Clock3 /> Updated{' '}
            {new Date(q.updated).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
          </small>
          <p>{policy}</p>
          {q.canChange && (
            <div className="row">
              <Link className="secondary" to={'/book/' + a.hospital._id + '?replace=' + id}>
                Reschedule
              </Link>
              <button className="danger" onClick={() => dialog.current.showModal()}>
                Cancel visit
              </button>
            </div>
          )}
          <dialog ref={dialog}>
            <h3>Cancel this appointment?</h3>
            <p>This releases your slot and retires your token.</p>
            <div className="row">
              <button className="secondary" onClick={() => dialog.current.close()}>
                Keep visit
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('appointments/' + id + '/cancel', {})
                    dialog.current.close()
                    state.refresh()
                  }, 'Appointment cancelled')
                }
              >
                Confirm cancellation
              </button>
            </div>
            <ErrorBox message={error} />
          </dialog>
        </section>
      )}
      <Link to="/appointments">
        All appointments <ArrowRight />
      </Link>
      <Demo />
    </div>
  )
}
export function Notifications() {
  const [page, set] = useState(1),
    state = useData('notifications?page=' + page, 15000),
    { run, busy, error } = useAction()
  return (
    <div className="stack">
      <div className="between">
        <h2>Notifications</h2>
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api('notifications/read', {})
              state.refresh()
            }, 'Marked as read')
          }
        >
          <CheckCheck />
          Mark all read
        </button>
      </div>
      <ErrorBox message={error} />
      {!state.data ? (
        <Pending state={state} />
      ) : (
        <>
          {!state.data.items.length && <Empty>No updates yet.</Empty>}
          {state.data.items.map((n) => (
            <Link className="panel between" key={n._id} to={'/visit/' + n.appointment}>
              {n.message}
              {!n.read && <Status value="New" />}
            </Link>
          ))}
          <Pager page={page} set={set} total={state.data.total} />
        </>
      )}
    </div>
  )
}
