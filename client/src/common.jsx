import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
} from 'lucide-react'
export const Context = createContext(null)
export const useApp = () => useContext(Context)
export const base = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000'
export const token = () => sessionStorage.getItem('session')
export async function api(path, body, method = body ? 'POST' : 'GET', key) {
  const auth = token()
  const r = await fetch(base + '/api/' + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000),
  })
  const data = await r.json()
  if (!r.ok) {
    if (r.status === 401 && auth && token() === auth) window.dispatchEvent(new Event('expired'))
    throw Object.assign(Error(data.error || 'Request failed'), { status: r.status })
  }
  return data
}
export function useData(path, period = 0) {
  const [result, set] = useState({}),
    [count, reload] = useState(0)
  const seq = useRef(0)
  useEffect(() => {
    if (!path) return
    let live = true
    async function load() {
      const run = ++seq.current
      try {
        const data = await api(path)
        if (live && seq.current === run) set({ path, data })
      } catch (e) {
        if (live && seq.current === run) set({ path, error: e.message })
      }
    }
    load()
    const timer = period && setInterval(load, period)
    return () => {
      clearInterval(timer)
      live = false
    }
  }, [path, count, period])
  return { ...(path && result.path === path ? result : {}), refresh: () => reload((n) => n + 1) }
}
export function Pending({ state }) {
  return state.error ? (
    <section className="panel">
      <ErrorBox message={state.error} />
      <button className="secondary" onClick={state.refresh}>
        Try again
      </button>
    </section>
  ) : (
    <div role="status" className="skeleton animate-pulse">
      <span className="sr-only">Loading…</span>
    </div>
  )
}
export function ErrorBox({ message }) {
  return message ? (
    <p className="error" role="alert">
      <AlertCircle size={18} />
      {message}
    </p>
  ) : null
}
export function useAction() {
  const [busy, set] = useState(false),
    [error, fail] = useState('')
  const { toast } = useApp()
  async function run(fn, message) {
    if (busy) return
    set(true)
    fail('')
    try {
      await fn()
      if (message) toast(message)
    } catch (e) {
      fail(e.message)
    } finally {
      set(false)
    }
  }
  return { run, busy, error, fail }
}
export function Save({ busy, children, ...rest }) {
  return (
    <button className="primary" disabled={busy} {...rest}>
      {busy ? (
        <>
          <LoaderCircle className="animate-spin" />
          Saving…
        </>
      ) : (
        children
      )}
    </button>
  )
}
export const fmt = (day, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(day + 'T12:00:00+05:30').toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    ...options,
  })
export const hour = (t) =>
  (Number(t.slice(0, 2)) % 12 || 12) + t.slice(2) + (Number(t.slice(0, 2)) < 12 ? ' AM' : ' PM')
export const offset = (day, n) => new Date(+new Date(day) + 86400000 * n).toISOString().slice(0, 10)
export const service = (c) => c.service.name + (c.department ? ' · ' + c.department : '')
export function Status({ value }) {
  return (
    <span className="badge" data-status={value}>
      {value}
    </span>
  )
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <CalendarDays />
      {children}
    </div>
  )
}
export function Pager({ page, set, total, limit = 20 }) {
  return total > limit ? (
    <div className="row justify-end">
      <button aria-label="Previous page" disabled={page === 1} onClick={() => set(page - 1)}>
        <ChevronLeft />
      </button>
      {page} / {Math.ceil(total / limit)}
      <button aria-label="Next page" disabled={page * limit >= total} onClick={() => set(page + 1)}>
        <ChevronRight />
      </button>
    </div>
  ) : null
}
export function Theme() {
  const [mode, set] = useState(localStorage.getItem('theme') || 'system')
  const Icon = { light: Sun, dark: Moon, system: Monitor }[mode] || Monitor
  return (
    <label className="theme" title={'Theme · ' + mode}>
      <Icon />
      <select
        aria-label="Theme"
        value={mode}
        onChange={(e) => {
          localStorage.setItem('theme', e.target.value)
          set(e.target.value)
          window.dispatchEvent(new Event('theme'))
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  )
}
export const Demo = () => (
  <p className="demo">
    <ShieldCheck />
    Academic demo only. Services and times are simulated. No booking is sent to a hospital.
  </p>
)
export const Logo = () => (
  <Link className="logo" to="/">
    <svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="13" fill="#087b73" />
      <path
        d="M7 20H14L18 11L23 29L27 20H33"
        stroke="white"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
    Care<span>Flow</span>
  </Link>
)
