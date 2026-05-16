import JSZip from 'jszip'

// Deduplicate vertices and return { uniqueVerts, indexMap }
// uniqueVerts: Float32Array of [x,y,z, x,y,z, ...]
// indexMap[faceIndex * 3 + vertSlot] = index into uniqueVerts
function buildIndexedGeometry(positions, faceCount) {
  const keyToIndex = new Map()
  const uniqueCoords = []
  const indexMap = new Int32Array(faceCount * 3)

  for (let i = 0; i < faceCount * 3; i++) {
    const b = i * 3
    const x = positions[b], y = positions[b + 1], z = positions[b + 2]
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`
    let idx = keyToIndex.get(key)
    if (idx === undefined) {
      idx = uniqueCoords.length / 3
      keyToIndex.set(key, idx)
      uniqueCoords.push(x, y, z)
    }
    indexMap[i] = idx
  }

  return { uniqueCoords, indexMap, vertexCount: uniqueCoords.length / 3 }
}

export function buildThreeMFXML(mesh, regions) {
  const faceColorIndex = new Int32Array(mesh.faceCount)
  regions.forEach((region, idx) => {
    for (const f of region.faceIndices) faceColorIndex[f] = idx
  })

  const { uniqueCoords, indexMap, vertexCount } = buildIndexedGeometry(mesh.positions, mesh.faceCount)

  const colorGroupId = 1
  const objectId = 2

  const colorEntries = regions
    .map(r => `      <m:color color="${r.color}"/>`)
    .join('\n')

  const vertLines = []
  for (let i = 0; i < vertexCount; i++) {
    const b = i * 3
    vertLines.push(
      `        <vertex x="${uniqueCoords[b].toFixed(4)}" y="${uniqueCoords[b + 1].toFixed(4)}" z="${uniqueCoords[b + 2].toFixed(4)}"/>`
    )
  }

  const triLines = []
  for (let f = 0; f < mesh.faceCount; f++) {
    const v = f * 3
    triLines.push(
      `        <triangle v1="${indexMap[v]}" v2="${indexMap[v + 1]}" v3="${indexMap[v + 2]}" pid="${colorGroupId}" p1="${faceColorIndex[f]}"/>`
    )
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US"
  xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
  xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
  <resources>
    <m:colorgroup id="${colorGroupId}">
${colorEntries}
    </m:colorgroup>
    <object id="${objectId}" type="model">
      <mesh>
        <vertices>
${vertLines.join('\n')}
        </vertices>
        <triangles>
${triLines.join('\n')}
        </triangles>
      </mesh>
    </object>
  </resources>
  <build>
    <item objectid="${objectId}"/>
  </build>
</model>`
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`

async function buildZip(modelXML) {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', CONTENT_TYPES)
  zip.folder('_rels').file('.rels', RELS)
  zip.folder('3D').file('3dmodel.model', modelXML)
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export async function exportThreeMF(mesh, regions) {
  const modelXML = buildThreeMFXML(mesh, regions)
  const blob = await buildZip(modelXML)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'model.3mf'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 100)
}

// Node.js version used by tests (returns a Buffer)
export async function buildThreeMFBuffer(mesh, regions) {
  const modelXML = buildThreeMFXML(mesh, regions)
  const JSZipNode = (await import('jszip')).default
  const zip = new JSZipNode()
  zip.file('[Content_Types].xml', CONTENT_TYPES)
  zip.folder('_rels').file('.rels', RELS)
  zip.folder('3D').file('3dmodel.model', modelXML)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}
