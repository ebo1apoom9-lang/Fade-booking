import { test, expect } from '@playwright/test'

test('FADE keeps the desktop design system coherent across desktop, tablet and mobile viewports', async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900, label: 'desktop' },
    { width: 768, height: 1024, label: 'tablet' },
    { width: 390, height: 844, label: 'mobile' },
    { width: 320, height: 740, label: 'small mobile' },
  ]

  await page.goto('/login')
  await expect(page.locator('.signin-card')).toBeVisible()

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const metrics = await page.evaluate(() => {
      const shell = document.querySelector('.app-shell')
      const card = document.querySelector('.signin-card')
      const shellRect = shell.getBoundingClientRect()
      const cardRect = card.getBoundingClientRect()
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        shellWidth: shellRect.width,
        cardWidth: cardRect.width,
        cardLeft: cardRect.left,
        cardRight: cardRect.right,
        background: getComputedStyle(shell).backgroundColor,
      }
    })

    expect(metrics.documentWidth, `${viewport.label} must not create horizontal page overflow`).toBeLessThanOrEqual(viewport.width)
    expect(metrics.shellWidth, `${viewport.label} shell must fit the viewport`).toBeLessThanOrEqual(viewport.width)
    expect(metrics.cardLeft, `${viewport.label} login card must remain inside the viewport`).toBeGreaterThanOrEqual(0)
    expect(metrics.cardRight, `${viewport.label} login card must remain inside the viewport`).toBeLessThanOrEqual(viewport.width)
    expect(metrics.cardWidth).toBeGreaterThan(0)
  }
})
