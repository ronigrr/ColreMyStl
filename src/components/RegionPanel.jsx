import { useState } from 'react'
import { useRegions, createRegion } from '../context/RegionContext.jsx'

const PALETTE = ['#e74c3c','#3498db','#2ecc71','#f1c40f','#9b59b6','#e67e22','#1abc9c','#e91e63']

export default function RegionPanel({ activeRegionId, setActiveRegionId }) {
  const { state, dispatch } = useRegions()
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')

  function addRegion() {
    const region = createRegion(
      `Region ${state.regions.length + 1}`,
      PALETTE[state.regions.length % PALETTE.length]
    )
    dispatch({ type: 'ADD_REGION', region })
    setActiveRegionId(region.id)
  }

  function startRename(r) {
    setEditingId(r.id)
    setEditingName(r.name)
  }

  function commitRename(id) {
    if (editingName.trim()) dispatch({ type: 'RENAME_REGION', id, name: editingName.trim() })
    setEditingId(null)
  }

  return (
    <div className="region-panel">
      <div className="panel-header">
        <span className="panel-title">Regions</span>
        <button className="small" onClick={addRegion}>+ Add</button>
      </div>
      <ul className="region-list">
        {state.regions.map(r => (
          <li
            key={r.id}
            className={`region-item ${activeRegionId === r.id ? 'active' : ''}`}
            onClick={() => setActiveRegionId(r.id)}
          >
            <input
              type="color" value={r.color}
              onClick={e => e.stopPropagation()}
              onChange={e => dispatch({ type: 'RECOLOR_REGION', id: r.id, color: e.target.value })}
              className="color-swatch"
            />
            {editingId === r.id ? (
              <input
                autoFocus value={editingName}
                onChange={e => setEditingName(e.target.value)}
                onBlur={() => commitRename(r.id)}
                onKeyDown={e => e.key === 'Enter' && commitRename(r.id)}
                onClick={e => e.stopPropagation()}
                className="region-name-input"
              />
            ) : (
              <span className="region-name" onDoubleClick={() => startRename(r)}>{r.name}</span>
            )}
            <span className="face-count">{r.faceIndices.size}</span>
            <button className="icon-btn" onClick={e => {
              e.stopPropagation()
              dispatch({ type: 'REMOVE_REGION', id: r.id })
              if (activeRegionId === r.id) setActiveRegionId(null)
            }}>🗑</button>
          </li>
        ))}
        {state.regions.length === 0 && (
          <li className="empty-hint">Click "Detect Regions" or "+ Add"</li>
        )}
      </ul>
    </div>
  )
}
