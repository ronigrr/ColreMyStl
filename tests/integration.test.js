import { readFileSync, writeFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { parseSTL } from '../src/lib/stlParser.js'
import { buildIslands, floodFillFromFace } from '../src/lib/islandBuilder.js'
import { buildThreeMFXML, buildThreeMFBuffer } from '../src/lib/threeMFExporter.js'
import { parseGeminiResponse } from '../src/lib/aiSegmenter.js'

const STL_PATH = 'C:/Users/roni4/Downloads/Duck_Project/Colored_duck_Single_color.stl'

describe('Duck STL integration', () => {
  let mesh

  it('parses the duck STL file', () => {
    const buffer = readFileSync(STL_PATH).buffer
    mesh = parseSTL(buffer)
    console.log(`Faces: ${mesh.faceCount.toLocaleString()}`)
    console.log(`Positions length: ${mesh.positions.length.toLocaleString()}`)
    console.log(`Normals length: ${mesh.normals.length.toLocaleString()}`)
    expect(mesh.faceCount).toBeGreaterThan(0)
    expect(mesh.positions.length).toBe(mesh.faceCount * 9)
    expect(mesh.normals.length).toBe(mesh.faceCount * 3)
  })

  it('builds islands with 30° threshold', () => {
    const buffer = readFileSync(STL_PATH).buffer
    mesh = parseSTL(buffer)
    console.log(`Building islands for ${mesh.faceCount.toLocaleString()} faces...`)
    const start = Date.now()
    const islands = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 30)
    const elapsed = Date.now() - start
    console.log(`Island build time: ${elapsed}ms`)
    console.log(`Islands found: ${islands.length}`)
    console.log(`Largest island: ${Math.max(...islands.map(i => i.faceIndices.length)).toLocaleString()} faces`)
    console.log(`Smallest island: ${Math.min(...islands.map(i => i.faceIndices.length))} faces`)

    // All faces must be covered
    const allFaces = islands.flatMap(i => i.faceIndices)
    expect(new Set(allFaces).size).toBe(mesh.faceCount)
    expect(islands.length).toBeGreaterThan(0)
  }, 120000) // 2 min timeout for large mesh

  it('builds islands with 45° threshold and fewer islands', () => {
    const buffer = readFileSync(STL_PATH).buffer
    mesh = parseSTL(buffer)
    const islands30 = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 30)
    const islands45 = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 45)
    console.log(`Islands at 30°: ${islands30.length}`)
    console.log(`Islands at 45°: ${islands45.length}`)
    // Wider threshold → fewer islands (more faces merged)
    expect(islands45.length).toBeLessThanOrEqual(islands30.length)
  }, 120000)

  it('flood fills from face 0', () => {
    const buffer = readFileSync(STL_PATH).buffer
    mesh = parseSTL(buffer)
    const start = Date.now()
    const filled = floodFillFromFace(0, mesh.positions, mesh.normals, mesh.faceCount, 30)
    console.log(`Flood fill from face 0: ${filled.length.toLocaleString()} faces in ${Date.now() - start}ms`)
    expect(filled.length).toBeGreaterThan(0)
    expect(filled).toContain(0)
  }, 60000)

  it('exports a valid 3MF with two regions', async () => {
    const buffer = readFileSync(STL_PATH).buffer
    mesh = parseSTL(buffer)
    const islands = buildIslands(mesh.positions, mesh.normals, mesh.faceCount, 30)

    // Split islands into 2 regions: largest = body, rest = detail
    const sorted = [...islands].sort((a, b) => b.faceIndices.length - a.faceIndices.length)
    const bodyFaces = new Set(sorted[0].faceIndices)
    const detailFaces = new Set(islands.slice(1).flatMap(i => i.faceIndices))

    const regions = [
      { id: 'body',   name: 'body',   color: '#e74c3c', faceIndices: bodyFaces },
      { id: 'detail', name: 'detail', color: '#3498db', faceIndices: detailFaces },
    ]

    const xml = buildThreeMFXML(mesh, regions)

    // Validate structure
    expect(xml).toContain('<m:color color="#e74c3c"')
    expect(xml).toContain('<m:color color="#3498db"')
    expect(xml).toContain('<item objectid="2"')
    expect((xml.match(/<triangle /g) ?? []).length).toBe(mesh.faceCount)
    expect(xml).toMatch(/p1="0"/)
    expect(xml).toMatch(/p1="1"/)

    const outPath = 'C:/Users/roni4/Downloads/Duck_Project/duck_colored.3mf'
    const buf = await buildThreeMFBuffer(mesh, regions)
    writeFileSync(outPath, buf)
    console.log(`3MF written to: ${outPath}`)
    console.log(`3MF size: ${(buf.length / 1024 / 1024).toFixed(1)} MB compressed`)
  }, 300000) // 5 min timeout — large mesh XML generation
})
