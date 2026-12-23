export async function through(bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer())
}

export const canGzip = () => typeof CompressionStream === 'function'

/** The text as bytes, gzipped where the browser can. */
export async function packText(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new TextEncoder().encode(text)
  return canGzip() ? through(bytes, new CompressionStream('gzip')) : bytes
}

/** The text of a backup, gzipped or not (told by its first bytes, not its name); throws when a gzipped one is damaged. */
export async function unpackText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const zipped = bytes[0] === 0x1f && bytes[1] === 0x8b
  return new TextDecoder().decode(zipped ? await through(bytes, new DecompressionStream('gzip')) : bytes)
}
