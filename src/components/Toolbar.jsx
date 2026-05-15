export default function Toolbar({ mode, setMode, angleThreshold, setAngleThreshold, activeRegionId, setActiveRegionId, regions, onAutoDetect, detecting }) {
  return (
    <div className="toolbar">
      <div className="tool-group">
        <span className="tool-label">Mode</span>
        <div className="tool-buttons">
          {['view', 'paint'].map(m => (
            <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>
              {m === 'view' ? '🖐 View' : '🖌 Paint'}
            </button>
          ))}
        </div>
      </div>
      <div className="tool-group">
        <button onClick={onAutoDetect} disabled={detecting}>
          {detecting ? 'Detecting...' : '✨ Detect Regions'}
        </button>
      </div>
      <div className="tool-group">
        <span className="tool-label">Angle threshold: {angleThreshold}°</span>
        <input type="range" min="5" max="90" value={angleThreshold}
          onChange={e => setAngleThreshold(Number(e.target.value))} />
      </div>
      {mode === 'paint' && regions.length > 0 && (
        <div className="tool-group">
          <span className="tool-label">Active region</span>
          <select value={activeRegionId ?? ''} onChange={e => setActiveRegionId(e.target.value)}>
            {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      )}
    </div>
  )
}
