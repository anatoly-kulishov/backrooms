export type BankName = 'sounds' | 'greeter' | 'title'

/** Decode is authoritative. WebView support for an HTML audio element can
 * differ from its Web Audio decoder, so keep a second format available. */
export async function decodeBank(
  decoder: Pick<BaseAudioContext, 'decodeAudioData'>,
  name: BankName,
  original: string,
  mobile: boolean,
  supportsOgg = !!document.createElement('audio').canPlayType('audio/ogg; codecs="opus"'),
  request: typeof fetch = fetch,
) {
  const ogg = mobile ? `/mobile/audio/${name}.ogg` : original
  const mp3 = `/mobile/audio/${name}.mp3`
  async function decode(url: string) {
    const response = await request(url)
    if (!response.ok) throw new Error(`Cannot load ${name} (HTTP ${response.status})`)
    return decoder.decodeAudioData(await response.arrayBuffer())
  }
  try {
    return await decode(supportsOgg ? ogg : mp3)
  } catch {
    return decode(supportsOgg ? mp3 : ogg)
  }
}
