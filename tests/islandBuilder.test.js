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
