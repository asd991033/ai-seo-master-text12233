import sharp from "sharp";

/**
 * 圖片四周是否為同一個不透明、非白色的底色（例如藍底白字的 Logo）。
 * 是的話回傳該色碼（#rrggbb），排版時用它當整面的底色，商品才不會只印一小塊有色方塊、四周留空。
 * 白底、透明底、照片（邊緣顏色不一）都回傳 null
 */
export async function solidEdgeColor(input: Buffer): Promise<string | null> {
  let img;
  try { img = await sharp(input, { failOn: "none" }).rotate().resize(200, 200, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); } catch { return null; }
  const { data, info } = img, W = info.width, H = info.height;
  const px: [number, number, number, number][] = [];
  const at = (x: number, y: number) => { const i = (y * W + x) * 4; px.push([data[i], data[i + 1], data[i + 2], data[i + 3]]); };
  for (let d = 0; d < 3; d++) {
    for (let x = 0; x < W; x++) { at(x, d); at(x, H - 1 - d); }
    for (let y = 3; y < H - 3; y++) { at(d, y); at(W - 1 - d, y); }
  }
  if (px.filter((p) => p[3] < 250).length > px.length * 0.05) return null; // 有透明邊：本來就去背了
  const med = [0, 1, 2].map((k) => px.map((p) => p[k]).sort((a, b) => a - b)[px.length >> 1]);
  const near = px.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) <= 30).length;
  if (near < px.length * 0.95) return null; // 邊緣顏色不一致（照片或滿版圖）
  if (Math.min(...med) >= 235) return null; // 白底：交給去背處理
  return "#" + med.map((v) => v.toString(16).padStart(2, "0")).join("");
}
