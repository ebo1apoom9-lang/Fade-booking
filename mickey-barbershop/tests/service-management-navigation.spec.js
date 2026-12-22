import { test, expect } from '@playwright/test'

const ownerId = '11111111-1111-4111-8111-111111111111'
const authPayload = Buffer.from(JSON.stringify({
  sub: ownerId,
  aud: 'authenticated',
  role: 'authenticated',
  exp: Math.floor(Date.now() / 1000) + 3600,
  iat: Math.floor(Date.now() / 1000),
  email: 'owner@example.test',
})).toString('base64url')
const fakeSession = {
  access_token: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.' + authPayload + '.test-signature',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'test-refresh-token',
  user: {
    id: ownerId,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'owner@example.test',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
  },
}

test('owner can see styled Service Management card in Shop Settings and open it', async ({ page }) => {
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
          id: ownerId,
          full_name: 'Test Owner',
          phone: null,
          role: 'owner',
          is_active: true,
          avatar_url: null,
        }),
      })
      return
    }
    await route.fulfill({ status: 200, headers, body: '[]' })
  })

  await page.addInitScript(session => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
    localStorage.setItem('mickey-language', 'en')
  }, fakeSession)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/owner')
  await page.getByRole('link', { name: 'Settings' }).click({ force: true })

  const serviceCard = page.locator('button.shop-settings-service-card')
  await expect(serviceCard).toBeVisible()
  await expect(serviceCard).toContainText('Service Management')
  await expect(serviceCard).toHaveCSS('border-radius', '16px')
  await expect(serviceCard).toHaveCSS('display', 'flex')

  await serviceCard.click({ force: true })
  await expect(page.getByRole('region', { name: 'Loading page' })).toBeHidden({ timeout: 15000 })
  await expect(page.getByRole('heading', { name: 'Service Management' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('button', { name: /Add Service/ })).toBeVisible()

  await page.getByRole('button', { name: /Back to Shop Settings/ }).click({ force: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(serviceCard).toBeVisible()
  const mobileCardBox = await serviceCard.boundingBox()
  expect(mobileCardBox).not.toBeNull()
  expect(mobileCardBox.width).toBeLessThanOrEqual(390)
})
