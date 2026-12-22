// Offline, single fluorescent-green reference dot in a fixed overhead scene.
function centroid(frame: ImageData) {
  const { data, width, height } = frame;
  let count = 0,
    x = 0,
    y = 0,
    left = width,
    right = 0,
    top = height,
    bottom = 0;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const k = (j * width + i) * 4;
      if (
        data[k + 1] < 140 ||
        data[k + 1] < Math.max(data[k], data[k + 2]) + 75
      )
        continue;
      count++;
      x += i + 0.5;
      y += j + 0.5;
      left = Math.min(left, i);
      right = Math.max(right, i);
      top = Math.min(top, j);
      bottom = Math.max(bottom, j);
    }
  const w = right - left + 1,
    h = bottom - top + 1;
  if (
    count < 20 ||
    count > width * height * 0.08 ||
    left === 0 ||
    top === 0 ||
    right === width - 1 ||
    bottom === height - 1 ||
    count < w * h * 0.55 ||
    Math.max(w, h) > 1.6 * Math.min(w, h)
  )
    throw Error("Missing, clipped or ambiguous green marker");
  return { x: x / count, y: y / count, count };
}
function seek(v: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      finish();
      reject(Error("Video seek timed out"));
    }, 3000);
    function finish() {
      clearTimeout(timer);
      v.removeEventListener("seeked", done);
    }
    function done() {
      finish();
      resolve();
    }
    v.addEventListener("seeked", done);
    v.currentTime = t;
  });
}
export async function track(v: HTMLVideoElement, signal: AbortSignal) {
  if (
    !Number.isFinite(v.duration) ||
    v.duration < 0.25 ||
    v.duration > 30 ||
    v.videoWidth * v.videoHeight > 2073600
  )
    throw Error("Choose a decoded 0.25–30 second clip up to 1080p.");
  const canvas = document.createElement("canvas");
  canvas.width = v.videoWidth;
  canvas.height = v.videoHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const samples: { x: number; y: number; t: number; count: number }[] = [];
  for (let i = 0; i < Math.ceil(v.duration * 5); i++) {
    signal.throwIfAborted();
    const t = i / 5;
    await seek(v, t);
    signal.throwIfAborted();
    ctx.drawImage(v, 0, 0);
    try {
      const p = centroid(ctx.getImageData(0, 0, canvas.width, canvas.height));
      const last = samples.at(-1);
      if (
        last &&
        (Math.hypot(p.x - last.x, p.y - last.y) >
          Math.hypot(canvas.width, canvas.height) * 0.2 ||
          Math.abs(p.count / samples[0].count - 1) > 0.45)
      )
        throw Error("Excessive displacement or area change");
      samples.push({ ...p, t });
    } catch (e) {
      throw Error(
        String(e) +
          " at " +
          t.toFixed(2) +
          " s. No automatic samples accepted.",
      );
    }
  }
  return samples;
}
