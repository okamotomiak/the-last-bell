// The work of sheet.ts itself, which runs in a worker where the browser has everything for it and on the page where it has not.
export interface SheetJob { urls: string[]; /** the files themselves, for the worker */ blobs?: Blob[]; /** side of a tile in the picture, and in the texture */ full: number; side: number; /** tiles in all the pictures together */ layers: number; /** which of them to keep, in this order */ pick: number[] }
type Tiles = { source: CanvasImageSource; width: number; height: number };

/** The page decodes with an Image where a worker has only createImageBitmap. */
export async function cutSheet({ urls, blobs, full, side, layers, pick }: SheetJob, open?: (url: string) => Promise<Tiles>, canvas: () => HTMLCanvasElement | OffscreenCanvas = () => new OffscreenCanvas(side, side)) {
  const images = await Promise.all(open ? urls.map(open) : blobs!.map(bitmap));
  if (images.some(i => i.width !== full) || images.reduce((n, i) => n + i.height / full, 0) !== layers) throw new Error('Unexpected field sheet dimensions');
  const page = canvas(); page.width = page.height = side;
  const ctx = page.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, stride = side * side * 4, pixels = new Uint8Array(stride * pick.length);
  let first = 0;
  for (const { source, height } of images) {
    const n = height / full;
    for (const [at, tile] of pick.entries()) if (tile >= first && tile < first + n) { ctx.drawImage(source, 0, (tile - first) * full, full, full, 0, 0, side, side); pixels.set(ctx.getImageData(0, 0, side, side).data, at * stride); }
    first += n; (source as Partial<ImageBitmap>).close?.();
  }
  return pixels;
}
async function bitmap(file: Blob): Promise<Tiles> {
  const source = await createImageBitmap(file); return { source, width: source.width, height: source.height };
}
