import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import { parseSTL } from '../src/lib/stlParser.js'
import { buildIslands } from '../src/lib/islandBuilder.js'

const STL_PATH = 'C:/Users/roni4/Downloads/Duck_Project/Colored_duck_Single_color.stl'

it('analyzes duck islands by position and size', () => {
  const buffer = readFileSync(STL_PATH).buffer
  const mesh = parseSTL(buffer)
  const islands = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 30)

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
      id: i, faces: isl.faceIndices.length,
      cx: +((minX+maxX)/2).toFixed(1), cy: +((minY+maxY)/2).toFixed(1), cz: +((minZ+maxZ)/2).toFixed(1),
      sx: +(maxX-minX).toFixed(1),     sy: +(maxY-minY).toFixed(1),     sz: +(maxZ-minZ).toFixed(1),
      color: isl.color,
    }
  })

  const sorted = [...analyzed].sort((a, b) => b.faces - a.faces)
  console.log('\n=== ALL ISLANDS (sorted by face count) ===')
  console.log('ID   | Faces       | CenterX  CenterY  CenterZ  | SizeX   SizeY   SizeZ')
  for (const s of sorted) {
    const f = s.faces.toLocaleString().padStart(11)
    console.log(`${String(s.id).padStart(4)} | ${f} | ${String(s.cx).padStart(8)} ${String(s.cy).padStart(8)} ${String(s.cz).padStart(8)} | ${String(s.sx).padStart(7)} ${String(s.sy).padStart(7)} ${String(s.sz).padStart(7)}  ${s.color}`)
  }

  // Print global bounding box
  const allX = analyzed.map(a => a.cx), allY = analyzed.map(a => a.cy), allZ = analyzed.map(a => a.cz)
  console.log(`\nGlobal bounds: X[${Math.min(...allX)}, ${Math.max(...allX)}] Y[${Math.min(...allY)}, ${Math.max(...allY)}] Z[${Math.min(...allZ)}, ${Math.max(...allZ)}]`)
  console.log(`Total islands: ${islands.length}, small (≤10 faces): ${analyzed.filter(a => a.faces <= 10).length}`)
}, 120000)
