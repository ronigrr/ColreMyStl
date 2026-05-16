import JSZip from 'jszip'

export function buildThreeMFXML(mesh, regions) {
  const faceColorIndex = new Int32Array(mesh.faceCount)
  regions.forEach((region, idx) => {
    for (const f of region.faceIndices) faceColorIndex[f] = idx
  })

  const colorGroupId = 1
  const objectId = 2

  const colorEntries = regions
    .map(r => `      <m:color color="${r.color}"/>`)
    .join('\n')

  const vertLines = []
  for (let i = 0; i < mesh.faceCount * 3; i++) {
    const b = i * 3
    vertLines.push(
      `        <vertex x="${mesh.positions[b].toFixed(6)}" y="${mesh.positions[b+1].toFixed(6)}" z="${mesh.positions[b+2].toFixed(6)}"/>`
    )
  }

  const triLines = []
  for (let f = 0; f < mesh.faceCount; f++) {
    const v = f * 3
    triLines.push(
      `        <triangle v1="${v}" v2="${v+1}" v3="${v+2}" pid="${colorGroupId}" p1="${faceColorIndex[f]}"/>`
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

export async function exportThreeMF(mesh, regions) {
  const modelXML = buildThreeMFXML(mesh, regions)

  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`

  const zip = new JSZip()
  zip.file('[Content_Types].xml', contentTypes)
  zip.folder('_rels').file('.rels', rels)
  zip.folder('3D').file('3dmodel.model', modelXML)

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'model.3mf'
  a.click()
  URL.revokeObjectURL(url)
}
