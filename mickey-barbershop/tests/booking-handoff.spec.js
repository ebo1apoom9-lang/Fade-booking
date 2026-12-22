import { test, expect } from '@playwright/test'

const barberAId = '33333333-3333-4333-8333-333333333333'
const barberBId = '44444444-4444-4444-8444-444444444444'
const managerId = '22222222-2222-4222-8222-222222222222'
const bookingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function makeSession(userId, email) {
  const payload = Buffer.from(JSON.stringify({
    sub: userId, aud: 'authenticated', role: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000), email,
  })).toString('base64url')
  return {
    access_token: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.' + payload + '.test-signature',
    token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'test-refresh-token',
    user: {
      id: userId, aud: 'authenticated', role: 'authenticated', email,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z',
    },
  }
}

async function installBookingMocks(page, { userId, role, manager = false }) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())
  const booking = {
    id: bookingId,
    booking_code: 'FB-TEST-HANDOFF',
    service_name_snapshot: 'Haircut',
    price_thb_snapshot: 500,
    duration_minutes_snapshot: 60,
    starts_at: `${date}T16:00:00+07:00`,
    ends_at: `${date}T17:00:00+07:00`,
    status: 'Confirmed',
    payment_status: 'Unpaid',
    source: 'Online',
    barber_id: barberBId,
    customer: { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', full_name: 'Handoff Customer', phone: '0812345678' },
    barber: { full_name: 'Original Barber' },
    handled_by: null,
    payment_received_by: null,
    closed_by: null,
  }
  const workflowCalls = []

  await page.route('https://example.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
      'content-type': 'application/json',
    }
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }

    if (url.pathname === '/rest/v1/profiles') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify({
        id: userId, full_name: manager ? 'Test Manager' : 'Covering Barber',
        phone: null, role, is_active: true, avatar_url: null,
      }) })
      return
    }
    if (url.pathname === '/rest/v1/staff_permissions') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify(manager
        ? [{ permission_key: 'schedule.view', enabled: true }, { permission_key: 'schedule.manage', enabled: true }]
        : []) })
      return
    }
    if (url.pathname === '/rest/v1/services') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([{ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Haircut', price_thb: 500, duration_minutes: 60 }]) })
      return
    }
    if (url.pathname === '/rest/v1/active_barbers') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([
        { id: barberAId, full_name: 'Covering Barber', avatar_url: null },
        { id: barberBId, full_name: 'Original Barber', avatar_url: null },
      ]) })
      return
    }
    if (['/rest/v1/barber_time_blocks', '/rest/v1/barber_weekly_days_off', '/rest/v1/barber_leaves', '/rest/v1/shop_closed_dates'].includes(url.pathname)) {
      await route.fulfill({ status: 200, headers, body: '[]' })
      return
    }
    if (url.pathname === '/rest/v1/bookings' && request.method() === 'GET') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([booking]) })
      return
    }
    if (url.pathname === '/rest/v1/rpc/get_manager_booking_schedule') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([{
        ...booking,
        customer_name: booking.customer.full_name,
        customer_phone: booking.customer.phone,
        customer: undefined,
        barber_name: 'Original Barber',
        handled_by_name: booking.handled_by_name || null,
        payment_received_by_name: booking.payment_received_by_name || null,
        closed_by_name: booking.closed_by_name || null,
      }]) })
      return
    }
    if (url.pathname === '/rest/v1/rpc/staff_update_booking_workflow') {
      const args = request.postDataJSON()
      workflowCalls.push(args)
      if (args.p_action === 'claim') booking.handled_by = userId
      if (args.p_action === 'check_in') { booking.status = 'Checked In'; booking.handled_by ||= userId }
      if (args.p_action === 'start') { booking.status = 'In Progress'; booking.handled_by ||= userId }
      if (args.p_action === 'mark_paid') { booking.payment_status = 'Paid'; booking.payment_received_by = userId }
      if (args.p_action === 'complete') { booking.status = 'Completed'; booking.closed_by = userId }
      if (args.p_action === 'cancel') booking.status = 'Cancelled'
      await route.fulfill({ status: 200, headers, body: JSON.stringify(booking) })
      return
    }
    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
    sessionStorage.setItem('mickey-splash-seen', '1')
  }, makeSession(userId, `${role}@example.test`))

  return { booking, workflowCalls }
}

test('Barber can take a teammate booking, receive payment and close the job with their own actor ID', async ({ page }) => {
  const { workflowCalls } = await installBookingMocks(page, { userId: barberAId, role: 'barber' })
  await page.goto('/barber')
  await expect(page.getByRole('button', { name: 'Refresh Schedule' })).toBeEnabled()
  await expect(page.getByRole('button', { name: /Handoff Customer/ })).toBeVisible()
  await page.getByRole('button', { name: /Handoff Customer/ }).click({ force: true })
  await expect(page.getByRole('dialog', { name: 'Manage booking' })).toBeVisible()
  await page.getByRole('button', { name: 'Take this booking' }).click()
  await page.getByLabel('Change status').selectOption('Checked In')
  await page.getByLabel('Change status').selectOption('In Progress')
  await expect(page.getByRole('button', { name: 'Receive payment' })).toBeEnabled()
  await page.getByRole('button', { name: 'Receive payment' }).click({ force: true })
  await page.getByLabel('Change status').selectOption('Completed')

  await expect(page.getByLabel('Change status')).toHaveValue('Completed')
  expect(workflowCalls.map(call => call.p_action)).toEqual(['claim', 'check_in', 'start', 'mark_paid', 'complete'])
  expect(workflowCalls.every(call => !('actor_id' in call) && !('user_id' in call))).toBe(true)
})

test('Manager can open a teammate booking and record payment through the same checked workflow', async ({ page }) => {
  const { workflowCalls } = await installBookingMocks(page, { userId: managerId, role: 'manager', manager: true })
  await page.goto('/manager')
  await expect(page.getByRole('button', { name: 'Refresh Schedule' })).toBeEnabled()
  await expect(page.getByRole('button', { name: /Handoff Customer/ })).toBeVisible()
  await page.getByRole('button', { name: /Handoff Customer/ }).click({ force: true })
  await expect(page.getByRole('dialog', { name: 'Manage booking' })).toBeVisible()
  await page.getByRole('button', { name: 'Receive payment' }).click({ force: true })
  await expect.poll(() => workflowCalls.map(call => call.p_action)).toEqual(['mark_paid'])
  expect(workflowCalls.map(call => call.p_action)).toEqual(['mark_paid'])
  expect(workflowCalls[0]).toMatchObject({ p_booking_id: bookingId, p_action: 'mark_paid' })
  expect(workflowCalls[0]).not.toHaveProperty('actor_id')
})





test('Manager can claim, check in, start, receive payment and close a teammate booking', async ({ page }) => {
  const { workflowCalls } = await installBookingMocks(page, { userId: managerId, role: 'manager', manager: true })
  await page.goto('/manager')
  await expect(page.getByRole('button', { name: 'Refresh Schedule' })).toBeEnabled()
  await expect(page.getByRole('button', { name: /Handoff Customer/ })).toBeVisible()
  await page.getByRole('button', { name: /Handoff Customer/ }).click({ force: true })
  await expect(page.getByRole('dialog', { name: 'Manage booking' })).toBeVisible()
  await page.getByRole('button', { name: 'Take this booking' }).click()
  await page.getByLabel('Change status').selectOption('Checked In')
  await page.getByLabel('Change status').selectOption('In Progress')
  await expect(page.getByRole('button', { name: 'Receive payment' })).toBeEnabled()
  await page.getByRole('button', { name: 'Receive payment' }).click({ force: true })
  await page.getByLabel('Change status').selectOption('Completed')

  await expect(page.getByLabel('Change status')).toHaveValue('Completed')
  expect(workflowCalls.map(call => call.p_action)).toEqual(['claim', 'check_in', 'start', 'mark_paid', 'complete'])
  expect(workflowCalls.every(call => call.p_booking_id === bookingId && !('actor_id' in call) && !('user_id' in call))).toBe(true)
})
