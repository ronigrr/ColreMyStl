import { useState, useRef } from 'react'
import { useRegions } from './context/RegionContext.jsx'
import { parseSTL } from './lib/stlParser.js'
import Viewport from './components/Viewport.jsx'
import RegionPanel from './components/RegionPanel.jsx'
import Toolbar from './components/Toolbar.jsx'
import './styles/app.css'

export default function App() {
  const [mesh, setMesh] = useState(null)
  const [mode, setMode] = useState('view')
  const [angleThreshold, setAngleThreshold] = useState(30)
  const [activeRegionId, setActiveRegionId] = useState(null)
  const { state, dispatch } = useRegions()
  const fileInputRef = useRef(null)
  const viewportRef = useRef(null)

  async function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return
    const buffer = await file.arrayBuffer()
    const parsed = parseSTL(buffer)
    dispatch({ type: 'INIT', totalFaces: parsed.faceCount })
    setMesh(parsed)
    setMode('view')
    setActiveRegionId(null)
  }

  function handleFacePainted(regionId, faceIndices) {
    dispatch({ type: 'ASSIGN_FACES', id: regionId, faceIndices })
  }

  return (
    <div className="app">
      <header className="app-header">
        <input ref={fileInputRef} type="file" accept=".stl" style={{ display: 'none' }} onChange={handleFileChange} />
        <button onClick={() => fileInputRef.current.click()}>Upload STL</button>
        <div className="header-right">
          <button>⚙ API Key</button>
          <button disabled={!mesh}>Export 3MF</button>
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
                onAutoDetect={() => {}}
                detecting={false}
              />
              <hr style={{ border: 'none', borderTop: '1px solid #333' }} />
              <RegionPanel activeRegionId={activeRegionId} setActiveRegionId={setActiveRegionId} />
            </>
          ) : (
            <p style={{ color: '#555', fontSize: 13, textAlign: 'center', marginTop: 40 }}>Upload an STL file to begin</p>
          )}
        </aside>
      </main>
    </div>
  )
}
