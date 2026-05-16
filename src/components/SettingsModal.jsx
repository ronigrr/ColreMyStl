import { useState, useEffect } from 'react'

const KEY_STORAGE  = 'colremystl_gemini_key'
const MODEL_STORAGE = 'colremystl_gemini_model'

const MODELS = [
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
]

export function getStoredApiKey() {
  return localStorage.getItem(KEY_STORAGE) ?? ''
}

export function getStoredModel() {
  return localStorage.getItem(MODEL_STORAGE) ?? 'gemini-1.5-flash'
}

export default function SettingsModal({ onClose }) {
  const [key, setKey] = useState('')
  const [model, setModel] = useState('gemini-1.5-flash')

  useEffect(() => {
    setKey(getStoredApiKey())
    setModel(getStoredModel())
  }, [])

  function handleSave() {
    localStorage.setItem(KEY_STORAGE, key.trim())
    localStorage.setItem(MODEL_STORAGE, model)
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Gemini Settings</h2>
        <p className="modal-hint">Stored locally in your browser. Never sent to any server except Google's API directly.</p>
        <label className="modal-label">API Key</label>
        <input
          type="password" value={key} autoFocus
          onChange={e => setKey(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          placeholder="AIza..."
          className="api-key-input"
        />
        <label className="modal-label">Model</label>
        <select value={model} onChange={e => setModel(e.target.value)} className="api-key-input">
          {MODELS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  )
}
