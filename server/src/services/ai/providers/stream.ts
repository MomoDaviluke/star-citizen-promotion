import { ProviderError } from './types.js'

/** OpenAI 兼容和 Anthropic 都用 SSE，HTTP 200 后仍可能收到 error 事件。 */
export async function* streamPayloads(response: Response, provider: string): AsyncGenerator<string> {
  if (!response.body) throw new ProviderError('Stream body is null', provider)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = ''
  const data: string[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      if (done && buffer.endsWith('\r')) buffer += '\n'
      const lines = buffer.split(/\r\n|\n|\r(?!$)/)
      buffer = lines.pop() || ''
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
        else if (line === '') {
          if (event === 'error') throw new ProviderError('Model stream error', provider)
          if (data.length) yield data.join('\n').trim()
          event = ''
          data.length = 0
        }
      }
      if (done) return
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
