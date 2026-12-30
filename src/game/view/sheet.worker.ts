// Takes a picture of tiles apart, away from the page: for the big ones of the ground this holds the thread for a third of a second.
import { cutSheet, type SheetJob } from './sheetCut.ts';

self.onmessage = async ({ data }: MessageEvent<SheetJob & { id: number }>) => {
  try { const pixels = await cutSheet(data); self.postMessage({ id: data.id, pixels }, { transfer: [pixels.buffer] }); }
  catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
};
