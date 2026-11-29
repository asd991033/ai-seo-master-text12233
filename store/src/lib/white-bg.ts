import sharp from "sharp";

/**
 * 白底圖自動去背（不用 AI、不花錢）：
 * 1. 四周邊緣幾乎都是白色才處理（一般照片不會動）
 * 2. 只去掉「從邊緣連過來」的白色，被圖案包住的白色（字裡面、Logo 內部）保留
 * 3. 圖案邊緣的淺色像素做半透明，避免白邊
 * 回傳去背後的 PNG；不是白底圖、已經有透明背景、或去掉太多／太少時回傳 null
 */
const MAX_PIXELS = 20_000_000;

export async function removeWhiteBackground(input: Buffer): Promise<Buffer | null> {
  let img;
  try {
    img = await sharp(input, { failOn: "none" }).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
  const { data, info } = img;
  const W = info.width, H = info.height;
  if (W < 16 || H < 16 || W * H > MAX_PIXELS) return null;

  const minOf = (i: number) => Math.min(data[i], data[i + 1], data[i + 2]);
  const spread = (i: number) => Math.max(data[i], data[i + 1], data[i + 2]) - minOf(i);
  const isWhite = (i: number) => data[i + 3] >= 250 && minOf(i) >= 235 && spread(i) <= 20;
  const isBgish = (i: number) => data[i + 3] >= 250 && minOf(i) >= 222 && spread(i) <= 28;

  // 1. 邊緣檢查：外圈 2px 至少 97% 是白色；已經有透明邊緣的圖不處理
  let border = 0, white = 0, transparent = 0;
  const check = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    border++;
    if (data[i + 3] < 250) transparent++;
    else if (isWhite(i)) white++;
  };
  for (let d = 0; d < 2; d++) {
    for (let x = 0; x < W; x++) { check(x, d); check(x, H - 1 - d); }
    for (let y = 2; y < H - 2; y++) { check(d, y); check(W - 1 - d, y); }
  }
  if (transparent > border * 0.05 || white < border * 0.97) return null;

  // 2. 從邊緣開始填滿相連的白色
  const bg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const push = (p: number) => { if (!bg[p] && isBgish(p * 4)) { bg[p] = 1; queue[tail++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (head < tail) {
    const p = queue[head++], x = p % W;
    if (x > 0) push(p - 1);
    if (x < W - 1) push(p + 1);
    if (p >= W) push(p - W);
    if (p < W * (H - 1)) push(p + W);
  }
  const removed = tail / (W * H);
  // 幾乎全白（空白圖）或只去掉一點點（邊框很細）就不處理
  if (removed < 0.05 || removed > 0.97) return null;

  // 3. 背景變透明；緊鄰背景的淺色像素依亮度做半透明（柔化白邊）
  for (let p = 0; p < W * H; p++) {
    const i = p * 4;
    if (bg[p]) { data[i + 3] = 0; continue; }
    const x = p % W;
    const nearBg = (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || (p >= W && bg[p - W]) || (p < W * (H - 1) && bg[p + W]);
    if (!nearBg) continue;
    const mn = minOf(i);
    if (mn > 160 && spread(i) <= 40) data[i + 3] = Math.min(data[i + 3], Math.round(255 * Math.min(1, (255 - mn) / 95)));
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
