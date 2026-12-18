import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import Bouquet from './components/Bouquet'
import Envelope from './components/Envelope'
import CameraRig from './components/CameraRig'
import { createTimeline } from './timeline'
import { DOME_C, DURATION } from './bouquet/layout'
import { exportVideo } from './exporter'

function Backdrop() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy*2.0, 0.9999, 1.0); }`,
        fragmentShader: `varying vec2 vUv;
          void main(){
            float d = length((vUv - vec2(0.5, 0.6)) * vec2(1.0, 0.62));
            vec3 c = mix(vec3(0.03, 0.003, 0.006), vec3(0.002, 0.0, 0.001), smoothstep(0.0, 0.5, d));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    []
  )
  return <mesh material={mat} frustumCulled={false} renderOrder={-1}><planeGeometry /></mesh>
}

export default function Scene({ density, playId, paused, onStats, exportRequest, onExportProgress }) {
  const { size, viewport, gl, advance, setFrameloop } = useThree()
  const [revealed, setRevealed] = useState(false)
  const bouquetWrapRef = useRef()

  const clock = useMemo(() => ({ t: 0, live: false, exporting: false, paused: false }), [])
  const cam = useMemo(() => ({}), [])
  const env = useMemo(() => ({ open: 0, lift: 0, ash: 0, opacity: 1 }), [])
  const reveal = useMemo(() => ({ show: 0, blend: 0, rise: -2.0, scale: 0.55 }), [])

  const uniforms = useMemo(
    () => ({
      uT: { value: 0 },
      uWind: { value: 0.2 },
      uDust: { value: 0 },
      uSize: { value: 58 },
      uPxScale: { value: 1 },
      uDomeC: { value: DOME_C.clone() },
    }),
    []
  )

  const tl = useMemo(() => createTimeline(clock, uniforms, cam, env, reveal), [playId])

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const freeze = q.has('t') ? Number(q.get('t')) : null

    if (freeze !== null) {
      clock.live = false
      setRevealed(true)
      tl.seek(Math.min(freeze, DURATION))
      if (freeze > DURATION) clock.t = freeze
      tl.pause()
      return () => tl.kill()
    }

    clock.live = false
    setRevealed(false)
    tl.seek(0).pause()
    return () => tl.kill()
  }, [tl])

  useEffect(() => {
    if (clock.exporting) return
    clock.paused = paused
    if (paused) {
      tl.pause()
    } else if (revealed && clock.live && tl.progress() < 1) {
      tl.play()
    }
  }, [paused, revealed])

  const handleOpenInvitation = () => {
    if (revealed || clock.exporting) return
    setRevealed(true)
    clock.live = true
    if (!paused) tl.play(0)
  }

  useFrame((_, dt) => {
    uniforms.uPxScale.value = (size.height * viewport.dpr) / 1920
    if (!clock.exporting && revealed && clock.live && !clock.paused && tl.progress() >= 1) {
      clock.t += Math.min(dt, 0.05)
    }
    uniforms.uT.value = clock.t

    if (bouquetWrapRef.current) {
      const isVisible = reveal.show > 0.5
      bouquetWrapRef.current.visible = isVisible
      bouquetWrapRef.current.position.y = reveal.rise
      bouquetWrapRef.current.scale.setScalar(reveal.scale)
    }
  }, -1)

  useEffect(() => {
    if (!exportRequest) return
    let cancelled = false
    ;(async () => {
      clock.exporting = true
      tl.pause()
      setFrameloop('never')
      try {
        await exportVideo({
          canvas: gl.domElement,
          fps: exportRequest.fps,
          duration: DURATION,
          renderAt: (t) => {
            tl.seek(Math.min(t, DURATION))
            if (t > DURATION) clock.t = t
            uniforms.uT.value = clock.t
            advance(performance.now())
          },
          onProgress: onExportProgress,
        })
      } catch (e) {
        console.error('export failed', e)
      }
      if (cancelled) return
      clock.exporting = false
      setFrameloop('always')
      onExportProgress(null)
      tl.seek(0).pause()
      setRevealed(false)
      clock.live = false
    })()
    return () => { cancelled = true }
  }, [exportRequest])

  return (
    <>
      <color attach="background" args={['#020001']} />
      <Backdrop />
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 8, 6]} intensity={1.3} />

      <Envelope
        env={env}
        position={[0, -3.6, -1.6]}
        scale={1.25}
        opened={revealed}
        onOpen={handleOpenInvitation}
      />

      <group ref={bouquetWrapRef} visible={false}>
        <Bouquet
          uniforms={uniforms}
          density={density}
          onStats={onStats}
          seedOffset={0}
          timeOffset={0}
          includeDust={true}
        />
      </group>

      <CameraRig cam={cam} clock={clock} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={0.7} luminanceSmoothing={0.25} intensity={0.32} radius={0.55} />
        <Vignette eskil={false} offset={0.32} darkness={0.7} />
      </EffectComposer>
    </>
  )
}