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
    expect(result.normals[2]).toBeCloseTo(1)  // normal z-component for [0,0,1]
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
    expect(result.normals[2]).toBeCloseTo(1)
  })

  it('correctly parses a binary STL whose header starts with "solid"', () => {
    const buf = makeBinarySTL([{ normal: [0,0,1], verts: [[0,0,0],[1,0,0],[0,1,0]] }])
    const u8 = new Uint8Array(buf)
    // Overwrite header bytes with "solid " prefix (simulates Materialise Magics output)
    const headerBytes = new TextEncoder().encode('solid exported by tool')
    u8.set(headerBytes, 0)
    const result = parseSTL(buf)
    expect(result.faceCount).toBe(1)
    expect(result.positions.length).toBe(9)
  })

  it('throws for a buffer smaller than 84 bytes', () => {
    const tiny = new ArrayBuffer(10)
    expect(() => parseSTL(tiny)).toThrow('too small')
  })
})
