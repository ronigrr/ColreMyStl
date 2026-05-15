import { useState, useEffect } from 'react'

const STORAGE_KEY = 'colremystl_gemini_key'

export function getStoredApiKey() {
  return localStorage.getItem(STORAGE_KEY) ?? ''
}

export default function SettingsModal({ onClose }) {
  const [key, setKey] = useState('')

  useEffect(() => { setKey(getStoredApiKey()) }, [])

  function handleSave() {
    localStorage.setItem(STORAGE_KEY, key.trim())
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Gemini API Key</h2>
        <p className="modal-hint">Stored locally in your browser. Never sent to any server except Google's API directly.</p>
        <input
          type="password" value={key} autoFocus
          onChange={e => setKey(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          placeholder="AIza..."
          className="api-key-input"
        />
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  )
}
