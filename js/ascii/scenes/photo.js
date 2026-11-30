// Any photograph, resampled onto the dot grid in its own colours.

const COLS = 168, ROWS = 92;

export default function photo(src) {
  const img = new Image();
  let rgb = null, lum = null;
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = COLS; cv.height = ROWS;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const s = Math.max(COLS / img.naturalWidth, ROWS / img.naturalHeight); // cover-fit
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    cx.drawImage(img, (COLS - w) / 2, (ROWS - h) / 2, w, h);
    rgb = cx.getImageData(0, 0, COLS, ROWS).data;
    lum = new Float32Array(COLS * ROWS);
    for (let k = 0; k < lum.length; k++) lum[k] = (rgb[k * 4] * 0.299 + rgb[k * 4 + 1] * 0.587 + rgb[k * 4 + 2] * 0.114) / 255;
  };
  img.src = src;

  let born = -1;
  function frame(t, px) {
    const c = px.c;
    if (!rgb) { c.fill(0); return; }
    if (born < 0) born = t;
    const age = px.still ? 99 : t - born;
    const scan = ((t * 0.16) % 1.5) * ROWS; // a slow bright band travelling down
    for (let y = 0, k = 0; y < ROWS; y++) {
      const band = Math.exp(-(((y - scan) / 3) ** 2)) * 0.2;
      for (let x = 0; x < COLS; x++, k++) {
        const j = k * 4;
        // Develops diagonally on first appearance.
        const shown = Math.min(1, Math.max(0, age * 1.4 - (x / COLS) * 0.5 - (y / ROWS) * 0.7) * 4);
        const boost = 1.25 + band;
        c[j] = rgb[j] * boost; c[j + 1] = rgb[j + 1] * boost; c[j + 2] = rgb[j + 2] * boost;
        c[j + 3] = (0.20 + 0.62 * lum[k] + band * 0.5) * 255 * shown;
      }
    }
  }
  return { cols: COLS, rows: ROWS, fps: 15, ground: '#0a0b10', still: 3, frame };
}
