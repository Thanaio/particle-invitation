import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const WIDTH = 10.6
const HEIGHT = 6.6
const DEPTH = 0.45
const FLAP_DEPTH = 3.3
const ASH_COUNT = 2600

const ASH_COLOR = new THREE.Color('#b9a99d')
const ROSE_COLOR = new THREE.Color('#b8253a')
const WORK_COLOR = new THREE.Color()

function makeAshData() {
  const positions = new Float32Array(ASH_COUNT * 3)
  const seeds = new Float32Array(ASH_COUNT * 3)

  for (let i = 0; i < ASH_COUNT; i++) {
    const i3 = i * 3
    const onFlap = Math.random() < 0.35
    if (!onFlap) {
      positions[i3] = (Math.random() - 0.5) * WIDTH
      positions[i3 + 1] = (Math.random() - 0.5) * HEIGHT
      positions[i3 + 2] = (Math.random() - 0.5) * DEPTH
    } else {
      const u = Math.random()
      const v = Math.random() * (1 - Math.abs(u - 0.5) * 1.6)
      positions[i3] = (u - 0.5) * WIDTH
      positions[i3 + 1] = HEIGHT / 2 - Math.max(0, v) * FLAP_DEPTH
      positions[i3 + 2] = DEPTH / 2 + (Math.random() - 0.5) * 0.12
    }

    // Converge toward the bouquet dome above the envelope opening
    const angle = Math.random() * Math.PI * 2
    const radius = Math.pow(Math.random(), 0.7) * 3.2
    seeds[i3] = Math.cos(angle) * radius
    seeds[i3 + 1] = 4.2 + (Math.random() - 0.5) * 3.0
    seeds[i3 + 2] = Math.random()
  }

  return { positions, seeds }
}

export default function Envelope({
  env,
  position = [0, -3.6, -1.6],
  scale = 1.25,
  opened = false,
  onOpen,
}) {
  const rootRef = useRef()
  const flapRef = useRef()
  const sealRef = useRef()
  const ashPointsRef = useRef()
  const ashMatRef = useRef()
  const matsRef = useRef([])

  const flapGeo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-WIDTH / 2, 0)
    shape.lineTo(WIDTH / 2, 0)
    shape.lineTo(0, -FLAP_DEPTH)
    shape.closePath()
    return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false })
  }, [])

  const ashData = useMemo(() => makeAshData(), [])
  const ashGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(ashData.positions.slice(), 3))
    return g
  }, [ashData])

  useEffect(() => {
    return () => {
      flapGeo.dispose()
      ashGeo.dispose()
      document.body.style.cursor = 'auto'
    }
  }, [flapGeo, ashGeo])

  const registerMat = (el) => {
    if (el && !matsRef.current.includes(el)) matsRef.current.push(el)
  }

  useFrame(({ clock }) => {
    const open = env?.open ?? 0
    const lift = env?.lift ?? 0
    const ash = env?.ash ?? 0
    const opacity = env?.opacity ?? 1
    const elapsed = clock.getElapsedTime()
    const idleBob = !opened ? Math.sin(elapsed * 1.6) * 0.09 : 0

    if (rootRef.current) {
      rootRef.current.position.set(position[0], position[1] + lift + idleBob, position[2])
      rootRef.current.scale.setScalar(scale)
      rootRef.current.visible = opacity > 0.01
    }

    if (flapRef.current) {
      flapRef.current.rotation.x = -open * Math.PI * 0.85
    }

    if (sealRef.current) {
      const sealScale = Math.max(0, 1 - open * 4.5)
      sealRef.current.scale.setScalar(sealScale)
      sealRef.current.visible = sealScale > 0.01
    }

    // Fast, clean shell dissolve so no dim slab lingers
    const shellFade = Math.pow(Math.max(0, 1 - ash * 1.65), 1.8)
    const bodyOpacity = shellFade * opacity
    matsRef.current.forEach((mat) => {
      mat.transparent = bodyOpacity < 0.999
      mat.opacity = bodyOpacity
    })

    // Converging ash-to-rose stream with continuous cross-fade
    if (ashPointsRef.current && ashMatRef.current) {
      const showAsh = ash > 0.01 && opacity > 0.01
      ashPointsRef.current.visible = showAsh

      if (showAsh) {
        const attr = ashGeo.getAttribute('position')
        const base = ashData.positions
        const seeds = ashData.seeds
        const arr = attr.array

        for (let i = 0; i < ASH_COUNT; i++) {
          const i3 = i * 3
          const delay = seeds[i3 + 2] * 0.35
          const raw = Math.max(0, Math.min(1, (ash - delay) / (1 - delay)))
          const p = raw * raw * (3 - 2 * raw)

          const swirl = Math.sin(p * Math.PI) * 1.6
          const theta = p * 5.0 + seeds[i3 + 2] * Math.PI * 2

          const tx = seeds[i3]
          const ty = seeds[i3 + 1]
          const tz = Math.sin(theta) * 0.9

          arr[i3] = base[i3] + (tx - base[i3]) * p + Math.cos(theta) * swirl
          arr[i3 + 1] = base[i3 + 1] + (ty - base[i3 + 1]) * p
          arr[i3 + 2] = base[i3 + 2] + (tz - base[i3 + 2]) * p + Math.sin(theta) * swirl * 0.5
        }
        attr.needsUpdate = true

        WORK_COLOR.copy(ASH_COLOR).lerp(ROSE_COLOR, Math.min(1, ash * 1.45))
        ashMatRef.current.color.copy(WORK_COLOR)
        const fadeIn = Math.min(1, ash / 0.22)
        const fadeOut = 1 - Math.pow(Math.max(0, (ash - 0.55) / 0.45), 1.6)
        ashMatRef.current.opacity = fadeIn * fadeOut * 0.95 * opacity
      }
    }
  })

  return (
    <group
      ref={rootRef}
      position={position}
      scale={scale}
      onClick={(e) => {
        if (opened) return
        e.stopPropagation()
        onOpen?.()
      }}
      onPointerOver={(e) => {
        if (!opened) {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
      }}
    >
      <mesh position={[0, 0, -DEPTH / 2]} renderOrder={1}>
        <boxGeometry args={[WIDTH, HEIGHT, 0.1]} />
        <meshStandardMaterial ref={registerMat} color="#2a0910" roughness={0.85} metalness={0.05} />
      </mesh>

      <mesh position={[0, -HEIGHT * 0.14, DEPTH / 2]} renderOrder={2}>
        <boxGeometry args={[WIDTH, HEIGHT * 0.72, 0.1]} />
        <meshStandardMaterial ref={registerMat} color="#3b0d17" roughness={0.8} metalness={0.08} />
      </mesh>

      <mesh position={[0, HEIGHT / 2 - 0.05, DEPTH / 2 + 0.02]} renderOrder={3}>
        <boxGeometry args={[WIDTH, 0.1, 0.05]} />
        <meshStandardMaterial ref={registerMat} color="#9e7b3a" roughness={0.45} metalness={0.6} />
      </mesh>

      <group ref={flapRef} position={[0, HEIGHT / 2, DEPTH / 2]}>
        <mesh geometry={flapGeo} position={[0, 0, -0.04]} renderOrder={3}>
          <meshStandardMaterial
            ref={registerMat}
            color="#4a111d"
            roughness={0.78}
            metalness={0.1}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh
          ref={sealRef}
          position={[0, -FLAP_DEPTH * 0.78, 0.1]}
          rotation={[Math.PI / 2, 0, 0]}
          renderOrder={4}
        >
          <cylinderGeometry args={[0.7, 0.76, 0.18, 24]} />
          <meshStandardMaterial ref={registerMat} color="#6e131e" roughness={0.5} metalness={0.15} />
        </mesh>
      </group>

      <points ref={ashPointsRef} geometry={ashGeo} visible={false} renderOrder={5}>
        <pointsMaterial
          ref={ashMatRef}
          color="#b9a99d"
          size={0.14}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>
    </group>
  )
}