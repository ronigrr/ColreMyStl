import { GoogleGenerativeAI } from '@google/generative-ai'

export function parseGeminiResponse(raw) {
  const stripped = raw.replace(/```(?:json)?\n?([\s\S]*?)\n?```/g, '$1').trim()
  try {
    const parsed = JSON.parse(stripped)
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k.toLowerCase(), v]))
  } catch {
    return null
  }
}

export function captureCanvasBase64(canvas) {
  return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '')
}

export async function segmentWithGemini({ apiKey, model: modelName = 'gemini-1.5-flash', normalImageBase64, islandImageBase64 }) {
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: modelName })

  const prompt = `You are analyzing a 3D model. I'm providing two images:
1. A normal shaded render of the model
2. The same model with each geometric region painted a unique flat color

Your task: identify what body part or feature each colored region represents.

Return ONLY valid JSON in this format:
{"#hexcolor": "region name", "#hexcolor": "region name"}

Use short lowercase names like: body, teeth, horn, tail, eye, wing, claw, leg.
If you cannot identify a region, use "unknown".
Do not include any explanation outside the JSON.`

  const result = await model.generateContent([
    prompt,
    { inlineData: { mimeType: 'image/png', data: normalImageBase64 } },
    { inlineData: { mimeType: 'image/png', data: islandImageBase64 } },
  ])

  return parseGeminiResponse(result.response.text())
}
