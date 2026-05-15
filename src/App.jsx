import { useState, useRef } from 'react'
import { useRegions } from './context/RegionContext.jsx'
import { parseSTL } from './lib/stlParser.js'
import Viewport from './components/Viewport.jsx'
import './styles/app.css'

export default function App() {
  const [mesh, setMesh] = useState(null)
  const { dispatch } = useRegions()
  const fileInputRef = useRef(null)
  const viewportRef = useRef(null)

  async function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return
    const buffer = await file.arrayBuffer()
    const parsed = parseSTL(buffer)
    dispatch({ type: 'INIT', totalFaces: parsed.faceCount })
    setMesh(parsed)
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
            mode="view"
            angleThreshold={30}
            activeRegionId={null}
            onFacePainted={() => {}}
          />
        </div>
        <aside className="sidebar">
          <p style={{ color: '#555', fontSize: 13, textAlign: 'center', marginTop: 40 }}>
            {mesh ? `${mesh.faceCount.toLocaleString()} faces loaded` : 'Upload an STL file to begin'}
          </p>
        </aside>
      </main>
    </div>
  )
}
