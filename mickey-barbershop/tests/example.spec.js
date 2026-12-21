import { test, expect } from '@playwright/test'

test('FADE serves its branded page title', async ({ page }) => {
  await page.goto('/login')
  await expect(page).toHaveTitle(/FADE/i)
})

test('FADE login screen exposes Google sign-in', async ({ page }) => {
  await page.goto('/login')
  const loginCard = page.locator('.signin-card')
  await expect(loginCard).toBeVisible()
  await expect(loginCard.getByRole('button', { name: /Google/i })).toBeVisible()
})
