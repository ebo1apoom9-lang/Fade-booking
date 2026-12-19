import { test, expect } from '@playwright/test'

// Run against a dedicated staging/Supabase test project only.
// Required: E2E_CUSTOMER_STORAGE, E2E_OWNER_STORAGE, E2E_BOOKING_CODE.
const customerStorage = process.env.E2E_CUSTOMER_STORAGE
const ownerStorage = process.env.E2E_OWNER_STORAGE
const bookingCode = process.env.E2E_BOOKING_CODE
const hasPaymentE2EConfig = customerStorage && ownerStorage && bookingCode

const validPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

test.describe('FADE PromptPay full-service payment workflow', () => {
  test.skip(!hasPaymentE2EConfig, 'Set E2E_CUSTOMER_STORAGE, E2E_OWNER_STORAGE and E2E_BOOKING_CODE for staging E2E.')

  test('customer sees QR, uploads a slip, and receives submitted state', async ({ browser }) => {
    const context = await browser.newContext({ storageState: customerStorage })
    await context.addInitScript(() => localStorage.setItem('mickey-language', 'en'))
    const page = await context.newPage()
    await page.goto('/booking')

    const payment = page.getByRole('heading', { name: /Pay the full service amount/i })
    await expect(payment).toBeVisible()
    await expect(page.locator('svg[aria-label="PromptPay QR"]')).toBeVisible()
    await expect(page.getByText(/เหลือเวลา|Time left/i)).toBeVisible()

    const dropzone = page.locator('.payment-dropzone')
    await expect(dropzone).toBeVisible()
    await page.locator('input[type="file"]').setInputFiles({
      name: 'promptpay-slip.png',
      mimeType: 'image/png',
      buffer: validPng,
    })
    await expect(page.locator('.payment-slip-preview img')).toBeVisible()
    await page.getByRole('button', { name: /ส่งสลิปให้ร้านตรวจสอบ|Submit slip for review/i }).click()
    await expect(page.getByText(/ส่งสลิปแล้ว รอร้านตรวจสอบ|Slip submitted. Waiting for owner review/i)).toBeVisible({ timeout: 20_000 })
    await context.close()
  })

  test('owner can open a signed slip and reject it with a reason', async ({ browser }) => {
    const context = await browser.newContext({ storageState: ownerStorage })
    const page = await context.newPage()
    await page.goto('/owner')

    const review = page.getByRole('heading', { name: /คิวตรวจสอบสลิป|Payment review queue/i })
    await expect(review).toBeVisible()
    const item = page.locator('.payment-review-item').filter({ hasText: bookingCode }).first()
    await expect(item).toBeVisible()
    await expect(item.getByRole('link', { name: /เปิดสลิป|Open slip/i })).toHaveAttribute('href', /.+/)
    await item.getByRole('button', { name: /ปฏิเสธ|Reject/i }).click()

    const dialog = page.getByRole('dialog', { name: /ปฏิเสธสลิปการชำระเงิน|Reject payment slip/i })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await dialog.locator('textarea').fill('E2E test: slip requires manual review')
    await dialog.getByRole('button', { name: /ยืนยันการปฏิเสธ|Confirm rejection/i }).click()
    await expect(page.getByText(/ปฏิเสธการชำระเงินแล้ว|Payment rejected/i)).toBeVisible({ timeout: 20_000 })
    await context.close()
  })
})
