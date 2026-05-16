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
  if (startFace < 0 || startFace >= faceCount) return []
  const adj = buildAdjacency(positions, faceCount)
  const visited = new Set([startFace])
  const queue = [startFace]
  let head = 0
  while (head < queue.length) {
    const f = queue[head++]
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
    let head = 0
    assigned[start] = 1
    while (head < queue.length) {
      const f = queue[head++]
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
