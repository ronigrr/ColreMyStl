export function parseSTL(buffer) {
  if (buffer.byteLength < 84) {
    throw new Error('File is too small to be a valid STL.')
  }
  const claimedFaceCount = new DataView(buffer).getUint32(80, true)
  const expectedBinarySize = 84 + claimedFaceCount * 50
  if (buffer.byteLength === expectedBinarySize) {
    return parseBinary(buffer)
  }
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
