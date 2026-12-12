import { describe, it, expect, vi, afterEach } from 'vitest'
import { paintFrame } from '@/motion/convergence/paint'
import { createConvergenceEngine } from '@/motion/convergence/engine'
vi.mock('@/motion/convergence/paint', () => ({ paintFrame: vi.fn() }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
function scene() {
  let visible,
    preference,
    seq = 0,
    ms = 0
  const queue = new Map(),
    media = {
      matches: false,
      addEventListener: (_, cb) => {
        preference = cb
      },
      removeEventListener: vi.fn()
    }
  vi.stubGlobal('matchMedia', () => media)
  vi.stubGlobal('CanvasRenderingContext2D', function () {})
  vi.stubGlobal('requestAnimationFrame', cb => {
    queue.set(++seq, cb)
    return seq
  })
  vi.stubGlobal('cancelAnimationFrame', k => queue.delete(k))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb) {
        visible = v => cb([{ isIntersecting: v }])
      }
      observe() {}
      disconnect() {}
    }
  )
  const stage = document.createElement('div'),
    canvas = document.createElement('canvas'),
    cloud = document.createElement('div'),
    world = document.createElement('img')
  canvas.getContext = () => ({ setTransform: vi.fn(), clearRect: vi.fn() })
  let state
  const engine = createConvergenceEngine({
    stage,
    canvas,
    cloud,
    world,
    onState(s) {
      state = s
    }
  })
  return {
    engine,
    visible,
    queue,
    media,
    get state() {
      return state
    },
    reduce() {
      media.matches = true
      preference()
    },
    step(dt = 50) {
      ms += dt
      const a = [...queue.values()]
      queue.clear()
      a.forEach(cb => cb(ms))
    }
  }
}
describe('交汇投影生命周期', () => {
  it('仅一条可见帧循环；离屏、后台、暂停后没有排队帧；恢复时不跳时钟', () => {
    const r = scene()
    expect(r.queue.size).toBe(0)
    r.visible(true)
    r.visible(true)
    expect(r.queue.size).toBe(1)
    r.engine.start()
    r.step()
    r.step()
    const before = paintFrame.mock.lastCall[1].eventTime
    r.visible(false)
    expect(r.queue.size).toBe(0)
    r.step(60000)
    r.visible(true)
    r.step()
    expect(paintFrame.mock.lastCall[1].eventTime).toBe(before)
    const hidden = vi.spyOn(document, 'hidden', 'get')
    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(r.queue.size).toBe(0)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(r.queue.size).toBe(1)
    r.engine.togglePause()
    expect(r.state.paused).toBe(true)
    expect(r.queue.size).toBe(0)
    r.engine.togglePause()
    expect(r.queue.size).toBe(1)
    r.engine.dispose()
    expect(r.queue.size).toBe(0)
  })
  it('高峰中实时切换减弱动态，立刻停用并显示完整静帧', () => {
    const r = scene()
    r.visible(true)
    r.engine.start()
    for (let i = 0; i < 82; i++) r.step()
    expect(r.state.phase).toBe('confluence')
    r.reduce()
    expect(r.state).toMatchObject({ still: true, active: false })
    expect(r.queue.size).toBe(0)
    r.engine.start()
    expect(r.queue.size).toBe(0)
    r.engine.dispose()
  })
})
