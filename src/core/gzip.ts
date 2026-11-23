/* gzip mit den eingebauten Stream-Klassen des Browsers (und von Node) */

export const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export const gunzip = (bytes: Uint8Array) => pipe(bytes, new DecompressionStream('gzip'));
export const gzip = (bytes: Uint8Array) => pipe(bytes, new CompressionStream('gzip'));
