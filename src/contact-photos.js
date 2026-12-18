import { destination } from "./remote.js";
import { resizePhoto } from "./vcard.js";

// An anonymous image load keeps the existing image-only CSP and requires
// cross-origin read permission before we can copy pixels to the vCard.
async function readPhoto(raw, signal) {
  const url = destination(raw);
  if (!url || signal.aborted) throw Error();
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  let stop;
  const interrupted = new Promise((_, reject) => {
    stop = () => reject(new Error("Photo request interrupted"));
  });
  const timer = setTimeout(stop, 10000);
  signal.addEventListener("abort", stop, { once: true });
  try {
    img.src = url.href;
    await Promise.race([img.decode(), interrupted]);
    if (
      !img.naturalWidth ||
      !img.naturalHeight ||
      img.naturalWidth * img.naturalHeight > 24000000 ||
      signal.aborted
    )
      throw Error();
    return resizePhoto(img);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    img.removeAttribute("src");
  }
}
export async function embedPhotos(cards, dirty, signal, progress) {
  let index = 0,
    done = 0,
    failed = 0;
  async function worker() {
    while (index < cards.length && !signal.aborted) {
      const c = cards[index++];
      try {
        const photo = await readPhoto(c.photoLink, signal);
        if (signal.aborted) return;
        c.photo = photo;
        dirty.add(c);
        done++;
      } catch {
        if (signal.aborted) return;
        failed++;
      }
      progress(done + failed);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, cards.length) }, worker));
  return { done, failed, skipped: cards.length - done - failed };
}
