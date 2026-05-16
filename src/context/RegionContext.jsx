import { createContext, useContext, useReducer } from 'react'

export function createRegion(name, color, faceIndices = new Set()) {
  return { id: crypto.randomUUID(), name, color, faceIndices: new Set(faceIndices) }
}

export function regionReducer(state, action) {
  switch (action.type) {
    case 'INIT':
      return { regions: [], totalFaces: action.totalFaces }

    case 'ADD_REGION':
      return { ...state, regions: [...state.regions, action.region] }

    case 'REMOVE_REGION':
      return { ...state, regions: state.regions.filter(r => r.id !== action.id) }

    case 'RENAME_REGION':
      return {
        ...state,
        regions: state.regions.map(r =>
          r.id === action.id ? { ...r, name: action.name } : r
        ),
      }

    case 'RECOLOR_REGION':
      return {
        ...state,
        regions: state.regions.map(r =>
          r.id === action.id ? { ...r, color: action.color } : r
        ),
      }

    case 'ASSIGN_FACES': {
      const incoming = new Set(action.faceIndices)
      return {
        ...state,
        regions: state.regions.map(r => {
          if (r.id === action.id) {
            const next = new Set(r.faceIndices)
            incoming.forEach(f => next.add(f))
            return { ...r, faceIndices: next }
          }
          const next = new Set(r.faceIndices)
          incoming.forEach(f => next.delete(f))
          return { ...r, faceIndices: next }
        }),
      }
    }

    case 'MERGE_REGIONS': {
      const source = state.regions.find(r => r.id === action.sourceId)
      if (!source) return state
      return {
        ...state,
        regions: state.regions
          .filter(r => r.id !== action.sourceId)
          .map(r => {
            if (r.id !== action.targetId) return r
            const next = new Set(r.faceIndices)
            source.faceIndices.forEach(f => next.add(f))
            return { ...r, faceIndices: next }
          }),
      }
    }

    default:
      return state
  }
}

const RegionContext = createContext(null)

export function RegionProvider({ children }) {
  const [state, dispatch] = useReducer(regionReducer, { regions: [], totalFaces: 0 })
  return <RegionContext.Provider value={{ state, dispatch }}>{children}</RegionContext.Provider>
}

export function useRegions() {
  const ctx = useContext(RegionContext)
  if (!ctx) throw new Error('useRegions must be used inside RegionProvider')
  return ctx
}
