import { test, expect } from '@playwright/test'

const customerId = '55555555-5555-4555-8555-555555555555'
const customerRecordId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const barberAId = '33333333-3333-4333-8333-333333333333'
const barberBId = '44444444-4444-4444-8444-444444444444'
const haircutId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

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

test('Customer booking UI blocks a barber throughout a multi-day leave and restores availability after the range', async ({ page }) => {
  const bangkokDateOffset = days => {
    const date = new Date(Date.now() + days * 86400000)
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  }
  const leaveStart = bangkokDateOffset(1)
  const leaveEnd = bangkokDateOffset(2)
  const afterLeave = bangkokDateOffset(3)
  const availabilityDates = []

  await page.route('https://example.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
      'content-type': 'application/json',
    }
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }

    if (url.pathname === '/rest/v1/profiles') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify({
        id: customerId, full_name: 'Test Customer', phone: '0812345678',
        role: 'customer', is_active: true, avatar_url: null,
      }) })
      return
    }
    if (url.pathname === '/rest/v1/customers') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify({
        id: customerRecordId, auth_user_id: customerId,
        full_name: 'Test Customer', phone: '0812345678', email: 'customer@example.test',
      }) })
      return
    }
    if (url.pathname === '/rest/v1/services') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([{
        id: haircutId, name: 'Haircut', price_thb: 500, duration_minutes: 60,
      }]) })
      return
    }
    if (url.pathname === '/rest/v1/active_barbers') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify([
        { id: barberAId, full_name: 'Test Barber A', avatar_url: null },
        { id: barberBId, full_name: 'Test Barber B', avatar_url: null },
      ]) })
      return
    }
    if (url.pathname === '/rest/v1/rpc/get_public_booking_availability') {
      const { p_date: date } = request.postDataJSON()
      availabilityDates.push(date)
      const isOnLeave = date >= leaveStart && date <= leaveEnd
      await route.fulfill({ status: 200, headers, body: JSON.stringify(isOnLeave ? [{
        barber_id: barberAId,
        starts_at: `${date}T00:00:00+07:00`,
        ends_at: `${date}T23:59:59+07:00`,
        availability_status: 'CLOSED',
      }] : []) })
      return
    }
    if (url.pathname === '/rest/v1/shop_closed_dates' ||
        url.pathname === '/rest/v1/bookings' ||
        url.pathname === '/rest/v1/barber_time_blocks' ||
        url.pathname === '/rest/v1/barber_weekly_days_off') {
      await route.fulfill({ status: 200, headers, body: '[]' })
      return
    }
    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
    sessionStorage.setItem('mickey-splash-seen', '1')
  }, makeSession(customerId, 'customer@example.test'))

  // Keep this interaction test deterministic while also covering the reduced-motion accessibility path.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/booking')
  await expect(page.getByRole('heading', { name: 'All Barbers Schedule' })).toBeVisible()

  const barberASlot = (time) => page.getByRole('button', { name: `Test Barber A ${time} UNAVAILABLE` })
  const barberBSlot = (time) => page.getByRole('button', { name: `Test Barber B ${time} OPEN` })
  const openBookingDatePicker = async () => {
    const trigger = page.getByRole('button', { name: 'Choose booking date' })
    await expect(trigger).toBeVisible()
    // WebKit can report animated picker controls as perpetually unstable during the full suite.
    await trigger.click({ force: true })
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  }
  const chooseCalendarDay = async day => {
    const trigger = page.getByRole('button', { name: 'Choose booking date' })
    const dayButton = page.getByRole('dialog', { name: 'Choose a date' }).getByRole('button', { name: String(Number(day.slice(-2))), exact: true })
    await expect(dayButton).toBeVisible()
    await dayButton.click({ force: true })
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  }

  // First day of leave.
  await openBookingDatePicker()
  await chooseCalendarDay(leaveStart)
  await expect.poll(() => availabilityDates).toContain(leaveStart)
  await expect(barberASlot('10:00')).toBeDisabled()
  await expect(barberBSlot('10:00')).toBeEnabled()

  // Last day of the same leave range.
  await openBookingDatePicker()
  await chooseCalendarDay(leaveEnd)
  await expect.poll(() => availabilityDates).toContain(leaveEnd)
  await expect(barberASlot('10:00')).toBeDisabled()
  await expect(barberBSlot('10:00')).toBeEnabled()

  // The day after leave: Barber A is available again.
  await openBookingDatePicker()
  await chooseCalendarDay(afterLeave)
  await expect.poll(() => availabilityDates).toContain(afterLeave)
  await expect(page.getByRole('button', { name: 'Test Barber A 10:00 OPEN' })).toBeEnabled()
  await expect(barberBSlot('10:00')).toBeEnabled()

  // Verify the unaffected barber can proceed to the service selection dialog.
  await barberBSlot('10:00').click({ force: true })
  await expect(page.getByRole('dialog', { name: 'Booking Details' })).toBeVisible()
  await expect(page.getByLabel('Choose Service')).toHaveValue('')
  await expect(page.getByRole('dialog', { name: 'Booking Details' }).getByText('Test Barber B', { exact: true })).toBeVisible()
})
