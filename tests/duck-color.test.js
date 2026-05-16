import { readFileSync, writeFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { parseSTL } from '../src/lib/stlParser.js'
import { buildThreeMFXML, buildThreeMFBuffer } from '../src/lib/threeMFExporter.js'

const STL_PATH = 'C:/Users/roni4/Downloads/Duck_Project/Colored_duck_Single_color.stl'
const OUT_PATH = 'C:/Users/roni4/Downloads/Duck_Project/duck_4colors.3mf'

// Duck bounds: X[108.8–144.2]  Y[108.7–149.9]  Z[0–38.3]
// Z = height, Y = depth (low Y = front/beak), X = left-right
// Duck center: X≈126.6  Y≈129.3  Z≈19.2

function faceCentroid(positions, faceIndex) {
  const b = faceIndex * 9
  return {
    x: (positions[b]   + positions[b+3] + positions[b+6]) / 3,
    y: (positions[b+1] + positions[b+4] + positions[b+7]) / 3,
    z: (positions[b+2] + positions[b+5] + positions[b+8]) / 3,
  }
}

it('colors duck with 4 regions: body, bill, eyes, headphone cups', async () => {
  const buffer = readFileSync(STL_PATH).buffer
  const mesh = parseSTL(buffer)
  console.log(`Loaded ${mesh.faceCount.toLocaleString()} faces`)

  const body  = new Set()
  const bill  = new Set()
  const eyes  = new Set()
  const ears  = new Set()

  for (let f = 0; f < mesh.faceCount; f++) {
    const { x, y, z } = faceCentroid(mesh.positions, f)

    // Headphone ear cups ("ears"): side protrusions at head height
    if ((x < 117 || x > 136) && z > 23 && y > 116 && y < 143) {
      ears.add(f)
    }
    // Bill/beak: tight forward protrusion — very low Y, head height, center X
    else if (y < 113 && z > 19 && z < 30 && x > 121 && x < 132) {
      bill.add(f)
    }
    // Eyes: very top of head, front-center
    else if (z > 33 && y < 128 && x > 120 && x < 133) {
      eyes.add(f)
    }
    else {
      body.add(f)
    }
  }

  console.log(`Body:  ${body.size.toLocaleString()} faces`)
  console.log(`Bill:  ${bill.size.toLocaleString()} faces`)
  console.log(`Eyes:  ${eyes.size.toLocaleString()} faces`)
  console.log(`Ears:  ${ears.size.toLocaleString()} faces`)

  expect(body.size + bill.size + eyes.size + ears.size).toBe(mesh.faceCount)
  expect(bill.size).toBeGreaterThan(0)
  expect(eyes.size).toBeGreaterThan(0)
  expect(ears.size).toBeGreaterThan(0)

  const regions = [
    { id: 'body', name: 'body', color: '#f5c518', faceIndices: body },  // Duck yellow
    { id: 'bill', name: 'bill', color: '#ff6b00', faceIndices: bill },  // Orange beak
    { id: 'eyes', name: 'eyes', color: '#1a1a1a', faceIndices: eyes },  // Black eyes
    { id: 'ears', name: 'ears', color: '#2255cc', faceIndices: ears },  // Blue headphone cups
  ]

  const xml = buildThreeMFXML(mesh, regions)
  expect(xml).toContain('<m:color color="#f5c518"')
  expect(xml).toContain('<m:color color="#ff6b00"')

  const buf = await buildThreeMFBuffer(mesh, regions)
  writeFileSync(OUT_PATH, buf)
  console.log(`\n3MF written: ${OUT_PATH}  (${(buf.length/1024/1024).toFixed(1)} MB compressed)`)
}, 300000)
