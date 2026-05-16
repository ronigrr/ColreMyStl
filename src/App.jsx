import { useState, useRef } from 'react'
import { useRegions, createRegion } from './context/RegionContext.jsx'
import { parseSTL } from './lib/stlParser.js'
import { buildIslands } from './lib/islandBuilder.js'
import { segmentWithGemini, captureCanvasBase64 } from './lib/aiSegmenter.js'
import { exportThreeMF } from './lib/threeMFExporter.js'
import Viewport from './components/Viewport.jsx'
import RegionPanel from './components/RegionPanel.jsx'
import Toolbar from './components/Toolbar.jsx'
import SettingsModal, { getStoredApiKey, getStoredModel } from './components/SettingsModal.jsx'
import './styles/app.css'
import { PALETTE } from './lib/palette.js'

export default function App() {
  const [mesh, setMesh] = useState(null)
  const [mode, setMode] = useState('view')
  const [angleThreshold, setAngleThreshold] = useState(30)
  const [activeRegionId, setActiveRegionId] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [error, setError] = useState(null)
  const { state, dispatch } = useRegions()
  const fileInputRef = useRef(null)
  const viewportRef = useRef(null)

  async function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return
    setError(null)
    try {
      const buffer = await file.arrayBuffer()
      const parsed = parseSTL(buffer)
      dispatch({ type: 'INIT', totalFaces: parsed.faceCount })
      setMesh(parsed)
      setMode('view')
      setActiveRegionId(null)
      if (parsed.faceCount > 400000) {
        setError(`Large model: ${parsed.faceCount.toLocaleString()} faces — island building may be slow.`)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  function handleFacePainted(regionId, faceIndices) {
    dispatch({ type: 'ASSIGN_FACES', id: regionId, faceIndices })
  }

  async function handleAutoDetect() {
    const apiKey = getStoredApiKey()
    if (!apiKey) { setShowSettings(true); return }
    if (!mesh) return

    setDetecting(true)
    setError(null)

    try {
      const allIslands = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, angleThreshold)

      // Merge islands smaller than 0.5% of total faces into the largest island
      const minFaces = Math.max(1, Math.floor(mesh.faceCount * 0.005))
      const large = allIslands.filter(i => i.faceIndices.length >= minFaces)
      const smallFaces = allIslands
        .filter(i => i.faceIndices.length < minFaces)
        .flatMap(i => i.faceIndices)
      const islands = large.length > 0
        ? large.map((isl, i) => i === 0 && smallFaces.length > 0
            ? { ...isl, faceIndices: [...isl.faceIndices, ...smallFaces] }
            : isl)
        : allIslands

      const screenshots = viewportRef.current?.captureScreenshots(islands)
      if (!screenshots) throw new Error('Could not capture viewport screenshots.')

      const normalB64 = captureCanvasBase64(screenshots.normalCanvas)
      const islandB64 = captureCanvasBase64(screenshots.islandCanvas)

      const colorMap = await segmentWithGemini({ apiKey, model: getStoredModel(), normalImageBase64: normalB64, islandImageBase64: islandB64 })
      if (!colorMap) throw new Error('Gemini returned an unreadable response. Try again or add regions manually.')

      dispatch({ type: 'INIT', totalFaces: mesh.faceCount })
      let paletteIndex = 0
      for (const island of islands) {
        const name = colorMap[island.color.toLowerCase()]
        if (!name || name === 'unknown') continue
        const region = createRegion(name, PALETTE[paletteIndex % PALETTE.length], new Set(island.faceIndices))
        dispatch({ type: 'ADD_REGION', region })
        paletteIndex++
      }
      setActiveRegionId(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setDetecting(false)
    }
  }

  async function handleExport() {
    if (!mesh) return
    try {
      await exportThreeMF(mesh, state.regions)
    } catch (err) {
      setError(`Export failed: ${err.message}`)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <input ref={fileInputRef} type="file" accept=".stl" style={{ display: 'none' }} onChange={handleFileChange} />
        <button onClick={() => fileInputRef.current.click()}>Upload STL</button>
        <div className="header-right">
          <button onClick={() => setShowSettings(true)}>⚙ API Key</button>
          <button disabled={!mesh} onClick={handleExport}>Export 3MF</button>
        </div>
      </header>
      <main className="app-body">
        <div className="viewport-area">
          <Viewport
            ref={viewportRef}
            mesh={mesh}
            mode={mode}
            angleThreshold={angleThreshold}
            activeRegionId={activeRegionId}
            onFacePainted={handleFacePainted}
          />
        </div>
        <aside className="sidebar">
          {mesh ? (
            <>
              <Toolbar
                mode={mode} setMode={setMode}
                angleThreshold={angleThreshold} setAngleThreshold={setAngleThreshold}
                activeRegionId={activeRegionId} setActiveRegionId={setActiveRegionId}
                regions={state.regions}
                onAutoDetect={handleAutoDetect}
                detecting={detecting}
              />
              {error && <p style={{ color: '#e74c3c', fontSize: 12, lineHeight: 1.5 }}>{error}</p>}
              <hr style={{ border: 'none', borderTop: '1px solid #333' }} />
              <RegionPanel activeRegionId={activeRegionId} setActiveRegionId={setActiveRegionId} />
            </>
          ) : (
            <p style={{ color: '#555', fontSize: 13, textAlign: 'center', marginTop: 40 }}>Upload an STL file to begin</p>
          )}
        </aside>
      </main>
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  )
}
