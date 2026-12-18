import gsap from 'gsap'
import { DURATION } from './bouquet/layout'

export function createTimeline(clock, uniforms, cam, env, reveal) {
  clock.t = 0
  uniforms.uWind.value = 0.2
  uniforms.uDust.value = 0

  if (env) {
    env.open = 0
    env.lift = 0
    env.ash = 0
    env.opacity = 1
  }

  if (reveal) {
    reveal.show = 0
    reveal.blend = 0
    reveal.rise = -2.0
    reveal.scale = 0.55
  }

  Object.assign(cam, { m: 1.12, az: 0, el: 6, ty: -2.0 })

  const tl = gsap.timeline({ paused: true })

  // 1. Flap opens
  if (env) {
    tl.to(env, { open: 1, duration: 4.0, ease: 'power2.inOut' }, 0)
  }
  tl.to(cam, { ty: -0.5, el: 7, m: 1.16, duration: 4.0, ease: 'sine.inOut' }, 0)

  // 2. Ash begins peeling slightly before the flap finishes so there is no pause
  if (env) {
    tl.to(env, { ash: 1, duration: 4.4, ease: 'power1.inOut' }, 3.4)
    tl.to(env, { lift: -0.45, duration: 4.4, ease: 'sine.inOut' }, 3.4)
    tl.to(env, { opacity: 0, duration: 1.6, ease: 'power2.in' }, 6.6)
  }

  // 3. Seamless cross-fade: bouquet enters right inside the converging ash-to-rose stream
  if (reveal) {
    tl.to(reveal, { show: 1, duration: 0.01 }, 4.2)
    tl.to(reveal, { blend: 1, rise: 0, scale: 1, duration: 3.8, ease: 'power2.out' }, 4.2)
  }

  // Advance flower bloom continuously with zero pause
  tl.to(clock, { t: DURATION, duration: DURATION - 4.2, ease: 'sine.inOut' }, 4.2)
  tl.to(uniforms.uDust, { value: 1.0, duration: 6.5, ease: 'sine.inOut' }, 4.2)
  tl.to(uniforms.uWind, { value: 1.0, duration: 8.0, ease: 'sine.inOut' }, 10.5)

  // 4. Camera settles and orbits
  tl.to(cam, { ty: 0.4, el: 7, m: 1.02, az: 24, duration: 18, ease: 'sine.inOut' }, 7.0)

  return tl
}