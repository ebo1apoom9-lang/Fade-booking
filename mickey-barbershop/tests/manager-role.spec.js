import { test, expect } from '@playwright/test'

const managerId = '22222222-2222-4222-8222-222222222222'
const barberId = '33333333-3333-4333-8333-333333333333'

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

test('Manager receives full day-to-day Barber support permissions by default', async ({ page }) => {
  // Use a fixed in-hours slot on the current Bangkok date. The booking must
  // not drift outside the 10:00โ€“20:00 shop schedule when tests run at night.
  const scheduleDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())
  const bookingStartsAt = new Date(`${scheduleDate}T14:00:00+07:00`).toISOString()
  const bookingEndsAt = new Date(`${scheduleDate}T15:00:00+07:00`).toISOString()

  await page.route('https://example.supabase.co/**', async route => {
    const requestUrl = new URL(route.request().url())
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
      'content-type': 'application/json',
    }
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }

    if (requestUrl.pathname === '/rest/v1/profiles') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          id: managerId,
          full_name: 'Test Manager',
          phone: null,
          role: 'manager',
          is_active: true,
          avatar_url: null,
        }),
      })
      return
    }
    if (requestUrl.pathname === '/rest/v1/staff_permissions') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([{ permission_key: 'schedule.view', enabled: true }, { permission_key: 'schedule.manage', enabled: true }]),
      })
      return
    }
    if (requestUrl.pathname === '/rest/v1/active_barbers') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([{ id: barberId, full_name: 'Test Barber', avatar_url: null }]),
      })
      return
    }
    if (requestUrl.pathname === '/rest/v1/rpc/get_manager_booking_schedule') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([{
          id: '44444444-4444-4444-8444-444444444444',
          booking_code: 'FB-261221-ABC123',
          service_name_snapshot: 'Haircut',
          starts_at: bookingStartsAt,
          ends_at: bookingEndsAt,
          status: 'Confirmed',
          payment_status: 'Unpaid',
          source: 'Online',
          barber_id: barberId,
          customer_name: 'Test Customer',
          barber_name: 'Test Barber',
        }]),
      })
      return
    }

    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
  }, makeSession(managerId, 'manager@example.test'))

  await page.goto('/manager')

  await expect(page.getByRole('heading', { name: 'Manager Workspace' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('link', { name: 'Shop Schedule' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Team Availability' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Payment Review' })).toHaveCount(0)
  await expect(page.getByText('Test Customer')).toBeVisible()
  await expect(page.getByText('Test Barber')).toBeVisible()
  await page.getByRole('button', { name: /Test Customer/ }).click()
  await expect(page.getByRole('button', { name: 'Take this booking' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Receive payment' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete booking' })).toBeVisible()
  await expect(page.getByText('Payment Status')).toBeVisible()
})

const ownerId = '11111111-1111-4111-8111-111111111111'
const managerCustomerId = '55555555-5555-4555-8555-555555555555'

test('Owner can grant and save Manager schedule permissions', async ({ page }) => {
  let savedPermissions = null

  await page.route('https://example.supabase.co/**', async route => {
    const requestUrl = new URL(route.request().url())
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
      'content-type': 'application/json',
    }
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }

    if (requestUrl.pathname === '/rest/v1/profiles') {
      const idFilter = requestUrl.searchParams.get('id') || ''
      if (idFilter.includes(managerId)) {
        await route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify([{ id: managerId, role: 'manager' }]),
        })
      } else {
        await route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({
            id: ownerId,
            full_name: 'Test Owner',
            phone: null,
            role: 'owner',
            is_active: true,
            avatar_url: null,
          }),
        })
      }
      return
    }
    if (requestUrl.pathname === '/rest/v1/customers') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([{
          id: managerCustomerId,
          full_name: 'Test Manager',
          phone: '0812345678',
          email: 'manager@example.test',
          notes: null,
          favorite_barber_id: null,
          auth_user_id: managerId,
          created_at: '2026-01-01T00:00:00.000Z',
        }]),
      })
      return
    }
    if (requestUrl.pathname === '/rest/v1/staff_permissions') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([{ user_id: managerId, permission_key: 'schedule.view', enabled: true }]),
      })
      return
    }
    if (requestUrl.pathname === '/rest/v1/rpc/owner_set_manager_permissions') {
      savedPermissions = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify([
          { user_id: managerId, permission_key: 'schedule.view', enabled: true },
          { user_id: managerId, permission_key: 'schedule.manage', enabled: true },
        ]),
      })
      return
    }

    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
  }, makeSession(ownerId, 'owner@example.test'))

  await page.goto('/owner')
  await page.getByRole('link', { name: 'User Management' }).click()
  await expect(page.getByText('MANAGER ACCOUNTS')).toBeVisible()
  await page.getByRole('button', { name: 'Manage Access' }).click()
  await expect(page.locator('.customer-role-controls select option[value="manager"]')).toHaveCount(1)

  const permissionOptions = page.locator('.manager-permission-option')
  await expect(permissionOptions).toHaveCount(2)
  await expect(permissionOptions.nth(0).locator('input')).toBeChecked()
  await permissionOptions.nth(1).locator('input').check({ force: true })
  const savePermissionsButton = page.getByRole('button', { name: 'Save Manager Permissions' })
  // The production button has a hover transform; disable only that motion in this test
  // so Firefox/WebKit do not wait indefinitely for the animated button to become stable.
  await savePermissionsButton.evaluate(element => {
    element.style.setProperty('transition', 'none', 'important')
    element.style.setProperty('transform', 'none', 'important')
  })
  await savePermissionsButton.click({ force: true })

  await expect(permissionOptions.nth(1).locator('input')).toBeChecked()
  expect(savedPermissions).not.toBeNull()
  expect(savedPermissions.p_user_id).toBe(managerId)
  expect(savedPermissions.p_permissions).toContain('schedule.view')
  expect(savedPermissions.p_permissions).toContain('schedule.manage')
})
