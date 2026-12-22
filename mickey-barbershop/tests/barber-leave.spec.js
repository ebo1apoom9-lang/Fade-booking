import { test, expect } from '@playwright/test'

const ownerId = '11111111-1111-4111-8111-111111111111'
const barberId = '33333333-3333-4333-8333-333333333333'
const leaveId = '66666666-6666-4666-8666-666666666666'

function makeSession(userId, email) {
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    aud: 'authenticated',
    role: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    email,
  })).toString('base64url')

  return {
    access_token: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.' + payload + '.test-signature',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'test-refresh-token',
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00.000Z',
    },
  }
}

function bangkokDateOffset(days) {
  const date = new Date(Date.now() + days * 86400000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}

test('Owner can add, edit and delete Barber Leave without cancelling existing bookings', async ({ page }) => {
  const startDate = bangkokDateOffset(5)
  const endDate = bangkokDateOffset(6)
  const editedEndDate = bangkokDateOffset(7)
  let leaves = []
  let bookingUpdateRequests = 0
  let leaveInsertCount = 0
  let leaveUpdateCount = 0
  let leaveDeleteCount = 0

  await page.route('https://example.supabase.co/**', async route => {
    const request = route.request()
    const requestUrl = new URL(request.url())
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

    if (requestUrl.pathname === '/rest/v1/profiles') {
      await route.fulfill({
        status: 200, headers,
        body: JSON.stringify({
          id: ownerId, full_name: 'Test Owner', phone: null, role: 'owner',
          is_active: true, avatar_url: null,
        }),
      })
      return
    }

    if (requestUrl.pathname === '/rest/v1/active_barbers') {
      await route.fulfill({
        status: 200, headers,
        body: JSON.stringify([{ id: barberId, full_name: 'Test Barber', avatar_url: null }]),
      })
      return
    }

    if (requestUrl.pathname === '/rest/v1/services') {
      await route.fulfill({ status: 200, headers, body: '[]' })
      return
    }

    if (requestUrl.pathname === '/rest/v1/bookings') {
      if (method === 'PATCH') bookingUpdateRequests += 1
      await route.fulfill({
        status: 200, headers,
        body: JSON.stringify([{
          id: '77777777-7777-4777-8777-777777777777',
          status: 'Confirmed',
          starts_at: `${startDate}T04:00:00.000Z`,
        }]),
      })
      return
    }

    if (requestUrl.pathname === '/rest/v1/barber_time_blocks' ||
        requestUrl.pathname === '/rest/v1/barber_weekly_days_off' ||
        requestUrl.pathname === '/rest/v1/shop_closed_dates') {
      await route.fulfill({ status: 200, headers, body: '[]' })
      return
    }

    if (requestUrl.pathname === '/rest/v1/barber_leaves') {
      if (method === 'GET') {
        await route.fulfill({ status: 200, headers, body: JSON.stringify(leaves) })
        return
      }
      if (method === 'POST') {
        const payload = request.postDataJSON()
        leaveInsertCount += 1
        leaves = [{ id: leaveId, ...payload, created_at: new Date().toISOString() }]
        await route.fulfill({ status: 201, headers, body: '[]' })
        return
      }
      if (method === 'PATCH') {
        const payload = request.postDataJSON()
        leaveUpdateCount += 1
        leaves = leaves.map(item => item.id === leaveId ? { ...item, ...payload } : item)
        await route.fulfill({ status: 204, headers, body: '' })
        return
      }
      if (method === 'DELETE') {
        leaveDeleteCount += 1
        leaves = leaves.filter(item => item.id !== leaveId)
        await route.fulfill({ status: 204, headers, body: '' })
        return
      }
    }

    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
  }, makeSession(ownerId, 'owner@example.test'))

  page.on('dialog', dialog => dialog.accept())
  await page.goto('/owner')
  await page.getByRole('link', { name: 'Team Management' }).click()
  await expect(page.getByRole('heading', { name: 'Barber Team & Availability' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Barber Leave' })).toBeVisible()
  await expect(page.locator('.barber-admin-card').getByText('Test Barber')).toBeVisible()

  await page.getByLabel('START DATE').fill(startDate)
  await page.getByLabel('END DATE').fill(endDate)
  await page.getByLabel('NOTE (OPTIONAL)').fill('E2E leave test')
  await page.getByRole('button', { name: '+ ADD LEAVE' }).click()

  await expect.poll(() => leaveInsertCount).toBe(1)
  await expect(page.getByText('E2E leave test')).toBeVisible()

  await page.getByRole('button', { name: 'EDIT' }).click()
  await expect(page.getByRole('button', { name: 'SAVE CHANGES' })).toBeVisible()
  await page.getByLabel('END DATE').fill(editedEndDate)
  await page.getByLabel('NOTE (OPTIONAL)').fill('E2E leave edited')
  await page.getByRole('button', { name: 'SAVE CHANGES' }).click()

  await expect.poll(() => leaveUpdateCount).toBe(1)
  await expect(page.getByText('E2E leave edited')).toBeVisible()

  await page.getByRole('button', { name: 'DELETE' }).click()
  await expect.poll(() => leaveDeleteCount).toBe(1)
  await expect(page.getByText('No leave dates have been added.')).toBeVisible()

  expect(bookingUpdateRequests).toBe(0)
  expect(leaves).toHaveLength(0)
})
