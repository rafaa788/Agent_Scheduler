import { useEffect, useRef } from 'react'

/** Medan partikel tanpa gravitasi yang menyingkir dari kursor. */
export default function Particles() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const mouse = { x: -9999, y: -9999 }
    let dots: { hx: number; hy: number; x: number; y: number; vx: number; vy: number; p: number }[] = []
    let frame = 0
    let w = 0
    let h = 0

    const resize = () => {
      const ratio = devicePixelRatio || 1
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * ratio
      canvas.height = h * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      dots = Array.from({ length: Math.min(420, Math.floor((w * h) / 3200)) }, () => {
        const x = Math.random() * w
        const y = Math.random() * h
        return { hx: x, hy: y, x, y, vx: 0, vy: 0, p: Math.random() * Math.PI * 2 }
      })
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const d of dots) {
        const dx = d.x - mouse.x
        const dy = d.y - mouse.y
        const dist = Math.hypot(dx, dy) || 1
        if (dist < 160) {
          const force = ((160 - dist) / 160) * 1.4
          d.vx += (dx / dist) * force
          d.vy += (dy / dist) * force
        }
        d.vx += (d.hx + Math.sin(t / 2400 + d.p) * 14 - d.x) * 0.012
        d.vy += (d.hy + Math.cos(t / 2900 + d.p) * 14 - d.y) * 0.012
        d.vx *= 0.9
        d.vy *= 0.9
        d.x += d.vx
        d.y += d.vy
        // garis pendek searah gerak
        const angle = Math.atan2(d.y - h / 2, d.x - w / 2)
        const len = 2 + Math.min(9, Math.hypot(d.vx, d.vy) * 2)
        ctx.strokeStyle = dist < 260 ? '#1f4fd8' : '#b4bac6'
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(d.x, d.y)
        ctx.lineTo(d.x + Math.cos(angle) * len, d.y + Math.sin(angle) * len)
        ctx.stroke()
      }
      if (!still) frame = requestAnimationFrame(draw)
    }

    const move = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY }
    const onResize = () => { resize(); if (still) draw(0) }
    resize()
    draw(0)
    addEventListener('resize', onResize)
    addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('resize', onResize)
      removeEventListener('pointermove', move)
    }
  }, [])

  return <canvas ref={ref} className="particles" aria-hidden="true" />
}
