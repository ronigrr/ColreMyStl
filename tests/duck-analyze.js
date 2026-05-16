// Quick analysis script — run with: node tests/duck-analyze.js
import { readFileSync } from 'node:fs'
import { parseSTL } from '../src/lib/stlParser.js'
import { buildIslands } from '../src/lib/islandBuilder.js'

const STL_PATH = 'C:/Users/roni4/Downloads/Duck_Project/Colored_duck_Single_color.stl'

const buffer = readFileSync(STL_PATH).buffer
console.log('Parsing...')
const mesh = parseSTL(buffer)
console.log(`Faces: ${mesh.faceCount.toLocaleString()}`)

console.log('Building islands (30°)...')
const islands = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 30)
console.log(`Islands: ${islands.length}`)

// Compute bounding box center + size for each island
const analyzed = islands.map((isl, i) => {
  let minX = Infinity, maxX = -Infinity
  let minY = Infinity, maxY = -Infinity
  let minZ = Infinity, maxZ = -Infinity

  for (const f of isl.faceIndices) {
    for (let v = 0; v < 3; v++) {
      const b = f * 9 + v * 3
      const x = mesh.positions[b], y = mesh.positions[b+1], z = mesh.positions[b+2]
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
    }
  }

  return {
    id: i,
    faces: isl.faceIndices.length,
    cx: ((minX + maxX) / 2).toFixed(1),
    cy: ((minY + maxY) / 2).toFixed(1),
    cz: ((minZ + maxZ) / 2).toFixed(1),
    sizeX: (maxX - minX).toFixed(1),
    sizeY: (maxY - minY).toFixed(1),
    sizeZ: (maxZ - minZ).toFixed(1),
    color: isl.color,
  }
})

// Print all islands sorted by face count descending
const sorted = [...analyzed].sort((a, b) => b.faces - a.faces)
console.log('\nAll islands (sorted by size):')
console.log('ID   | Faces       | Center (x,y,z)           | Size (x,y,z)             | Color')
console.log('-----|-------------|--------------------------|--------------------------|-------')
for (const isl of sorted) {
  const faces = isl.faces.toLocaleString().padStart(11)
  const center = `(${isl.cx}, ${isl.cy}, ${isl.cz})`.padEnd(26)
  const size = `(${isl.sizeX}, ${isl.sizeY}, ${isl.sizeZ})`.padEnd(26)
  console.log(`${String(isl.id).padStart(4)} | ${faces} | ${center} | ${size} | ${isl.color}`)
}
