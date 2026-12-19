import { useEffect, useRef } from 'react'

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

export default function GlassRefractionBackdrop() {
  const hostRef = useRef(null)
  const canvasRef = useRef(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { alpha: false })
    if (!host || !canvas || !ctx) return undefined

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pointer = { x: 0, y: 0 }
    let width = 0
    let height = 0
    let frame = 0
    let animationId = 0
    let lastFrame = 0

    const resize = () => {
      const rect = host.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(0)
    }

    const draw = (time) => {
      const t = reducedMotion ? 0 : time / 1000
      ctx.fillStyle = '#070806'
      ctx.fillRect(0, 0, width, height)

      const cx = width * (0.5 + pointer.x * 0.035)
      const cy = height * (0.5 + pointer.y * 0.035)
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(width, height) * 0.72)
      glow.addColorStop(0, 'rgba(204,255,0,0.105)')
      glow.addColorStop(0.42, 'rgba(16,185,129,0.055)')
      glow.addColorStop(1, 'rgba(7,8,6,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, width, height)

      const count = width < 620 ? 6 : 8
      const spacing = Math.min(width * (width < 620 ? 0.105 : 0.075), 94)
      for (let i = 0; i < count; i += 1) {
        const depth = (i + 1) / count
        const phase = t * 0.34 + i * 0.66
        const x = cx + (i - (count - 1) / 2) * spacing + Math.sin(phase) * 17
        const y = cy + Math.cos(phase * 0.78) * 19
        const prismWidth = Math.min(width * (width < 620 ? 0.19 : 0.09), 96) * (0.86 + depth * 0.18)
        const prismHeight = Math.min(height * 0.58, 410) * (0.88 + depth * 0.12)
        const rotation = -0.34 + Math.sin(phase * 0.55) * 0.055 + pointer.x * 0.045

        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rotation)

        const fill = ctx.createLinearGradient(-prismWidth / 2, -prismHeight / 2, prismWidth / 2, prismHeight / 2)
        fill.addColorStop(0, `rgba(255,255,255,${0.035 + depth * 0.035})`)
        fill.addColorStop(0.52, 'rgba(12,13,10,0.62)')
        fill.addColorStop(1, 'rgba(16,185,129,0.045)')
        roundedRect(ctx, -prismWidth / 2, -prismHeight / 2, prismWidth, prismHeight, 20)
        ctx.fillStyle = fill
        ctx.fill()

        const rim = ctx.createLinearGradient(-prismWidth / 2, -prismHeight / 2, prismWidth / 2, prismHeight / 2)
        rim.addColorStop(0, `rgba(204,255,0,${0.18 + 0.12 * Math.sin(phase)})`)
        rim.addColorStop(0.4, 'rgba(255,255,255,0.24)')
        rim.addColorStop(0.78, `rgba(16,185,129,${0.12 + 0.1 * Math.cos(phase)})`)
        rim.addColorStop(1, 'rgba(255,255,255,0.035)')
        ctx.lineWidth = 1.1
        ctx.strokeStyle = rim
        ctx.stroke()
        ctx.restore()
      }
    }

    const animate = (time) => {
      if (time - lastFrame > 30) {
        draw(time)
        lastFrame = time
      }
      animationId = window.requestAnimationFrame(animate)
    }

    const onPointerMove = (event) => {
      if (event.pointerType === 'touch') return
      const rect = host.getBoundingClientRect()
      pointer.x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
      pointer.y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2))
    }
    const onPointerLeave = () => {
      pointer.x = 0
      pointer.y = 0
    }

    const observer = new ResizeObserver(resize)
    observer.observe(host)
    host.addEventListener('pointermove', onPointerMove, { passive: true })
    host.addEventListener('pointerleave', onPointerLeave)
    resize()
    if (!reducedMotion) animationId = window.requestAnimationFrame(animate)

    return () => {
      observer.disconnect()
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerleave', onPointerLeave)
      window.cancelAnimationFrame(animationId)
    }
  }, [])

  return (
    <div ref={hostRef} className="login-glass-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="login-glass-canvas" />
      <div className="login-glass-grid" />
      <div className="login-glass-noise" />
    </div>
  )
}
