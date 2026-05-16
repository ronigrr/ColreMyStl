# STL Region Coloring App — MVP Design Spec
**Date:** 2026-05-15  
**Status:** Approved

---

## Problem

3D models (STL files) often have thousands of polygons making it impractical to manually paint regions face-by-face. The goal is a web app where a user can load an STL, automatically detect semantic regions (teeth, body, horns, etc.) using AI, manually refine those regions, assign colors, and export a print-ready `.3mf` file.

---

## Goals (MVP)

- Load a binary or ASCII STL file in the browser
- Automatically detect and name semantic regions using Gemini Vision API
- Manually paint/flood-fill regions as a fallback or refinement tool
- Assign a color to each named region
- Export a `.3mf` file with color-per-triangle (compatible with Bambu, Prusa, etc.)

## Non-Goals (MVP)

- Multi-file / project saving (no backend)
- Undo/redo history
- Mesh editing (no vertex/face manipulation)
- Real-time collaboration
- Support for OBJ, FBX, or other formats (STL input only for now)

---

## Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | React + Vite | Fast dev setup, no SSR needed |
| 3D rendering | Three.js (raw) | Full control over picking buffer and offscreen rendering |
| AI vision | Gemini API (`gemini-2.0-flash`) | User has Pro tier key; supports multi-image input |
| SDK | `@google/generative-ai` | Official JS SDK, runs in browser |
| 3MF export | `jszip` + hand-written XML | 3MF is a ZIP+XML; no dedicated library needed |
| Styling | CSS Modules or plain CSS | No design system overhead for MVP |

---

## Architecture

### Core Concept: Island-then-Label

1. On upload, the mesh is pre-processed into **islands** — groups of faces connected to each other whose normal angle difference stays within a threshold (default 30°). This is purely geometric and runs locally in the browser.
2. Each island is assigned a unique bright color in a **picking buffer** (an offscreen WebGL render).
3. When the user clicks "Auto-detect", the app captures two screenshots:
   - A normal shaded render
   - The island-colored render (flat shading, picking colors)
4. Both images are sent to Gemini with a structured prompt asking it to map colors → body part names.
5. The response populates the region list. The user can rename, recolor, merge, or paint additional faces.
6. On export, each face's assigned region color is written into a `.3mf` file.

---

## Modules

### `STLParser`
- Accepts a `File` object
- Detects binary vs ASCII STL
- Returns `{ positions: Float32Array, normals: Float32Array, faceCount: number }`

### `IslandBuilder`
- Input: face normals array + adjacency data
- Builds a face adjacency graph (faces sharing an edge are neighbors)
- Flood-fills by angle threshold to produce islands
- Returns `Island[]` where `Island = { faceIndices: number[], color: string }`
- Angle threshold is user-configurable (slider, default 30°)

### `PickingBuffer`
- Offscreen Three.js `WebGLRenderTarget`
- Renders each island as a flat solid color (its unique hex)
- Used for: (a) screenshot input to Gemini, (b) click-to-select face detection

### `AISegmenter`
- Captures canvas PNG (normal view) + picking buffer PNG
- Calls `gemini-2.0-flash` via `@google/generative-ai` with both images
- Prompt instructs Gemini to return strict JSON: `{ "#hexcolor": "region name", ... }`
- Parses response, maps hex → island group → region name
- Falls back gracefully if Gemini returns malformed JSON (shows raw response + manual assignment UI)

### `RegionStore`
- React state (or `useReducer`) holding:
  ```ts
  type Region = { id: string; name: string; color: string; faceIndices: Set<number> }
  ```
- Operations: `addRegion`, `removeRegion`, `assignFaces`, `mergeRegions`, `renameRegion`, `recolorRegion`
- Unassigned faces default to a neutral gray region

### `Viewport`
- Three.js scene with `OrbitControls`
- Three render modes:
  - **View**: default orbit/pan/zoom, no interaction with faces
  - **Paint**: raycaster on click → flood-fill neighbors via `IslandBuilder` logic → assign to active region
  - **Picking**: used internally by `PickingBuffer`, not user-facing
- Face colors updated reactively from `RegionStore`

### `ThreeMFExporter`
- Takes `RegionStore` state + mesh geometry
- Builds 3MF XML structure:
  - `<m:colorgroup>` listing all region colors
  - `<triangles>` with `m:colorindex` attribute per face
- Wraps in `jszip` as `3dmodel.model` inside the required 3MF folder structure
- Triggers browser download of `.3mf`

### `SettingsModal`
- Gemini API key input → stored in `localStorage`
- Never sent to any server; used only in browser fetch to `generativelanguage.googleapis.com`

---

## UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [Upload STL]                          [⚙ API Key]  [Export 3MF] │
├──────────────────────────────┬──────────────────────────────┤
│                              │  REGIONS                      │
│                              │  ┌──────────────────────┐    │
│                              │  │ 🔴 Body               │    │
│      Three.js Viewport       │  │ 🟡 Teeth              │    │
│      (orbit, zoom, pan)      │  │ 🔵 Horns              │    │
│                              │  │ + Add region manually │    │
│                              │  └──────────────────────┘    │
│                              │                              │
│                              │  TOOLS                       │
│                              │  [Auto-detect] [Paint] [Fill]│
│                              │                              │
│                              │  Paint settings:             │
│                              │  Angle threshold: [──●──]    │
│                              │  Active region: [Teeth ▼]    │
└──────────────────────────────┴──────────────────────────────┘
```

**Three interaction modes:**
- **View** — orbit/zoom/pan only (default)
- **Paint** — click face → flood-fill to connected similar-normal faces → assign to active region
- **Auto** — triggers `AISegmenter` flow, populates region list

**Region panel interactions:**
- Click color swatch → color picker
- Double-click name → rename inline
- Trash icon → remove region (faces revert to unassigned)
- Drag region onto another → merge

---

## Auto-detect Prompt (Gemini)

```
You are analyzing a 3D model. I'm providing two images:
1. A normal shaded render of the model
2. The same model with each geometric region painted a unique flat color

Your task: identify what body part or feature each colored region represents.

Return ONLY valid JSON in this format:
{
  "#hexcolor": "region name",
  "#hexcolor": "region name"
}

Use short lowercase names like: "body", "teeth", "horn", "tail", "eye", "wing", "claw".
If you cannot identify a region, use "unknown".
Do not include any explanation outside the JSON.
```

---

## 3MF Output Structure

```
output.3mf (ZIP)
├── [Content_Types].xml
├── _rels/.rels
└── 3D/
    └── 3dmodel.model   ← contains geometry + color groups
```

Key XML fragment:
```xml
<resources>
  <m:colorgroup id="1">
    <m:color color="#CC0000"/>  <!-- 0: body -->
    <m:color color="#FFDD00"/>  <!-- 1: teeth -->
  </m:colorgroup>
  <object id="2" type="model">
    <mesh>
      <vertices>...</vertices>
      <triangles>
        <triangle v1="0" v2="1" v3="2" pid="1" p1="0"/>
        <triangle v1="3" v2="4" v3="5" pid="1" p1="1"/>
      </triangles>
    </mesh>
  </object>
</resources>
```

---

## Error Handling

| Scenario | Behavior |
|----------|----------|
| No API key set | Prompt user to open Settings before auto-detect |
| Gemini returns malformed JSON | Show raw response in a modal; let user manually assign regions |
| STL file is too large (> 20MB) | Warn user; proceed but note performance may suffer |
| Island building produces > 200 islands | Auto-merge small islands (< 0.5% of total faces) before sending to Gemini |
| 3MF export fails | Show error message with a "copy error" button |

---

## Build Order

1. `STLParser` + basic Three.js render (load and see the model)
2. `IslandBuilder` + `PickingBuffer` (see colored islands)
3. `RegionStore` + region panel UI (manual paint workflow complete)
4. `AISegmenter` + `SettingsModal` (auto-detect workflow complete)
5. `ThreeMFExporter` (export complete)
6. Polish: styling, error states, angle threshold slider

---

## Success Criteria (MVP)

- [ ] Load a dragon STL and see it rendered in 3D
- [ ] Click "Auto-detect" → regions are named and colored automatically
- [ ] Click a region and reassign faces manually with flood-fill
- [ ] Export `.3mf` → open in PrusaSlicer or Bambu Studio → colors are visible
