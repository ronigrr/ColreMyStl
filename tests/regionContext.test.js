import { regionReducer, createRegion } from '../src/context/RegionContext.jsx'

const initial = { regions: [], totalFaces: 10 }

describe('regionReducer', () => {
  it('ADD_REGION adds a region with correct shape', () => {
    const region = createRegion('body', '#ff0000', new Set([0, 1, 2]))
    const state = regionReducer(initial, { type: 'ADD_REGION', region })
    expect(state.regions).toHaveLength(1)
    expect(state.regions[0].name).toBe('body')
    expect(state.regions[0].color).toBe('#ff0000')
    expect(state.regions[0].faceIndices.has(1)).toBe(true)
  })

  it('REMOVE_REGION removes by id', () => {
    const region = createRegion('body', '#ff0000', new Set([0, 1]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'REMOVE_REGION', id: region.id })
    expect(s2.regions).toHaveLength(0)
  })

  it('RENAME_REGION updates name without affecting other fields', () => {
    const region = createRegion('body', '#ff0000', new Set())
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'RENAME_REGION', id: region.id, name: 'teeth' })
    expect(s2.regions[0].name).toBe('teeth')
    expect(s2.regions[0].color).toBe('#ff0000')
  })

  it('RECOLOR_REGION updates color without affecting other fields', () => {
    const region = createRegion('body', '#ff0000', new Set())
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'RECOLOR_REGION', id: region.id, color: '#00ff00' })
    expect(s2.regions[0].color).toBe('#00ff00')
    expect(s2.regions[0].name).toBe('body')
  })

  it('ASSIGN_FACES moves faces to target region and removes from others', () => {
    const r1 = createRegion('body', '#ff0000', new Set([0, 1, 2]))
    const r2 = createRegion('teeth', '#ffff00', new Set([3, 4]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region: r1 })
    const s2 = regionReducer(s1, { type: 'ADD_REGION', region: r2 })
    const s3 = regionReducer(s2, { type: 'ASSIGN_FACES', id: r2.id, faceIndices: [1, 2] })
    expect(s3.regions.find(r => r.id === r1.id).faceIndices.has(1)).toBe(false)
    expect(s3.regions.find(r => r.id === r2.id).faceIndices.has(1)).toBe(true)
  })

  it('MERGE_REGIONS combines faceIndices into target and removes source', () => {
    const r1 = createRegion('body', '#ff0000', new Set([0, 1]))
    const r2 = createRegion('extra', '#00ff00', new Set([2, 3]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region: r1 })
    const s2 = regionReducer(s1, { type: 'ADD_REGION', region: r2 })
    const s3 = regionReducer(s2, { type: 'MERGE_REGIONS', targetId: r1.id, sourceId: r2.id })
    expect(s3.regions).toHaveLength(1)
    expect(s3.regions[0].faceIndices.has(2)).toBe(true)
    expect(s3.regions[0].faceIndices.has(0)).toBe(true)
  })

  it('MERGE_REGIONS with missing sourceId returns state unchanged', () => {
    const r1 = createRegion('body', '#ff0000', new Set([0, 1]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region: r1 })
    const s2 = regionReducer(s1, { type: 'MERGE_REGIONS', targetId: r1.id, sourceId: 'nonexistent-id' })
    expect(s2).toBe(s1)
  })

  it('INIT resets regions and sets totalFaces', () => {
    const region = createRegion('body', '#ff0000', new Set([0]))
    const s1 = regionReducer(initial, { type: 'ADD_REGION', region })
    const s2 = regionReducer(s1, { type: 'INIT', totalFaces: 500 })
    expect(s2.regions).toHaveLength(0)
    expect(s2.totalFaces).toBe(500)
  })
})
