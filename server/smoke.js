import { chromium } from 'playwright'
import { preview } from 'vite'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import { replica } from './replica.js'
import { connect, Hospital } from './models.js'
import { seed, provision } from './seed.js'
import { at } from './time.js'
import { server } from './app.js'
let db, app, site, browser, page
const origin = 'http://127.0.0.1:4173'
const errors = []
const pass = randomBytes(16).toString('hex')
const click = (p, text) => p.getByText(text, { exact: true }).first().click()
const wait = (p, text) => p.getByText(text, { exact: true }).first().waitFor()
async function screenshot(p, name) {
  await p.waitForTimeout(400)
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    name + ' horizontal overflow',
  )
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png', fullPage: true })
}
async function tab(width) {
  const p = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: 'light' })
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.error('Browser:', m.text().slice(0, 180))
  })
  return p
}
async function login(p, role) {
  await p.goto(origin + '/login')
  await p.getByLabel('Email address').fill(role + '@example.test')
  await p.getByLabel('Password').fill(pass)
  await p.locator('form button').click()
  await p.waitForURL('**/dashboard')
}
try {
  db = await replica()
  await connect(db.getUri('smoke'))
  await seed()
  for (const role of ['admin', 'staff'])
    await provision(role + '@example.test', pass, role, [
      (await Hospital.findOne({ code: 'CFK01' })).id,
    ])
  app = server({
    origins: [origin],
    secret: randomBytes(40),
    clock: () => at('2026-12-22', '08:15'),
  })
  app.listen(4000, '127.0.0.1')
  await once(app, 'listening')
  assert.equal((await fetch('http://127.0.0.1:4000/health')).status, 200)
  site = await preview({
    root: 'client',
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  })
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  page = await tab(1440)
  await page.goto(origin)
  await wait(page, 'Apollo Hospitals')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('logo')), true)
  await screenshot(page, 'desktop')
  await page.setViewportSize({ width: 768, height: 1024 })
  await screenshot(page, 'tablet')
  await page.getByLabel('Theme').selectOption('dark')
  await page.reload()
  await wait(page, 'Apollo Hospitals')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await screenshot(page, 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Theme').selectOption('system')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await screenshot(page, 'mobile')
  await page.getByLabel('Search hospital or area').fill('Apollo')
  await click(page, 'Book')
  await click(page, 'New patient? Create account')
  await page.getByLabel('Full name').fill('Demo Patient')
  await page.getByLabel('Email address').fill('patient@example.test')
  await page.getByLabel('Password').fill(pass)
  await page.locator('form button').click()
  await page.getByRole('button', { name: 'General consultation' }).focus()
  await page.keyboard.press('Enter')
  await click(page, 'Continue')
  await page.getByRole('button', { name: /^9:00 AM/ }).click()
  await screenshot(page, 'slots')
  await click(page, 'Review details')
  await click(page, 'Confirm booking')
  await wait(page, 'Booking confirmed')
  await wait(page, 'CFK01-20261222-0001')
  await page.reload()
  await wait(page, 'Live')
  await screenshot(page, 'token')
  const staff = await tab(1280)
  await login(staff, 'staff')
  await wait(staff, 'Demo Patient')
  await screenshot(staff, 'staff')
  await click(staff, 'Check in')
  await wait(page, 'Checked in and waiting.')
  await click(staff, 'Call next & start')
  await wait(page, 'In Consultation')
  await click(staff, 'Complete')
  await wait(page, 'Completed')
  await page.goto(origin + '/hospitals')
  await click(page, 'Book')
  await click(page, 'General consultation')
  await click(page, 'Continue')
  await page.getByRole('button', { name: /^10:00 AM/ }).click()
  await click(page, 'Review details')
  await click(page, 'Confirm booking')
  await wait(page, 'CFK01-20261222-0002')
  await click(page, 'Reschedule')
  await click(page, 'General consultation')
  await click(page, 'Continue')
  await page.getByRole('button', { name: /^11:00 AM/ }).click()
  await click(page, 'Review details')
  await click(page, 'Confirm booking')
  await wait(page, 'CFK01-20261222-0003')
  await wait(page, 'View original appointment')
  await click(page, 'Cancel visit')
  await click(page, 'Confirm cancellation')
  await wait(page, 'Cancelled')
  await page.goto(origin + '/appointments')
  await click(page, 'past')
  await wait(page, 'CFK01-20261222-0002')
  await page.goto(origin + '/notifications')
  await click(page, 'Mark all read')
  await wait(page, 'Marked as read')
  await click(staff, 'Schedules')
  await wait(staff, 'Save schedule')
  await click(staff, 'Save schedule')
  await wait(staff, 'Schedule saved')
  const admin = await tab(1280)
  await login(admin, 'admin')
  await wait(admin, 'Admin overview')
  await admin.locator('.recharts-surface').first().waitFor()
  await screenshot(admin, 'admin')
  for (const [path, expected] of [
    ['users', 'Update access'],
    ['centres', 'Add hospital'],
    ['services', 'Assign service'],
    ['events', 'Record'],
    ['reports', 'Appointment reports'],
  ]) {
    await admin.goto(origin + '/' + path)
    await admin.getByText(expected).first().waitFor()
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS health, three layouts, keyboard, themes, registration, booking, refresh, live staff queue, rescheduling, cancellation, history, notifications, schedules and admin routes',
  )
} catch (e) {
  console.error(e.message, errors)
  if (page) console.error((await page.locator('body').innerText()).slice(0, 650))
  process.exitCode = 1
} finally {
  await browser?.close()
  await site?.close()
  app?.close()
  await mongoose.disconnect()
  await db?.stop()
}
