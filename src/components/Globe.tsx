import { useEffect, useRef, useState } from 'react'
import type { BufferGeometry, Material, Texture, WebGLRenderer } from 'three'

type GlobeState = 'loading' | 'ready' | 'error'

export function Globe() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [runtimeState, setRuntimeState] = useState<GlobeState>('loading')
  const [useStaticView, setUseStaticView] = useState(
    () =>
      window.matchMedia('(max-width: 600px), (prefers-reduced-motion: reduce)')
        .matches,
  )
  const state = useStaticView ? 'static' : runtimeState

  useEffect(() => {
    const preference = window.matchMedia(
      '(max-width: 600px), (prefers-reduced-motion: reduce)',
    )
    const updatePreference = () => {
      if (!preference.matches) setRuntimeState('loading')
      setUseStaticView(preference.matches)
    }
    preference.addEventListener('change', updatePreference)
    return () => preference.removeEventListener('change', updatePreference)
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    if (useStaticView) return

    let disposed = false
    let cleanup = () => {}
    import('three')
      .then((THREE) => {
        if (disposed) return

        let renderer: WebGLRenderer
        try {
          renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: 'low-power',
          })
        } catch (error) {
          console.error('Impossible d’initialiser le globe interactif :', error)
          setRuntimeState('error')
          return
        }

        const geometries: BufferGeometry[] = []
        const materials: Material[] = []
        let earthTexture: Texture | undefined
        let frame = 0
        let inView = true
        let dragging = false
        let lastX = 0
        let userRotation = 0
        let startTime: number | undefined

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.domElement.className = 'globe__canvas'
        renderer.domElement.setAttribute('aria-hidden', 'true')
        host.appendChild(renderer.domElement)

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
        camera.position.set(0, 0, 4.7)
        scene.add(new THREE.AmbientLight(0xb9dbff, 1.4))
        const keyLight = new THREE.DirectionalLight(0xffffff, 2.4)
        keyLight.position.set(-3, 3, 5)
        scene.add(keyLight)
        const blueLight = new THREE.DirectionalLight(0x1c88ff, 1.1)
        blueLight.position.set(3, -1, 1)
        scene.add(blueLight)

        const globe = new THREE.Group()
        scene.add(globe)
        const sphereGeometry = new THREE.SphereGeometry(1, 64, 48)
        const sphereMaterial = new THREE.MeshPhongMaterial({
          color: 0x7ab8ff,
          emissive: 0x031a42,
          emissiveIntensity: 0.35,
          shininess: 25,
        })
        geometries.push(sphereGeometry)
        materials.push(sphereMaterial)
        globe.add(new THREE.Mesh(sphereGeometry, sphereMaterial))

        const atmosphereGeometry = new THREE.SphereGeometry(1.025, 48, 36)
        const atmosphereMaterial = new THREE.MeshBasicMaterial({
          color: 0x5caaff,
          transparent: true,
          opacity: 0.12,
          side: THREE.BackSide,
        })
        geometries.push(atmosphereGeometry)
        materials.push(atmosphereMaterial)
        globe.add(new THREE.Mesh(atmosphereGeometry, atmosphereMaterial))

        const positions = [
          [5, 5],
          [31, 31],
          [-25, 28],
          [51, 2],
          [40, -74],
          [-23, -46],
          [35, 139],
          [-1, 37],
          [19, 73],
        ] as const
        const onSphere = (latitude: number, longitude: number, radius: number) => {
          const lat = THREE.MathUtils.degToRad(latitude)
          const lon = THREE.MathUtils.degToRad(longitude)
          return new THREE.Vector3(
            radius * Math.cos(lat) * Math.sin(lon),
            radius * Math.sin(lat),
            radius * Math.cos(lat) * Math.cos(lon),
          )
        }
        const nodeGeometry = new THREE.SphereGeometry(0.012, 10, 10)
        const nodeMaterial = new THREE.MeshBasicMaterial({ color: 0xd8f6ff })
        const arcMaterial = new THREE.LineBasicMaterial({
          color: 0x88dcff,
          transparent: true,
          opacity: 0.72,
        })
        geometries.push(nodeGeometry)
        materials.push(nodeMaterial, arcMaterial)
        const nodes = positions.map(([lat, lon]) => onSphere(lat, lon, 1.015))
        nodes.forEach((position) => {
          const node = new THREE.Mesh(nodeGeometry, nodeMaterial)
          node.position.copy(position)
          globe.add(node)
        })
        for (const [from, to] of [[0, 1], [0, 2], [0, 3], [3, 4], [4, 5], [1, 8], [8, 6], [2, 7]]) {
          const middle = nodes[from].clone().add(nodes[to]).normalize().multiplyScalar(1.25)
          const curve = new THREE.QuadraticBezierCurve3(nodes[from], middle, nodes[to])
          const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40))
          geometries.push(geometry)
          globe.add(new THREE.Line(geometry, arcMaterial))
        }

        const ringGeometry = new THREE.TorusGeometry(1.3, 0.006, 8, 160)
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: 0xe7b657,
          transparent: true,
          opacity: 0.95,
        })
        geometries.push(ringGeometry)
        materials.push(ringMaterial)
        const ring = new THREE.Mesh(ringGeometry, ringMaterial)
        ring.rotation.set(1.12, -0.3, -0.36)
        scene.add(ring)

        const secondRingGeometry = new THREE.TorusGeometry(1.37, 0.003, 8, 160)
        const secondRingMaterial = new THREE.MeshBasicMaterial({
          color: 0x58bcff,
          transparent: true,
          opacity: 0.8,
        })
        geometries.push(secondRingGeometry)
        materials.push(secondRingMaterial)
        const secondRing = new THREE.Mesh(secondRingGeometry, secondRingMaterial)
        secondRing.rotation.set(1.24, 0.32, 0.28)
        scene.add(secondRing)

        new THREE.TextureLoader().load(
          '/assets/earth.jpg',
          (texture) => {
            if (disposed) {
              texture.dispose()
              return
            }
            earthTexture = texture
            texture.colorSpace = THREE.SRGBColorSpace
            sphereMaterial.map = texture
            sphereMaterial.needsUpdate = true
            setRuntimeState('ready')
          },
          undefined,
          (error) => {
            console.error('Impossible de charger la texture du globe :', error)
            if (!disposed) setRuntimeState('error')
          },
        )

        const resize = () => {
          const width = host.clientWidth
          const height = host.clientHeight
          if (!width || !height) return
          camera.aspect = width / height
          camera.updateProjectionMatrix()
          renderer.setSize(width, height)
        }
        const resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(host)
        resize()

        const intersectionObserver = new IntersectionObserver(([entry]) => {
          inView = entry.isIntersecting
        })
        intersectionObserver.observe(host)

        const onPointerDown = (event: PointerEvent) => {
          dragging = true
          lastX = event.clientX
          host.setPointerCapture(event.pointerId)
        }
        const onPointerMove = (event: PointerEvent) => {
          if (!dragging) return
          userRotation += (event.clientX - lastX) * 0.008
          lastX = event.clientX
        }
        const stopDragging = () => {
          dragging = false
        }
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          userRotation += event.key === 'ArrowLeft' ? -0.2 : 0.2
        }
        host.addEventListener('pointerdown', onPointerDown)
        host.addEventListener('pointermove', onPointerMove)
        host.addEventListener('pointerup', stopDragging)
        host.addEventListener('pointercancel', stopDragging)
        host.addEventListener('keydown', onKeyDown)

        const animate = (time: number) => {
          if (disposed) return
          startTime ??= time
          if (inView && !document.hidden) {
            globe.rotation.y = -Math.PI / 2 + (time - startTime) * 0.000035 + userRotation
            ring.rotation.z = -0.36 + Math.sin(time * 0.00015) * 0.04
            renderer.render(scene, camera)
          }
          frame = window.requestAnimationFrame(animate)
        }
        frame = window.requestAnimationFrame(animate)

        cleanup = () => {
          window.cancelAnimationFrame(frame)
          resizeObserver.disconnect()
          intersectionObserver.disconnect()
          host.removeEventListener('pointerdown', onPointerDown)
          host.removeEventListener('pointermove', onPointerMove)
          host.removeEventListener('pointerup', stopDragging)
          host.removeEventListener('pointercancel', stopDragging)
          host.removeEventListener('keydown', onKeyDown)
          geometries.forEach((geometry) => geometry.dispose())
          materials.forEach((material) => material.dispose())
          earthTexture?.dispose()
          renderer.dispose()
          renderer.forceContextLoss()
          renderer.domElement.remove()
        }
      })
      .catch((error: unknown) => {
        console.error('Impossible de charger le globe interactif :', error)
        if (!disposed) setRuntimeState('error')
      })

    return () => {
      disposed = true
      cleanup()
    }
  }, [useStaticView])

  return (
    <div
      ref={hostRef}
      className={`globe globe--${state}`}
      role="group"
      tabIndex={state === 'ready' ? 0 : undefined}
      aria-label={
        state === 'ready'
          ? 'Globe interactif. Faites-le glisser ou utilisez les flèches gauche et droite pour le faire pivoter.'
          : 'Globe représentant l’écosystème mondial HUMANET.'
      }
    >
      <img
        className="globe__fallback"
        src="/assets/globe-fallback.webp"
        alt=""
        width="600"
        height="600"
        aria-hidden="true"
      />
      {state === 'loading' && <span className="globe__status">Chargement du globe 3D…</span>}
      {state === 'error' && (
        <span className="globe__status">
          Globe interactif indisponible ; affichage d’une vue statique.
        </span>
      )}
    </div>
  )
}
