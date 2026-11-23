/* Web Worker: rechnet das Raster, damit die Seite beim Ziehen an Reglern flüssig bleibt */

import { createHandler, type BuildRequest } from './handler';

const handle = createHandler();
const scope = self as unknown as { postMessage(msg: unknown, transfer: Transferable[]): void };

self.onmessage = (e: MessageEvent<BuildRequest>) => {
  const reply = handle(e.data);
  // Das Raster wird übergeben statt kopiert
  scope.postMessage(reply, 'R' in reply ? [reply.R.grid.buffer] : []);
};
