import { useMemo } from 'react'
import * as THREE from 'three'
import { createBouquetLayout } from '../bouquet/layout'
import { buildRoses, buildFoliage, buildDust } from '../bouquet/particles'
import { roseVertex, foliageVertex, dotFragment, dustVertex, dustFragment } from '../shaders/bouquetShaders'

function geometryFrom(attributes, count) {
  const g = new THREE.BufferGeometry()
  for (const [k, arr] of Object.entries(attributes)) {
    g.setAttribute(k, new THREE.BufferAttribute(arr, arr.length / count))
  }
  return g
}

/** A single bouquet: three THREE.Points draw calls (roses, foliage, dust). */
export default function Bouquet({
  uniforms,
  density = 1,
  onStats,
  position = [0, 0, 0],
  scale = 1,
  seedOffset = 0,
  timeOffset = 0,
  includeDust = true,
}) {
  const layout = useMemo(() => createBouquetLayout(seedOffset, timeOffset), [seedOffset, timeOffset])

  const localUniforms = useMemo(
    () => ({
      ...uniforms,
      uDomeC: { value: layout.domeC.clone() },
    }),
    [uniforms, layout]
  )

  const parts = useMemo(() => {
    const roses = buildRoses(density, seedOffset, timeOffset, layout)
    const foliage = buildFoliage(density, seedOffset, timeOffset, layout)
    const dust = includeDust ? buildDust(1800, seedOffset) : null
    onStats?.({
      roses: roses.count,
      perRose: roses.perRose,
      foliage: foliage.count,
      dust: dust ? dust.seed.length : 0,
    })

    const dotMat = (vertexShader) =>
      new THREE.ShaderMaterial({
        uniforms: localUniforms,
        vertexShader,
        fragmentShader: dotFragment,
        alphaToCoverage: true,
        transparent: false,
      })

    return {
      roses: { geometry: geometryFrom(roses.attributes, roses.count), material: dotMat(roseVertex) },
      foliage: { geometry: geometryFrom(foliage.attributes, foliage.count), material: dotMat(foliageVertex) },
      dust: dust
        ? {
            geometry: geometryFrom({ position: dust.position, seed: dust.seed }, dust.seed.length),
            material: new THREE.ShaderMaterial({
              uniforms: localUniforms,
              vertexShader: dustVertex,
              fragmentShader: dustFragment,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          }
        : null,
    }
  }, [localUniforms, density, seedOffset, timeOffset, layout, includeDust])

  return (
    <group position={position} scale={scale}>
      <points geometry={parts.foliage.geometry} material={parts.foliage.material} frustumCulled={false} />
      <points geometry={parts.roses.geometry} material={parts.roses.material} frustumCulled={false} />
      {parts.dust && (
        <points geometry={parts.dust.geometry} material={parts.dust.material} frustumCulled={false} renderOrder={5} />
      )}
    </group>
  )
}