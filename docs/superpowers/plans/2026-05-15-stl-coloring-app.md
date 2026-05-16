# STL Region Coloring App — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a React web app that loads an STL file, auto-detects semantic regions via Gemini Vision API, lets users paint/refine regions manually, and exports a colored `.3mf` file ready for multi-color 3D printing.

**Architecture:** Island-then-label — mesh pre-processed into geometrically connected face groups (islands) locally, both a normal render and island-colored render sent to Gemini Vision, AI response mapped back to face groups. Manual paint mode uses face-normal flood-fill. State managed via `useReducer` + React context. No backend required.

**Tech Stack:** React 18, Vite, Three.js, `@google/generative-ai`, `jszip`, Vitest + jsdom

---

## File Structure

```
src/
├── main.jsx
├── App.jsx
├── context/
│   └── RegionContext.jsx          # useReducer store + React context
├── lib/
│   ├── stlParser.js               # Binary/ASCII STL → { positions, normals, faceCount }
│   ├── islandBuilder.js           # Face adjacency graph + flood-fill islands
│   ├── aiSegmenter.js             # Gemini API call + JSON response parsing
│   └── threeMFExporter.js         # jszip + XML → .3mf download
├── components/
│   ├── Viewport.jsx               # Three.js canvas, orbit, paint modes
│   ├── RegionPanel.jsx            # Region list with color swatches
│   ├── Toolbar.jsx                # Mode buttons + angle threshold slider
│   └── SettingsModal.jsx          # API key input → localStorage
└── styles/
    └── app.css
tests/
├── setup.js
├── stlParser.test.js
├── islandBuilder.test.js
├── regionContext.test.js
├── aiSegmenter.test.js
└── threeMFExporter.test.js
```

---

## Task 1: Project Setup

**Files:**
- Create: `vite.config.js`
- Create: `src/main.jsx`
- Create: `src/App.jsx`
- Create: `src/styles/app.css`
- Create: `tests/setup.js`

- [ ] **Step 1: Scaffold Vite React project**

```bash
npm create vite@latest . -- --template react --force
```

Expected output: Vite scaffold creates `src/App.jsx`, `vite.config.js`, `package.json`, `index.html`.

- [ ] **Step 2: Install runtime dependencies**

```bash
npm install three @google/generative-ai jszip
```

- [ ] **Step 3: Install dev dependencies**

```bash
npm install -D vitest @vitest/ui jsdom @testing-library/react @testing-library/jest-dom
```

- [ ] **Step 4: Configure Vitest in vite.config.js**

Replace entire `vite.config.js`:

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
  },
})
```

- [ ] **Step 5: Create tests/setup.js**

```js
import '@testing-library/jest-dom'
```

- [ ] **Step 6: Replace src/App.jsx with layout skeleton**

```jsx
import './styles/app.css'

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <button>Upload STL</button>
        <div className="header-right">
          <button>⚙ API Key</button>
          <button>Export 3MF</button>
        </div>
      </header>
      <main className="app-body">
        <div className="viewport-area" />
        <aside className="sidebar" />
      </main>
    </div>
  )
}
```

- [ ] **Step 7: Create src/styles/app.css**

```css
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #1a1a1a; color: #eee; height: 100vh; overflow: hidden; }
.app { display: flex; flex-direction: column; height: 100vh; }
.app-header { display: flex; align-items: center; justify-content: space-between; padding: 8px 16px; background: #2a2a2a; border-bottom: 1px solid #444; gap: 8px; }
.header-right { display: flex; gap: 8px; }
.app-body { display: flex; flex: 1; overflow: hidden; }
.viewport-area { flex: 1; position: relative; }
.sidebar { width: 280px; background: #222; border-left: 1px solid #444; display: flex; flex-direction: column; overflow-y: auto; padding: 12px; gap: 16px; }
button { background: #3a3a3a; color: #eee; border: 1px solid #555; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; }
button:hover { background: #4a4a4a; }
button:disabled { opacity: 0.4; cursor: not-allowed; }
```

- [ ] **Step 8: Verify dev server starts**

```bash
npm run dev
```

Expected: Browser shows a minimal dark layout with header buttons. No errors in console.

- [ ] **Step 9: Commit**

```bash
git init
git add .
git commit -m "feat: scaffold Vite React app with layout skeleton"
```

---

## Task 2: STL Parser

**Files:**
- Create: `src/lib/stlParser.js`
- Create: `tests/stlParser.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/stlParser.test.js`:

```js
import { parseSTL } from '../src/lib/stlParser.js'

function makeBinarySTL(triangles) {
  const buf = new ArrayBuffer(84 + triangles.length * 50)
  const v = new DataView(buf)
  v.setUint32(80, triangles.length, true)
  triangles.forEach((tri, i) => {
    const o = 84 + i * 50
    v.setFloat32(o,     tri.normal[0], true)
    v.setFloat32(o + 4, tri.normal[1], true)
    v.setFloat32(o + 8, tri.normal[2], true)
    for (let j = 0; j < 3; j++) {
      v.setFloat32(o + 12 + j * 12,     tri.verts[j][0], true)
      v.setFloat32(o + 12 + j * 12 + 4, tri.verts[j][1], true)
      v.setFloat32(o + 12 + j * 12 + 8, tri.verts[j][2], true)
    }
    v.setUint16(o + 48, 0, true)
  })
  return buf
}

describe('parseSTL', () => {
  it('parses a single-triangle binary STL', () => {
    const buf = makeBinarySTL([{ normal: [0,0,1], verts: [[0,0,0],[1,0,0],[0,1,0]] }])
    const result = parseSTL(buf)
    expect(result.faceCount).toBe(1)
    expect(result.positions.length).toBe(9)
    expect(result.normals.length).toBe(3)
    expect(result.positions[0]).toBeCloseTo(0)
    expect(result.positions[3]).toBeCloseTo(1)
  })

  it('parses a two-triangle binary STL', () => {
    const buf = makeBinarySTL([
      { normal: [0,0,1], verts: [[0,0,0],[1,0,0],[0,1,0]] },
      { normal: [0,1,0], verts: [[0,0,0],[1,0,0],[0,0,1]] },
    ])
    const result = parseSTL(buf)
    expect(result.faceCount).toBe(2)
    expect(result.positions.length).toBe(18)
    expect(result.normals.length).toBe(6)
  })

  it('parses an ASCII STL', () => {
    const ascii = `solid test
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 1 0 0
      vertex 0 1 0
    endloop
  endfacet
endsolid test`
    const buf = new TextEncoder().encode(ascii).buffer
    const result = parseSTL(buf)
    expect(result.faceCount).toBe(1)
    expect(result.positions[3]).toBeCloseTo(1)
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx vitest run tests/stlParser.test.js
```

Expected: FAIL — `parseSTL is not a function`.

- [ ] **Step 3: Implement src/lib/stlParser.js**

```js
export function parseSTL(buffer) {
  const header = new TextDecoder().decode(new Uint8Array(buffer, 0, 80))
  return header.trimStart().startsWith('solid')
    ? parseASCII(buffer)
    : parseBinary(buffer)
}

function parseBinary(buffer) {
  const view = new DataView(buffer)
  const faceCount = view.getUint32(80, true)
  const positions = new Float32Array(faceCount * 9)
  const normals = new Float32Array(faceCount * 3)
  for (let i = 0; i < faceCount; i++) {
    const o = 84 + i * 50
    normals[i * 3]     = view.getFloat32(o,     true)
    normals[i * 3 + 1] = view.getFloat32(o + 4, true)
    normals[i * 3 + 2] = view.getFloat32(o + 8, true)
    for (let j = 0; j < 3; j++) {
      positions[i * 9 + j * 3]     = view.getFloat32(o + 12 + j * 12,     true)
      positions[i * 9 + j * 3 + 1] = view.getFloat32(o + 12 + j * 12 + 4, true)
      positions[i * 9 + j * 3 + 2] = view.getFloat32(o + 12 + j * 12 + 8, true)
    }
  }
  return { positions, normals, faceCount }
}

function parseASCII(buffer) {
  const text = new TextDecoder().decode(buffer)
  const posArr = []
  const normArr = []
  const re = /facet normal\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)[\s\S]*?vertex\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+vertex\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+vertex\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)/g
  let m
  while ((m = re.exec(text)) !== null) {
    normArr.push(+m[1], +m[2], +m[3])
    posArr.push(+m[4], +m[5], +m[6], +m[7], +m[8], +m[9], +m[10], +m[11], +m[12])
  }
  return {
    positions: new Float32Array(posArr),
    normals: new Float32Array(normArr),
    faceCount: normArr.length / 3,
  }
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npx vitest run tests/stlParser.test.js
```

Expected: PASS — 3 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stlParser.js tests/stlParser.test.js tests/setup.js vite.config.js
git commit -m "feat: add STL parser for binary and ASCII formats"
```

---

## Task 3: Island Builder

**Files:**
- Create: `src/lib/islandBuilder.js`
- Create: `tests/islandBuilder.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/islandBuilder.test.js`:

```js
import { buildIslands, floodFillFromFace } from '../src/lib/islandBuilder.js'

// 3 faces: face 0+1 coplanar (normal [0,0,1]), face 2 perpendicular (normal [0,1,0])
// Face 0 and 1 share edge at x=0..1, y=1, z=0
function makeTestGeometry() {
  const positions = new Float32Array([
    0,0,0, 1,0,0, 0,1,0,   // face 0 - normal [0,0,1]
    1,0,0, 1,1,0, 0,1,0,   // face 1 - normal [0,0,1], shares edge (1,0,0)-(0,1,0) with face 0
    0,1,0, 1,1,0, 1,1,1,   // face 2 - normal [0,1,0], perpendicular to face 0/1
  ])
  const normals = new Float32Array([0,0,1, 0,0,1, 0,1,0])
  return { positions, normals, faceCount: 3 }
}

describe('buildIslands', () => {
  it('groups coplanar adjacent faces into the same island', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const islands = buildIslands(positions, normals, faceCount, 30)
    const idxOf = f => islands.findIndex(isl => isl.faceIndices.includes(f))
    expect(idxOf(0)).toBe(idxOf(1))
  })

  it('separates perpendicular faces into different islands', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const islands = buildIslands(positions, normals, faceCount, 30)
    const idxOf = f => islands.findIndex(isl => isl.faceIndices.includes(f))
    expect(idxOf(0)).not.toBe(idxOf(2))
  })

  it('assigns a unique hex color to each island', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const islands = buildIslands(positions, normals, faceCount, 30)
    const colors = islands.map(i => i.color)
    expect(new Set(colors).size).toBe(colors.length)
    colors.forEach(c => expect(c).toMatch(/^#[0-9a-f]{6}$/))
  })

  it('covers every face across all islands', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const islands = buildIslands(positions, normals, faceCount, 30)
    const allFaces = islands.flatMap(i => i.faceIndices)
    expect(new Set(allFaces).size).toBe(faceCount)
  })
})

describe('floodFillFromFace', () => {
  it('includes connected coplanar faces when threshold is wide enough', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const result = floodFillFromFace(0, positions, normals, faceCount, 45)
    expect(result).toContain(0)
    expect(result).toContain(1)
  })

  it('excludes perpendicular faces beyond threshold', () => {
    const { positions, normals, faceCount } = makeTestGeometry()
    const result = floodFillFromFace(0, positions, normals, faceCount, 45)
    expect(result).not.toContain(2)
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx vitest run tests/islandBuilder.test.js
```

Expected: FAIL — `buildIslands is not a function`.

- [ ] **Step 3: Implement src/lib/islandBuilder.js**

```js
function buildAdjacency(positions, faceCount) {
  const edgeMap = new Map()
  for (let f = 0; f < faceCount; f++) {
    for (let e = 0; e < 3; e++) {
      const v1 = f * 9 + e * 3
      const v2 = f * 9 + ((e + 1) % 3) * 3
      const k1 = `${positions[v1].toFixed(4)},${positions[v1+1].toFixed(4)},${positions[v1+2].toFixed(4)}`
      const k2 = `${positions[v2].toFixed(4)},${positions[v2+1].toFixed(4)},${positions[v2+2].toFixed(4)}`
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`
      if (!edgeMap.has(key)) edgeMap.set(key, [])
      edgeMap.get(key).push(f)
    }
  }
  const adj = Array.from({ length: faceCount }, () => [])
  for (const faces of edgeMap.values()) {
    if (faces.length === 2) {
      adj[faces[0]].push(faces[1])
      adj[faces[1]].push(faces[0])
    }
  }
  return adj
}

function angleBetween(normals, f1, f2) {
  const dot = normals[f1*3]*normals[f2*3] + normals[f1*3+1]*normals[f2*3+1] + normals[f1*3+2]*normals[f2*3+2]
  return Math.acos(Math.max(-1, Math.min(1, dot))) * (180 / Math.PI)
}

function indexToColor(i) {
  const h = (i * 137.508) % 360
  const s = 0.9, l = 0.55
  const a = s * Math.min(l, 1 - l)
  const f = n => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return `#${[f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('')}`
}

export function floodFillFromFace(startFace, positions, normals, faceCount, thresholdDeg) {
  const adj = buildAdjacency(positions, faceCount)
  const visited = new Set([startFace])
  const queue = [startFace]
  while (queue.length > 0) {
    const f = queue.shift()
    for (const nb of adj[f]) {
      if (!visited.has(nb) && angleBetween(normals, f, nb) <= thresholdDeg) {
        visited.add(nb)
        queue.push(nb)
      }
    }
  }
  return Array.from(visited)
}

export function buildIslands(positions, normals, faceCount, thresholdDeg) {
  const adj = buildAdjacency(positions, faceCount)
  const assigned = new Uint8Array(faceCount)
  const islands = []
  for (let start = 0; start < faceCount; start++) {
    if (assigned[start]) continue
    const faceIndices = []
    const queue = [start]
    assigned[start] = 1
    while (queue.length > 0) {
      const f = queue.shift()
      faceIndices.push(f)
      for (const nb of adj[f]) {
        if (!assigned[nb] && angleBetween(normals, f, nb) <= thresholdDeg) {
          assigned[nb] = 1
          queue.push(nb)
        }
      }
    }
    islands.push({ id: islands.length, faceIndices, color: indexToColor(islands.length) })
  }
  return islands
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npx vitest run tests/islandBuilder.test.js
```

Expected: PASS — 6 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/lib/islandBuilder.js tests/islandBuilder.test.js
git commit -m "feat: add island builder with face adjacency and flood-fill"
```

---

## Task 4: Region Context (State Store)

**Files:**
- Create: `src/context/RegionContext.jsx`
- Create: `tests/regionContext.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/regionContext.test.js`:

```js
import { regionReducer, createRegion } from '../src/context/RegionContext.jsx'

const initial = { regions: [], totalFaces: 10 }

describe('regionReducer', () => {
  it('ADD_REGION adds a region with correct shape', () => {
    const region = createRegion('body', '#ff0000', new Set([0, 1, 2]))
    const state = regionReducer(initial, { type: 'ADD_REGION', region })
    expect(state.regions).toHaveLength(1)
    expect(state.regions[0].name).toBe('body')
    expect(state.regions[0].color).toBe('#ff0000')
    expect(state.regions[0].faceIndices.has(1)).toBe(true)
  })

  it('REMOVE_REGION removes by id', () => {
    const region = createRegion('body', '#ff0000', new Set([0, 1]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'REMOVE_REGION', id: region.id })
    expect(s2.regions).toHaveLength(0)
  })

  it('RENAME_REGION updates name without affecting other fields', () => {
    const region = createRegion('body', '#ff0000', new Set())
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'RENAME_REGION', id: region.id, name: 'teeth' })
    expect(s2.regions[0].name).toBe('teeth')
    expect(s2.regions[0].color).toBe('#ff0000')
  })

  it('RECOLOR_REGION updates color without affecting other fields', () => {
    const region = createRegion('body', '#ff0000', new Set())
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'RECOLOR_REGION', id: region.id, color: '#00ff00' })
    expect(s2.regions[0].color).toBe('#00ff00')
    expect(s2.regions[0].name).toBe('body')
  })

  it('ASSIGN_FACES moves faces to target region and removes from others', () => {
    const r1 = createRegion('body', '#ff0000', new Set([0, 1, 2]))
    const r2 = createRegion('teeth', '#ffff00', new Set([3, 4]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region: r1 })
    const s2 = regionReducer(s1, { type: 'ADD_REGION', region: r2 })
    const s3 = regionReducer(s2, { type: 'ASSIGN_FACES', id: r2.id, faceIndices: [1, 2] })
    expect(s3.regions.find(r => r.id === r1.id).faceIndices.has(1)).toBe(false)
    expect(s3.regions.find(r => r.id === r2.id).faceIndices.has(1)).toBe(true)
  })

  it('MERGE_REGIONS combines faceIndices into target and removes source', () => {
    const r1 = createRegion('body', '#ff0000', new Set([0, 1]))
    const r2 = createRegion('extra', '#00ff00', new Set([2, 3]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region: r1 })
    const s2 = regionReducer(s1, { type: 'ADD_REGION', region: r2 })
    const s3 = regionReducer(s2, { type: 'MERGE_REGIONS', targetId: r1.id, sourceId: r2.id })
    expect(s3.regions).toHaveLength(1)
    expect(s3.regions[0].faceIndices.has(2)).toBe(true)
    expect(s3.regions[0].faceIndices.has(0)).toBe(true)
  })

  it('INIT resets regions and sets totalFaces', () => {
    const region = createRegion('body', '#ff0000', new Set([0]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'INIT', totalFaces: 500 })
    expect(s2.regions).toHaveLength(0)
    expect(s2.totalFaces).toBe(500)
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx vitest run tests/regionContext.test.js
```

Expected: FAIL — `regionReducer is not a function`.

- [ ] **Step 3: Implement src/context/RegionContext.jsx**

```jsx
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
  return useContext(RegionContext)
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npx vitest run tests/regionContext.test.js
```

Expected: PASS — 7 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/context/RegionContext.jsx tests/regionContext.test.js
git commit -m "feat: add region store with useReducer and React context"
```

---

## Task 5: Three.js Viewport (Load + Render)

**Files:**
- Create: `src/components/Viewport.jsx`
- Modify: `src/main.jsx`
- Modify: `src/App.jsx`

- [ ] **Step 1: Update src/main.jsx to wrap app in RegionProvider**

```jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RegionProvider } from './context/RegionContext.jsx'
import App from './App.jsx'
import './styles/app.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RegionProvider>
      <App />
    </RegionProvider>
  </StrictMode>
)
```

- [ ] **Step 2: Create src/components/Viewport.jsx**

```jsx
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
```

- [ ] **Step 3: Update src/App.jsx to load STL and render**

```jsx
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
```

- [ ] **Step 4: Verify in browser**

```bash
npm run dev
```

Expected: Upload a `.stl` file → model renders in 3D, can orbit/zoom with mouse, face count shown.

- [ ] **Step 5: Commit**

```bash
git add src/components/Viewport.jsx src/App.jsx src/main.jsx
git commit -m "feat: add Three.js viewport with STL upload and orbit controls"
```

---

## Task 6: Region Panel UI + Toolbar

**Files:**
- Create: `src/components/RegionPanel.jsx`
- Create: `src/components/Toolbar.jsx`
- Modify: `src/App.jsx`
- Modify: `src/styles/app.css`

- [ ] **Step 1: Create src/components/Toolbar.jsx**

```jsx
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
```

- [ ] **Step 2: Create src/components/RegionPanel.jsx**

```jsx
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
```

- [ ] **Step 3: Append sidebar styles to src/styles/app.css**

```css
.toolbar { display: flex; flex-direction: column; gap: 12px; }
.tool-group { display: flex; flex-direction: column; gap: 4px; }
.tool-label { font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; }
.tool-buttons { display: flex; gap: 4px; }
.tool-buttons button.active { background: #0070f3; border-color: #0070f3; }
select { background: #3a3a3a; color: #eee; border: 1px solid #555; padding: 4px 8px; border-radius: 4px; width: 100%; font-size: 13px; }
input[type=range] { width: 100%; accent-color: #0070f3; }
.region-panel { display: flex; flex-direction: column; gap: 8px; }
.panel-header { display: flex; justify-content: space-between; align-items: center; }
.panel-title { font-size: 12px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; }
button.small { padding: 3px 8px; font-size: 12px; }
.region-list { list-style: none; display: flex; flex-direction: column; gap: 4px; }
.region-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; cursor: pointer; border: 1px solid transparent; font-size: 13px; }
.region-item:hover { background: #2e2e2e; }
.region-item.active { border-color: #0070f3; background: #1a2a3a; }
.color-swatch { width: 20px; height: 20px; border: none; border-radius: 3px; cursor: pointer; padding: 0; flex-shrink: 0; }
.region-name { flex: 1; }
.region-name-input { flex: 1; background: #1a1a1a; color: #eee; border: 1px solid #0070f3; border-radius: 3px; padding: 1px 4px; font-size: 13px; }
.face-count { font-size: 11px; color: #666; min-width: 24px; text-align: right; }
.icon-btn { background: none; border: none; padding: 2px; cursor: pointer; font-size: 14px; opacity: 0.5; }
.icon-btn:hover { opacity: 1; background: none; }
.empty-hint { font-size: 12px; color: #555; text-align: center; padding: 12px 0; list-style: none; }
```

- [ ] **Step 4: Update src/App.jsx to wire Toolbar and RegionPanel**

```jsx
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
```

- [ ] **Step 5: Verify in browser**

```bash
npm run dev
```

Expected: Upload STL → toolbar and region panel appear. Add a region, select it, switch to Paint mode, click model faces → faces change to region color.

- [ ] **Step 6: Commit**

```bash
git add src/components/RegionPanel.jsx src/components/Toolbar.jsx src/App.jsx src/styles/app.css
git commit -m "feat: add region panel, toolbar, and paint mode wiring"
```

---

## Task 7: Settings Modal + AI Segmenter

**Files:**
- Create: `src/components/SettingsModal.jsx`
- Create: `src/lib/aiSegmenter.js`
- Create: `tests/aiSegmenter.test.js`
- Modify: `src/App.jsx`
- Modify: `src/styles/app.css`

- [ ] **Step 1: Write failing tests for aiSegmenter response parsing**

Create `tests/aiSegmenter.test.js`:

```js
import { parseGeminiResponse } from '../src/lib/aiSegmenter.js'

describe('parseGeminiResponse', () => {
  it('parses a clean JSON response', () => {
    const raw = '{"#ff0000": "body", "#00ffff": "teeth", "#00ff00": "horn"}'
    expect(parseGeminiResponse(raw)).toEqual({ '#ff0000': 'body', '#00ffff': 'teeth', '#00ff00': 'horn' })
  })

  it('extracts JSON from a markdown code block', () => {
    const raw = '```json\n{"#ff0000": "body"}\n```'
    expect(parseGeminiResponse(raw)).toEqual({ '#ff0000': 'body' })
  })

  it('returns null for unparseable text', () => {
    expect(parseGeminiResponse('Sorry, I cannot identify regions.')).toBeNull()
  })

  it('normalizes color keys to lowercase', () => {
    const raw = '{"#FF0000": "body"}'
    const result = parseGeminiResponse(raw)
    expect(result).toHaveProperty('#ff0000')
    expect(result).not.toHaveProperty('#FF0000')
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx vitest run tests/aiSegmenter.test.js
```

Expected: FAIL — `parseGeminiResponse is not a function`.

- [ ] **Step 3: Implement src/lib/aiSegmenter.js**

```js
import { GoogleGenerativeAI } from '@google/generative-ai'

export function parseGeminiResponse(raw) {
  const stripped = raw.replace(/```(?:json)?\n?([\s\S]*?)\n?```/g, '$1').trim()
  try {
    const parsed = JSON.parse(stripped)
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k.toLowerCase(), v]))
  } catch {
    return null
  }
}

export function captureCanvasBase64(canvas) {
  return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '')
}

export async function segmentWithGemini({ apiKey, normalImageBase64, islandImageBase64 }) {
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })

  const prompt = `You are analyzing a 3D model. I'm providing two images:
1. A normal shaded render of the model
2. The same model with each geometric region painted a unique flat color

Your task: identify what body part or feature each colored region represents.

Return ONLY valid JSON in this format:
{"#hexcolor": "region name", "#hexcolor": "region name"}

Use short lowercase names like: body, teeth, horn, tail, eye, wing, claw, leg.
If you cannot identify a region, use "unknown".
Do not include any explanation outside the JSON.`

  const result = await model.generateContent([
    prompt,
    { inlineData: { mimeType: 'image/png', data: normalImageBase64 } },
    { inlineData: { mimeType: 'image/png', data: islandImageBase64 } },
  ])

  return parseGeminiResponse(result.response.text())
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npx vitest run tests/aiSegmenter.test.js
```

Expected: PASS — 4 tests passing.

- [ ] **Step 5: Create src/components/SettingsModal.jsx**

```jsx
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
```

- [ ] **Step 6: Append modal styles to src/styles/app.css**

```css
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 100; }
.modal { background: #2a2a2a; border: 1px solid #444; border-radius: 8px; padding: 24px; width: 400px; display: flex; flex-direction: column; gap: 12px; }
.modal h2 { font-size: 16px; }
.modal-hint { font-size: 12px; color: #888; line-height: 1.5; }
.api-key-input { background: #1a1a1a; color: #eee; border: 1px solid #555; border-radius: 4px; padding: 8px 12px; font-size: 13px; width: 100%; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
button.primary { background: #0070f3; border-color: #0070f3; }
button.primary:hover { background: #0060d3; }
```

- [ ] **Step 7: Wire auto-detect into src/App.jsx**

Replace entire `src/App.jsx`:

```jsx
import { useState, useRef } from 'react'
import { useRegions, createRegion } from './context/RegionContext.jsx'
import { parseSTL } from './lib/stlParser.js'
import { buildIslands } from './lib/islandBuilder.js'
import { segmentWithGemini, captureCanvasBase64 } from './lib/aiSegmenter.js'
import { exportThreeMF } from './lib/threeMFExporter.js'
import Viewport from './components/Viewport.jsx'
import RegionPanel from './components/RegionPanel.jsx'
import Toolbar from './components/Toolbar.jsx'
import SettingsModal, { getStoredApiKey } from './components/SettingsModal.jsx'
import './styles/app.css'

const PALETTE = ['#e74c3c','#3498db','#2ecc71','#f1c40f','#9b59b6','#e67e22','#1abc9c','#e91e63']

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
    const buffer = await file.arrayBuffer()
    const parsed = parseSTL(buffer)
    dispatch({ type: 'INIT', totalFaces: parsed.faceCount })
    setMesh(parsed)
    setMode('view')
    setActiveRegionId(null)
    if (parsed.faceCount > 400000) {
      setError(`Large model: ${parsed.faceCount.toLocaleString()} faces — island building may be slow.`)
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
      if (large.length > 0 && smallFaces.length > 0) {
        large[0].faceIndices.push(...smallFaces)
      }
      const islands = large.length > 0 ? large : allIslands

      const screenshots = viewportRef.current?.captureScreenshots(islands)
      if (!screenshots) throw new Error('Could not capture viewport screenshots.')

      const normalB64 = captureCanvasBase64(screenshots.normalCanvas)
      const islandB64 = captureCanvasBase64(screenshots.islandCanvas)

      const colorMap = await segmentWithGemini({ apiKey, normalImageBase64: normalB64, islandImageBase64: islandB64 })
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
    await exportThreeMF(mesh, state.regions)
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
```

> Note: `exportThreeMF` is imported here but implemented in Task 8. The build will fail until Task 8 is complete — that's expected.

- [ ] **Step 8: Verify settings modal works**

```bash
npm run dev
```

Expected:
- Click "⚙ API Key" → modal opens
- Enter a key, click Save → modal closes
- Click again → key is pre-filled from localStorage

- [ ] **Step 9: Commit**

```bash
git add src/lib/aiSegmenter.js src/components/SettingsModal.jsx src/App.jsx src/styles/app.css tests/aiSegmenter.test.js
git commit -m "feat: add Gemini Vision auto-detect and settings modal"
```

---

## Task 8: 3MF Exporter

**Files:**
- Create: `src/lib/threeMFExporter.js`
- Create: `tests/threeMFExporter.test.js`

- [ ] **Step 1: Write failing tests**

Create `tests/threeMFExporter.test.js`:

```js
import { buildThreeMFXML } from '../src/lib/threeMFExporter.js'

const mesh = {
  positions: new Float32Array([0,0,0, 1,0,0, 0,1,0,  1,0,0, 1,1,0, 0,1,0]),
  faceCount: 2,
}
const regions = [
  { id: 'r1', name: 'body',  color: '#ff0000', faceIndices: new Set([0]) },
  { id: 'r2', name: 'teeth', color: '#ffff00', faceIndices: new Set([1]) },
]

describe('buildThreeMFXML', () => {
  it('includes a colorgroup entry for each region', () => {
    const xml = buildThreeMFXML(mesh, regions)
    expect(xml).toContain('<m:color color="#ff0000"')
    expect(xml).toContain('<m:color color="#ffff00"')
  })

  it('assigns p1="0" to faces in the first region', () => {
    const xml = buildThreeMFXML(mesh, regions)
    expect(xml).toMatch(/triangle[^>]*p1="0"/)
  })

  it('assigns p1="1" to faces in the second region', () => {
    const xml = buildThreeMFXML(mesh, regions)
    expect(xml).toMatch(/triangle[^>]*p1="1"/)
  })

  it('outputs one vertex element per vertex (3 per face)', () => {
    const xml = buildThreeMFXML(mesh, regions)
    expect((xml.match(/<vertex /g) ?? []).length).toBe(6)
  })

  it('falls back to p1="0" for unassigned faces', () => {
    const noRegions = [{ id: 'r1', name: 'body', color: '#ff0000', faceIndices: new Set() }]
    const xml = buildThreeMFXML(mesh, noRegions)
    expect(xml).not.toMatch(/p1="[1-9]"/)
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx vitest run tests/threeMFExporter.test.js
```

Expected: FAIL — `buildThreeMFXML is not a function`.

- [ ] **Step 3: Implement src/lib/threeMFExporter.js**

```js
import JSZip from 'jszip'

export function buildThreeMFXML(mesh, regions) {
  const faceColorIndex = new Int32Array(mesh.faceCount)
  regions.forEach((region, idx) => {
    for (const f of region.faceIndices) faceColorIndex[f] = idx
  })

  const colorGroupId = 1
  const objectId = 2

  const colorEntries = regions
    .map(r => `      <m:color color="${r.color}"/>`)
    .join('\n')

  const vertLines = []
  for (let i = 0; i < mesh.faceCount * 3; i++) {
    const b = i * 3
    vertLines.push(
      `        <vertex x="${mesh.positions[b].toFixed(6)}" y="${mesh.positions[b+1].toFixed(6)}" z="${mesh.positions[b+2].toFixed(6)}"/>`
    )
  }

  const triLines = []
  for (let f = 0; f < mesh.faceCount; f++) {
    const v = f * 3
    triLines.push(
      `        <triangle v1="${v}" v2="${v+1}" v3="${v+2}" pid="${colorGroupId}" p1="${faceColorIndex[f]}"/>`
    )
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US"
  xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
  xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
  <resources>
    <m:colorgroup id="${colorGroupId}">
${colorEntries}
    </m:colorgroup>
    <object id="${objectId}" type="model">
      <mesh>
        <vertices>
${vertLines.join('\n')}
        </vertices>
        <triangles>
${triLines.join('\n')}
        </triangles>
      </mesh>
    </object>
  </resources>
  <build>
    <item objectid="${objectId}"/>
  </build>
</model>`
}

export async function exportThreeMF(mesh, regions) {
  const modelXML = buildThreeMFXML(mesh, regions)

  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`

  const zip = new JSZip()
  zip.file('[Content_Types].xml', contentTypes)
  zip.folder('_rels').file('.rels', rels)
  zip.folder('3D').file('3dmodel.model', modelXML)

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'model.3mf'
  a.click()
  URL.revokeObjectURL(url)
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npx vitest run tests/threeMFExporter.test.js
```

Expected: PASS — 5 tests passing.

- [ ] **Step 5: Verify full app in browser**

```bash
npm run dev
```

Expected:
1. Upload an STL → model renders
2. Add a region, paint some faces
3. Click "Export 3MF" → `model.3mf` downloads
4. Open in PrusaSlicer or Bambu Studio → colored regions are visible on the model

- [ ] **Step 6: Commit**

```bash
git add src/lib/threeMFExporter.js tests/threeMFExporter.test.js
git commit -m "feat: add 3MF exporter with color-per-triangle"
```

---

## Task 9: Run All Tests + Final Commit

- [ ] **Step 1: Run full test suite**

```bash
npx vitest run
```

Expected output:
```
✓ tests/stlParser.test.js        (3 tests)
✓ tests/islandBuilder.test.js    (6 tests)
✓ tests/regionContext.test.js    (7 tests)
✓ tests/aiSegmenter.test.js      (4 tests)
✓ tests/threeMFExporter.test.js  (5 tests)

Test Files  5 passed
Tests       25 passed
```

- [ ] **Step 2: Final commit**

```bash
git add -A
git commit -m "feat: complete STL coloring MVP — auto-detect, paint mode, 3MF export"
```

---

## Success Criteria

- [ ] Load a dragon STL and see it rendered in 3D
- [ ] Click "Auto-detect" → regions named and colored automatically via Gemini
- [ ] Click a face in Paint mode → flood-fill assigns it to the active region
- [ ] Export `.3mf` → open in PrusaSlicer or Bambu Studio → colors visible
