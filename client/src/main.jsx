import { useState, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useLocation,
  useParams,
  Navigate,
} from 'react-router-dom'
import { motion, MotionConfig } from 'framer-motion'
import {
  ArrowRight,
  MapPin,
  Hospital,
  Building2,
  Landmark,
  Search,
  CalendarDays,
  LayoutDashboard,
  CalendarPlus,
  Users,
  UserRound,
  Bell,
  LogOut,
  Menu,
  X,
  ClipboardList,
  ChartNoAxesColumn,
  Stethoscope,
  History,
  Clock3,
  ExternalLink,
  ListOrdered,
  TicketCheck,
} from 'lucide-react'
import {
  Context,
  useApp,
  useAction,
  useData,
  api,
  token,
  Save,
  Logo,
  Theme,
  ErrorBox,
  Pending,
  Demo,
} from './common'
import Artwork from './Artwork'
import { Booking, Visit, Visits, Notifications } from './Patient'
import '@fontsource-variable/manrope'
import '@fontsource-variable/inter'
import './style.css'
const Manage = lazy(() => import('./Manage'))
function Directory({ home = false }) {
  const { dir, user } = useApp()
  const [query, search] = useState(''),
    [purpose, filter] = useState('')
  const { hospitals, configs } = dir.data || {}
  const services = (cfg) => [...new Set(cfg.map((c) => c.service.name))]
  const matches = hospitals?.filter(
    (h) =>
      (h.name + ' ' + h.locality).toLowerCase().includes(query.toLowerCase().trim()) &&
      (!purpose || configs.some((c) => c.hospital === h._id && c.service.name === purpose)),
  )
  return (
    <>
      {home && (
        <div className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <MapPin /> Kakinada, Andhra Pradesh
            </div>
            <h1>
              Your hospital visit,
              <br />
              <em>on your time.</em>
            </h1>
            <p>
              Find a hospital, book a time slot and follow your place in the queue from anywhere.
            </p>
            <div className="row">
              <Link className="primary" to="/hospitals">
                <CalendarPlus />
                Book appointment
              </Link>
              <Link className="plain" to="/appointments">
                Track my queue <ArrowRight />
              </Link>
            </div>
          </div>
          <Artwork />
        </div>
      )}
      <div className="between directory-head">
        <div>
          <h2>{home ? 'Hospitals in Kakinada' : 'Find a hospital'}</h2>
          <p>Explore local hospitals and demo appointment slots.</p>
        </div>
        <div className="row filters">
          <label className="search">
            <Search />
            <input
              placeholder="Search hospital or area"
              aria-label="Search hospital or area"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter services"
            value={purpose}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All services</option>
            {services(configs || []).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>
      {!hospitals ? (
        <Pending state={dir} />
      ) : !matches.length ? (
        <div className="panel">
          No matching hospitals.{' '}
          <button
            onClick={() => {
              filter('')
              search('')
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="cards">
          {matches.map((h) => {
            const list = services(configs.filter((c) => c.hospital === h._id))
            const Icon = { CFK01: Hospital, CFK02: Building2, CFK03: Landmark }[h.code] || Hospital
            return (
              <article className="panel hospital" key={h._id}>
                <div className="between">
                  <span className="icon">
                    <Icon />
                  </span>
                  <span className="tag">Demo availability</span>
                </div>
                <h3>{h.name}</h3>
                <p className="location">
                  <MapPin />
                  {h.locality}
                </p>
                <div className="chips">
                  {list.length
                    ? list.map((s) => <span key={s}>{s}</span>)
                    : 'No services scheduled'}
                </div>
                <div className="between card-actions">
                  <Link to={'/hospital/' + h._id}>View details</Link>
                  {!!list.length && (!user || user.role === 'patient') && (
                    <Link className="soft" to={'/book/' + h._id}>
                      Book <ArrowRight />
                    </Link>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
      <Demo />
      {home && (
        <section id="how">
          <h2>How it works</h2>
          <div className="cards">
            {[
              [
                CalendarDays,
                'Choose a time',
                'Select a hospital, purpose and available time in IST.',
              ],
              [
                TicketCheck,
                'Save your token',
                'Review the details and confirm to get your unique token.',
              ],
              [
                ListOrdered,
                'Follow your queue',
                'After staff check you in, see how many people are ahead.',
              ],
            ].map(([Icon, title, detail]) => (
              <div key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
function Details() {
  const { dir, user } = useApp(),
    { id } = useParams()
  if (!dir.data) return <Pending state={dir} />
  const h = dir.data.hospitals.find((h) => h._id === id)
  if (!h) return <Navigate to="/hospitals" />
  const options = dir.data.configs.filter((c) => c.hospital === id)
  return (
    <div className="narrow stack">
      <Link to="/hospitals">Hospitals / Details</Link>
      <section className="panel stack">
        <span className="icon">
          <Hospital />
        </span>
        <h2>{h.name}</h2>
        <p>{h.locality}</p>
        {h.source && (
          <a href={h.source} target="_blank" rel="noreferrer">
            Directory source <ExternalLink />
          </a>
        )}
        <h3>Demo services</h3>
        {[...new Set(options.map((c) => c.service.name))].map((s) => (
          <div className="item" key={s}>
            {s}
          </div>
        ))}
        <Demo />
        {!!options.length && (!user || user.role === 'patient') && (
          <Link className="primary" to={'/book/' + id}>
            Book appointment <ArrowRight />
          </Link>
        )}
      </section>
    </div>
  )
}
function Auth({ register }) {
  const { setUser, user } = useApp(),
    { state } = useLocation(),
    { run, error, busy } = useAction()
  if (user)
    return (
      <Navigate to={user.role === 'patient' && state?.from ? state.from : '/dashboard'} replace />
    )
  function submit(e) {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.target))
    run(async () => {
      const { user, token } = await api(register ? 'register' : 'login', form)
      sessionStorage.setItem('session', token)
      setUser(user)
    })
  }
  return (
    <form onSubmit={submit} className="panel stack auth">
      <span className="icon">
        <UserRound />
      </span>
      <h2>{register ? 'Create patient account' : 'Welcome back'}</h2>
      <p>
        {register
          ? 'Use sample details for this academic demo.'
          : 'Sign in to your CareFlow account.'}
      </p>
      {register && (
        <label>
          Full name
          <input name="name" autoComplete="name" required minLength="2" maxLength="90" />
        </label>
      )}
      <label>
        Email address
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength="10"
          maxLength="72"
          autoComplete={register ? 'new-password' : 'current-password'}
          required
        />
      </label>
      {register && <small>Use 10 or more characters, up to 72 bytes.</small>}
      <ErrorBox message={error} />
      <Save busy={busy}>
        {register ? 'Create account' : 'Sign in'} <ArrowRight />
      </Save>
      <Link to={register ? '/login' : '/register'} state={state}>
        {register ? 'Already registered? Sign in' : 'New patient? Create account'}
      </Link>
    </form>
  )
}
function Profile() {
  const { user, setUser } = useApp(),
    { run, error, busy } = useAction()
  return (
    <form
      className="panel stack narrow"
      onSubmit={(e) => {
        e.preventDefault()
        const name = e.target.elements.name.value
        run(async () => setUser(await api('me', { name }, 'PATCH')), 'Profile updated')
      }}
    >
      <h2>My profile</h2>
      <p>
        {user.email} · {user.role}
      </p>
      <label>
        Full name
        <input required name="name" minLength="2" maxLength="90" defaultValue={user.name} />
      </label>
      <ErrorBox message={error} />
      <Save busy={busy}>Save changes</Save>
    </form>
  )
}
const menus = {
  patient: [
    ['dashboard', 'Overview', LayoutDashboard],
    ['hospitals', 'Book a visit', CalendarPlus],
    ['appointments', 'My appointments', CalendarDays],
    ['notifications', 'Notifications', Bell],
  ],
  staff: [
    ['dashboard', 'Daily queue', ListOrdered],
    ['schedules', 'Schedules', Clock3],
  ],
  admin: [
    ['dashboard', 'Overview', LayoutDashboard],
    ['centres', 'Hospitals', Hospital],
    ['services', 'Services', Stethoscope],
    ['users', 'Users & staff', Users],
    ['queue', 'Daily queue', ClipboardList],
    ['schedules', 'Schedules', Clock3],
    ['reports', 'Reports', ChartNoAxesColumn],
    ['events', 'Audit events', History],
  ],
}
function Private() {
  const { user } = useApp(),
    loc = useLocation()
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />
  const page = loc.pathname.slice(1)
  if (page === 'profile') return <Profile />
  if (
    !menus[user.role].some((m) => m[0] === page) &&
    !(user.role === 'patient' && /^(book|visit|confirmed)\//.test(page))
  )
    return <Navigate to="/dashboard" replace />
  if (user.role !== 'patient')
    return (
      <Suspense fallback={<div className="skeleton" />}>
        <Manage page={page} />
      </Suspense>
    )
  return (
    <Routes>
      <Route path="/dashboard" element={<Visits dashboard />} />
      <Route path="/appointments" element={<Visits />} />
      <Route path="/book/:id" element={<Booking />} />
      <Route path="/visit/:id" element={<Visit />} />
      <Route path="/confirmed/:id" element={<Visit confirmed />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="*" element={<Navigate to="/dashboard" />} />
    </Routes>
  )
}
function App() {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(!token()),
    [open, toggle] = useState(false),
    [message, toast] = useState('')
  const dir = useData('directory', 30000),
    loc = useLocation(),
    nav = useNavigate()
  useEffect(() => {
    function clear() {
      sessionStorage.removeItem('session')
      setUser(null)
    }
    window.addEventListener('expired', clear)
    if (token())
      api('me')
        .then(setUser)
        .catch(clear)
        .finally(() => setReady(true))
    return () => window.removeEventListener('expired', clear)
  }, [])
  useEffect(() => {
    toggle(false)
    if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [loc])
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => toast(''), 3200)
      return () => clearTimeout(t)
    }
  }, [message])
  if (!ready) return <div className="skeleton" />
  const logout = async () => {
    try {
      await api('logout', {})
    } catch {
      toast('Signed out locally')
    }
    sessionStorage.removeItem('session')
    setUser(null)
    nav('/login')
  }
  const privatePage = user && loc.pathname !== '/'
  const sidebar = user && (
    <aside>
      <small>{user.role} workspace</small>
      {[...menus[user.role], ['profile', 'Profile', UserRound]].map(([url, title, Icon]) => (
        <NavLink to={'/' + url} key={url}>
          <Icon />
          {title}
        </NavLink>
      ))}
      <button onClick={logout}>
        <LogOut />
        Sign out
      </button>
    </aside>
  )
  const links = (
    <>
      <NavLink to="/">Home</NavLink>
      <NavLink to="/hospitals">Hospitals</NavLink>
      <Link to="/#how">How it works</Link>
    </>
  )
  return (
    <Context.Provider value={{ user, setUser, dir, toast }}>
      <MotionConfig reducedMotion="user">
        <header>
          <div className="wrap between">
            <Logo />
            <nav>{links}</nav>
            <div className="row">
              <Theme />
              {user ? (
                <Link className="primary" to="/dashboard">
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link className="login" to="/login">
                    Sign in
                  </Link>
                  <Link className="primary" to="/register">
                    Get started <ArrowRight />
                  </Link>
                </>
              )}
              <button
                className="mobile"
                aria-label="Menu"
                aria-expanded={open}
                onClick={() => toggle(!open)}
              >
                {open ? <X /> : <Menu />}
              </button>
            </div>
          </div>
          {open && (
            <div className="mobile dropdown">
              {links}
              {user ? sidebar : <Link to="/login">Sign in</Link>}
            </div>
          )}
        </header>
        <div className={'wrap content ' + (privatePage ? 'workspace' : '')}>
          {privatePage && sidebar}
          <main>
            {privatePage && (
              <div className="crumb">
                <Link to="/dashboard">{user.role}</Link> /{' '}
                {menus[user.role].find((m) => '/' + m[0] === loc.pathname)?.[1] ||
                  loc.pathname.split('/')[1]}
              </div>
            )}
            <motion.div
              key={loc.pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <Routes>
                <Route path="/" element={<Directory home />} />
                <Route path="/hospitals" element={<Directory />} />
                <Route path="/hospital/:id" element={<Details />} />
                <Route path="/login" element={<Auth />} />
                <Route path="/register" element={<Auth register />} />
                <Route path="/*" element={<Private />} />
              </Routes>
            </motion.div>
          </main>
        </div>
        <footer className="wrap between">
          <Logo />
          <small>Kakinada · Academic demonstration · All times IST</small>
        </footer>
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </MotionConfig>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
