import { useEffect, useRef } from 'react'

interface Props {
  /** Light stick colour as "r, g, b". */
  color: string
  confetti: boolean
}

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  spin: number
  phase: number
  shade: string
}

const CONFETTI_DELAY_MS = 1100
const CONFETTI_SHADES = ['#ecc777', '#fff1c9', '#c9953c', '#f3efe6']

function glowSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 64
  const context = sprite.getContext('2d')!
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
  gradient.addColorStop(0.16, `rgba(${color}, 0.9)`)
  gradient.addColorStop(0.42, `rgba(${color}, 0.24)`)
  gradient.addColorStop(1, `rgba(${color}, 0)`)
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return sprite
}

/** The audience: rows of light sticks swaying in time, plus confetti for winners. */
export function StageCanvas({ color, confetti }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scene = useRef({
    from: null as HTMLCanvasElement | null,
    to: null as HTMLCanvasElement | null,
    changedAt: 0,
    confettiAt: null as number | null,
  })
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    const current = scene.current
    current.from = current.to
    current.to = glowSprite(color)
    current.changedAt = performance.now()
    redraw.current()
  }, [color])

  useEffect(() => {
    scene.current.confettiAt = confetti ? performance.now() + CONFETTI_DELAY_MS : null
  }, [confetti])

  useEffect(() => {
    const canvas = canvasRef.current!
    const context = canvas.getContext('2d')
    if (!context) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let frame = 0
    let previous = performance.now()
    let sticks: { x: number; y: number; depth: number; phase: number }[] = []
    let pieces: Piece[] = []
    let launchedFor: number | null = null

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.min(260, Math.round(width / 6))
      sticks = Array.from({ length: count }, () => {
        const depth = Math.random()
        return {
          x: Math.random() * width,
          y: height * (0.86 + depth * 0.13) + Math.random() * 12,
          depth,
          phase: Math.random() * 0.7,
        }
      }).sort((a, b) => a.depth - b.depth)
      if (still) draw(performance.now())
    }

    const launch = () => {
      pieces = Array.from({ length: Math.min(200, Math.round(width / 6)) }, () => ({
        x: Math.random() * width,
        y: -Math.random() * height * 0.9 - 20,
        vx: (Math.random() - 0.5) * 40,
        vy: 110 + Math.random() * 130,
        size: 5 + Math.random() * 7,
        spin: 2 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
        shade: CONFETTI_SHADES[Math.floor(Math.random() * CONFETTI_SHADES.length)],
      }))
    }

    const draw = (now: number) => {
      const { from, to, changedAt, confettiAt } = scene.current
      const elapsed = Math.min((now - previous) / 1000, 0.05)
      previous = now
      const seconds = still ? 0 : now / 1000
      const blend = still ? 1 : Math.min(1, (now - changedAt) / 900)
      context.clearRect(0, 0, width, height)

      context.globalCompositeOperation = 'lighter'
      for (const stick of sticks) {
        const angle = Math.sin(seconds * 1.7 + stick.x * 0.0035 + stick.phase) * 0.34
        const length = 20 + stick.depth * 34
        const tipX = stick.x + Math.sin(angle) * length
        const tipY = stick.y - Math.cos(angle) * length
        const size = 16 + stick.depth * 34
        const strength = 0.3 + stick.depth * 0.6
        context.globalAlpha = strength * 0.22
        context.strokeStyle = '#cfc8dd'
        context.lineWidth = 1 + stick.depth * 2
        context.beginPath()
        context.moveTo(stick.x, stick.y)
        context.lineTo(tipX, tipY)
        context.stroke()
        for (const [sprite, alpha] of [[from, 1 - blend], [to, blend]] as const) {
          if (!sprite || alpha <= 0) continue
          context.globalAlpha = strength * alpha
          context.drawImage(sprite, tipX - size / 2, tipY - size / 2, size, size)
        }
      }
      context.globalCompositeOperation = 'source-over'
      context.globalAlpha = 1
      if (still) return

      if (confettiAt === null) {
        launchedFor = null
        pieces = []
      } else if (now >= confettiAt && launchedFor !== confettiAt) {
        launchedFor = confettiAt
        launch()
      }
      for (const piece of pieces) {
        piece.x += (piece.vx + Math.sin(seconds * 2 + piece.phase) * 26) * elapsed
        piece.y += piece.vy * elapsed
        if (piece.y > height + 20) continue
        context.save()
        context.translate(piece.x, piece.y)
        context.rotate(piece.phase + seconds)
        context.scale(1, Math.cos(seconds * piece.spin + piece.phase))
        context.fillStyle = piece.shade
        context.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size / 1.5)
        context.restore()
      }
    }

    const loop = (now: number) => {
      draw(now)
      frame = requestAnimationFrame(loop)
    }

    redraw.current = () => {
      if (still) draw(performance.now())
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    if (!still) frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />
}
