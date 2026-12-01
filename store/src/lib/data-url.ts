/** 解析 data URL（僅接受白名單內的型別） */
export function parseDataUrl(dataUrl: string, allowed: Record<string, string>): { ext: string; data: Buffer } | null {
  // 滿版商品的印刷檔可能有數十 MB：不要用正規表示式比對整串（會超出堆疊），只比對開頭，內容逐字元檢查
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || comma > 100) return null;
  const head = /^data:([\w/+.-]+);base64$/.exec(dataUrl.slice(0, comma));
  if (!head || !allowed[head[1]]) return null;
  const body = dataUrl.slice(comma + 1);
  if (!body.length) return null;
  for (let i = 0; i < body.length; i++) {
    const c = body.charCodeAt(i);
    // A-Z a-z 0-9 + / =
    if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 43 || c === 47 || c === 61)) return null;
  }
  return { ext: allowed[head[1]], data: Buffer.from(body, "base64") };
}
