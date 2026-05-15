import { parseGeminiResponse } from '../src/lib/aiSegmenter.js'

describe('parseGeminiResponse', () => {
  it('parses a clean JSON response', () => {
    const raw = '{"#ff0000": "body", "#00ffff": "teeth", "#00ff00": "horn"}'
    expect(parseGeminiResponse(raw)).toEqual({ '#ff0000': 'body', '#00ffff': 'teeth', '#00ff00': 'horn' })
  })

  it('extracts JSON from a markdown code block', () => {
    const raw = '```json\n{"#ff0000": "body"}\n```'
    expect(parseGeminiResponse(raw)).toEqual({ '#ff0000': 'body' })
  })

  it('returns null for unparseable text', () => {
    expect(parseGeminiResponse('Sorry, I cannot identify regions.')).toBeNull()
  })

  it('normalizes color keys to lowercase', () => {
    const raw = '{"#FF0000": "body"}'
    const result = parseGeminiResponse(raw)
    expect(result).toHaveProperty('#ff0000')
    expect(result).not.toHaveProperty('#FF0000')
  })
})
