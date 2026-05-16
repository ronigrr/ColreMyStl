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

  it('deduplicates shared vertices (4 unique verts for this 2-face mesh)', () => {
    const xml = buildThreeMFXML(mesh, regions)
    // Face 0: (0,0,0),(1,0,0),(0,1,0)  Face 1: (1,0,0),(1,1,0),(0,1,0)
    // Two shared verts → 4 unique, not 6
    expect((xml.match(/<vertex /g) ?? []).length).toBe(4)
  })

  it('falls back to p1="0" for unassigned faces', () => {
    const noRegions = [{ id: 'r1', name: 'body', color: '#ff0000', faceIndices: new Set() }]
    const xml = buildThreeMFXML(mesh, noRegions)
    expect(xml).not.toMatch(/p1="[1-9]"/)
  })
})
