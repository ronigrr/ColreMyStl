import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { floodFillFromFace } from '../lib/islandBuilder.js'
import { useRegions } from '../context/RegionContext.jsx'

const Viewport = forwardRef(function Viewport(
  { mesh, mode, angleThreshold, activeRegionId, onFacePainted },
  ref
) {
  const containerRef = useRef(null)
  const sceneRef = useRef({})
  // Refs keep event-handler closures from going stale without re-mounting the scene
  const modeRef = useRef(mode)
  const meshRef = useRef(mesh)
  const thresholdRef = useRef(angleThreshold)
  const activeRegionRef = useRef(activeRegionId)
  const onFacePaintedRef = useRef(onFacePainted)

  useEffect(() => { modeRef.current = mode }, [mode])
  useEffect(() => { meshRef.current = mesh }, [mesh])
  useEffect(() => { thresholdRef.current = angleThreshold }, [angleThreshold])
  useEffect(() => { activeRegionRef.current = activeRegionId }, [activeRegionId])
  useEffect(() => { onFacePaintedRef.current = onFacePainted }, [onFacePainted])

  const { state } = useRegions()

  // Mount Three.js scene once
  useEffect(() => {
    const container = containerRef.current
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.setClearColor(0x1a1a1a)
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.01, 1000)
    camera.position.set(0, 0, 3)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true

    scene.add(new THREE.AmbientLight(0xffffff, 0.5))
    const dir = new THREE.DirectionalLight(0xffffff, 1)
    dir.position.set(1, 2, 3)
    scene.add(dir)

    const raycaster = new THREE.Raycaster()

    function onClick(e) {
      if (modeRef.current !== 'paint') return
      if (!sceneRef.current.meshObj || !meshRef.current || !activeRegionRef.current) return
      const rect = renderer.domElement.getBoundingClientRect()
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(mouse, camera)
      const hits = raycaster.intersectObject(sceneRef.current.meshObj)
      if (!hits.length) return
      const m = meshRef.current
      const filled = floodFillFromFace(hits[0].faceIndex, m.positions, m.normals, m.faceCount, thresholdRef.current)
      onFacePaintedRef.current(activeRegionRef.current, filled)
    }

    renderer.domElement.addEventListener('click', onClick)

    let animId
    const animate = () => {
      animId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    const onResize = () => {
      camera.aspect = container.clientWidth / container.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(container.clientWidth, container.clientHeight)
    }
    window.addEventListener('resize', onResize)

    sceneRef.current = { renderer, scene, camera, controls, meshObj: null }

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('click', onClick)
      controls.dispose()
      renderer.dispose()
      container.removeChild(renderer.domElement)
    }
  }, [])

  // Reload geometry when mesh changes
  useEffect(() => {
    const { scene } = sceneRef.current
    if (!scene || !mesh) return
    if (sceneRef.current.meshObj) {
      scene.remove(sceneRef.current.meshObj)
      sceneRef.current.meshObj.geometry.dispose()
      sceneRef.current.meshObj.material.dispose()
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions.slice(), 3))

    const faceNormals = computeFaceNormals(mesh.positions, mesh.faceCount)
    const vertNormals = new Float32Array(mesh.faceCount * 9)
    for (let f = 0; f < mesh.faceCount; f++) {
      for (let v = 0; v < 3; v++) {
        vertNormals[f*9+v*3]   = faceNormals[f*3]
        vertNormals[f*9+v*3+1] = faceNormals[f*3+1]
        vertNormals[f*9+v*3+2] = faceNormals[f*3+2]
      }
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(vertNormals, 3))

    const colors = new Float32Array(mesh.faceCount * 9).fill(0.4)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const material = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const meshObj = new THREE.Mesh(geometry, material)

    geometry.computeBoundingBox()
    const center = new THREE.Vector3()
    geometry.boundingBox.getCenter(center)
    meshObj.position.sub(center)

    geometry.computeBoundingSphere()
    meshObj.scale.setScalar(2 / geometry.boundingSphere.radius)

    scene.add(meshObj)
    sceneRef.current.meshObj = meshObj
  }, [mesh])

  // Update face colors when region store changes
  useEffect(() => {
    const { meshObj } = sceneRef.current
    if (!meshObj || !mesh) return
    const arr = meshObj.geometry.attributes.color.array
    arr.fill(0.4)
    for (const region of state.regions) {
      const c = new THREE.Color(region.color)
      for (const f of region.faceIndices) {
        for (let v = 0; v < 3; v++) {
          arr[f*9+v*3] = c.r; arr[f*9+v*3+1] = c.g; arr[f*9+v*3+2] = c.b
        }
      }
    }
    meshObj.geometry.attributes.color.needsUpdate = true
  }, [state.regions, mesh])

  // Expose screenshot capture to parent via ref
  useImperativeHandle(ref, () => ({
    captureScreenshots(islands) {
      const { renderer, scene, camera, meshObj } = sceneRef.current
      if (!meshObj) return null

      renderer.render(scene, camera)
      const normalCanvas = document.createElement('canvas')
      normalCanvas.width = renderer.domElement.width
      normalCanvas.height = renderer.domElement.height
      normalCanvas.getContext('2d').drawImage(renderer.domElement, 0, 0)

      const colorAttr = meshObj.geometry.attributes.color
      const backup = colorAttr.array.slice()
      const arr = colorAttr.array
      arr.fill(0.1)
      for (const island of islands) {
        const c = new THREE.Color(island.color)
        for (const f of island.faceIndices) {
          for (let v = 0; v < 3; v++) {
            arr[f*9+v*3] = c.r; arr[f*9+v*3+1] = c.g; arr[f*9+v*3+2] = c.b
          }
        }
      }
      colorAttr.needsUpdate = true

      const origMat = meshObj.material
      meshObj.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
      renderer.render(scene, camera)

      const islandCanvas = document.createElement('canvas')
      islandCanvas.width = renderer.domElement.width
      islandCanvas.height = renderer.domElement.height
      islandCanvas.getContext('2d').drawImage(renderer.domElement, 0, 0)

      meshObj.material.dispose()
      meshObj.material = origMat
      colorAttr.array.set(backup)
      colorAttr.needsUpdate = true
      renderer.render(scene, camera)

      return { normalCanvas, islandCanvas }
    }
  }))

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', cursor: mode === 'paint' ? 'crosshair' : 'grab' }}
    />
  )
})

export default Viewport

function computeFaceNormals(positions, faceCount) {
  const normals = new Float32Array(faceCount * 3)
  for (let f = 0; f < faceCount; f++) {
    const o = f * 9
    const ax = positions[o],   ay = positions[o+1], az = positions[o+2]
    const bx = positions[o+3], by = positions[o+4], bz = positions[o+5]
    const cx = positions[o+6], cy = positions[o+7], cz = positions[o+8]
    const ex = bx-ax, ey = by-ay, ez = bz-az
    const fx = cx-ax, fy = cy-ay, fz = cz-az
    const nx = ey*fz - ez*fy, ny = ez*fx - ex*fz, nz = ex*fy - ey*fx
    const len = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1
    normals[f*3] = nx/len; normals[f*3+1] = ny/len; normals[f*3+2] = nz/len
  }
  return normals
}
