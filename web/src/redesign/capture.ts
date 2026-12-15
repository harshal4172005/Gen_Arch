import { id, now, type Photo } from "./model";
export const CAPTURE_STEPS = [
  {
    title: "Start near the doorway",
    hint: "Show as much of the room as you can. Include some floor and the tops of the walls.",
    short: "The whole room",
  },
  {
    title: "Try a different corner",
    hint: "Take a few steps to another corner. Show the wall or furniture we could not see before.",
    short: "Another side",
  },
  {
    title: "Show what matters to you",
    hint: "Get a clear view of the main area you want to change. Keep some of the surrounding room in the frame.",
    short: "Your focus area",
  },
];
export type FrameQuality = {
  brightness: number;
  detail: number;
  motion: number;
  signature: number[];
  ready: boolean;
  hint: string;
};
export function inspectFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  previous?: number[],
): FrameQuality {
  const gray: number[] = [];
  let brightness = 0,
    edge = 0,
    motion = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const v = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    gray.push(v);
    brightness += v;
  }
  brightness /= Math.max(1, gray.length);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        4 * gray[i] -
        gray[i - 1] -
        gray[i + 1] -
        gray[i - width] -
        gray[i + width];
      edge += lap * lap;
    }
  const detail = edge / Math.max(1, (width - 2) * (height - 2));
  if (previous?.length === gray.length)
    motion =
      gray.reduce((v, n, i) => v + Math.abs(n - previous[i]), 0) / gray.length;
  const ready =
    brightness >= 28 &&
    brightness <= 235 &&
    detail > 20 &&
    Boolean(previous) &&
    motion < 5;
  const hint =
    brightness < 28
      ? "A little more light will help."
      : brightness > 235
        ? "Turn slightly away from the bright light."
        : detail <= 20
          ? "Show the room rather than a blank wall, and let the camera focus."
          : motion >= 5
            ? "Slow down and hold your phone steady."
            : "Looking clear. Hold still for a moment.";
  return { brightness, detail, motion, signature: gray, ready, hint };
}
export function frameDifference(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return 255;
  return a.reduce((v, n, i) => v + Math.abs(n - b[i]), 0) / a.length;
}
export async function photoFromFile(
  file: File,
  source: Photo["source"] = "upload",
): Promise<Photo> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw Error(
      "Choose a JPG, PNG or WebP under 15 MB. On iPhone, use a camera photo or export HEIC as JPG.",
    );
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 40000000)
      throw Error("Use a photo under 40 megapixels.");
    const c = document.createElement("canvas"),
      s = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    c.width = Math.round(bitmap.width * s);
    c.height = Math.round(bitmap.height * s);
    const ctx = c.getContext("2d");
    if (!ctx) throw Error("Photo processing is unavailable.");
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    return {
      id: id(),
      name: file.name.slice(0, 180),
      src: c.toDataURL("image/jpeg", 0.87),
      width: c.width,
      height: c.height,
      source,
      capturedAt: now(),
    };
  } finally {
    bitmap.close();
  }
}
export function photoFromVideo(video: HTMLVideoElement, index: number): Photo {
  if (!video.videoWidth || !video.videoHeight)
    throw Error("The camera is still starting.");
  const c = document.createElement("canvas"),
    s = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
  c.width = Math.round(video.videoWidth * s);
  c.height = Math.round(video.videoHeight * s);
  c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
  return {
    id: id(),
    name: `Room view ${index + 1}.jpg`,
    src: c.toDataURL("image/jpeg", 0.87),
    width: c.width,
    height: c.height,
    source: "camera",
    capturedAt: now(),
  };
}
