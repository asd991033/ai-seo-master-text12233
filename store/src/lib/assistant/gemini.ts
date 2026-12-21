import "server-only";
import sharp from "sharp";
import { readStored } from "@/lib/storage";
import { LANG_NAME, brokenReply, claimsHandoff, claimsNewImage, claimsPending, cleanLinks, customerScript, stripProgressNotes, stripPseudoTools, wrongLanguage } from "./links";
import { TOOL_DECLARATIONS, runTool, type ChatUi, type ChatUser } from "./tools";
import type { Market } from "@/config/markets";

/**
 * 線上客服的模型呼叫（Google Gemini，與 AI 設計共用 AI_IMAGE_API_KEY）。環境變數：
 *   AI_CHAT_MODEL：文字模型代號，預設 gemini-3-flash-preview；找不到時依序改用後備模型
 */
type Part = { text?: string; thought?: boolean; functionCall?: { name: string; args?: Record<string, unknown>; id?: string }; [k: string]: unknown };
type Content = { role: "user" | "model"; parts: Part[] };
export type ChatTurn = { role: "user" | "assistant"; text: string };

/** 一則訊息最多讓模型連續用幾輪工具（照片→去背→找商品→看規格→排版 這類流程需要較多輪） */
const MAX_ROUNDS = 10;
const models = () => [...new Set([process.env.AI_CHAT_MODEL?.trim(), "gemini-3-flash-preview", "gemini-2.5-flash"].filter((x): x is string => !!x))];

async function generate(base: string, key: string, body: Record<string, unknown>, preferred: { model?: string }) {
  let last = "";
  for (const model of preferred.model ? [preferred.model] : models()) {
    const thinking = /^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: "low" } } : {};
    const res = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ ...body, generationConfig: { temperature: 0.5, maxOutputTokens: 2048, ...thinking } }),
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    // 模型代號不存在或這把金鑰不能用：換下一個後備模型
    if (res.status === 404 || (res.status === 400 && /not found|not supported|unknown model/i.test(text))) { last = `${model}: HTTP ${res.status} ${text.slice(0, 160)}`; continue; }
    if (!res.ok) throw new Error(`${model}: HTTP ${res.status} ${text.slice(0, 300)}`);
    preferred.model = model;
    return JSON.parse(text) as { candidates?: { content?: Content; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
  }
  throw new Error(`no usable chat model (${last})`);
}

/** 跑一輪對話：模型可以連續呼叫工具，最後回傳文字回覆、畫面要顯示的東西與用到的工具 */
export async function chat(opts: { key: string; base: string; system: string; history: ChatTurn[]; m: Market; who: string; isMember: boolean; user: ChatUser; tracking?: Record<string, unknown> }): Promise<{ text: string; ui: ChatUi; tools: string[]; model: string }> {
  const ui: ChatUi = { products: [], images: [], actions: [] };
  const used: string[] = [];
  const contents: Content[] = opts.history.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.text }] }));
  await attachPhotos(contents);
  const pref: { model?: string } = {};
  let seen = "", emptyRetries = 0, claimRetries = 0, brokenRetries = 0, langRetries = 0, imageRetries = 0, handoffRetries = 0, pendingRetries = 0, orderPlaced = false;
  // 客人用的語言（最近一句看得出語言的訊息；只回 Email、電話的不算）
  const custScript = customerScript(opts.history.filter((h) => h.role === "user").map((h) => h.text));
  // 模型在呼叫工具的同一輪寫的文字（常常就是答案本身），最後回覆沒有包含時要補上，不然客人只看到結尾一句
  const preTexts: string[] = [];
  // 這段對話裡客戶確認過的排版（[design: ID]，按確認按鈕）與畫面上最新的預覽（[preview: ID]，打字回覆時附上）
  // 排版預覽時選的顏色／尺寸（下單沒帶時沿用，不要再問客戶一次）
  const previewOpts: Record<string, { color?: string; size?: string }> = {};
  for (const h of opts.history) for (const x of h.text.matchAll(/\[layout preview: (HC-[\w-]+)([^\]]*)\]/g)) {
    const color = /\| colour: ([^|\]]{1,40})/.exec(x[2])?.[1]?.trim(), size = /\| size: ([^|\]]{1,40})/.exec(x[2])?.[1]?.trim();
    previewOpts[x[1]] = { ...(color ? { color } : {}), ...(size ? { size } : {}) };
  }
  const designs = opts.history.filter((h) => h.role === "user").flatMap((h) => [...h.text.matchAll(/\[(design|preview): ([\w-]{6,40})\]/g)].map((x) => ({ id: x[2], confirmed: x[1] === "design" })));
  const en = opts.m.locale !== "zh-TW";
  for (let round = 0; round < MAX_ROUNDS; round++) {
    // 最後兩輪不再允許呼叫工具，強制用文字回覆，避免整則失敗
    const lastRounds = round >= MAX_ROUNDS - 2;
    const out = await generate(opts.base, opts.key, { systemInstruction: { parts: [{ text: opts.system }] }, contents, tools: [{ functionDeclarations: TOOL_DECLARATIONS }], ...(lastRounds ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}) }, pref);
    const cand = out.candidates?.[0];
    const parts = cand?.content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length) {
      let text = parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("").trim();
      // 模型偶爾把工具參數（JSON）當成回覆：視為沒有回覆，請它重講
      if (/^\s*[{[][\s\S]*[}\]]\s*$/.test(text)) { try { JSON.parse(text); text = ""; } catch { /* 不是 JSON */ } }
      if (!text) {
        // 模型偶爾只回思考、沒有文字：請它直接回覆客戶，再試一次
        if (emptyRetries++ < 2 && round < MAX_ROUNDS - 1) {
          contents.push({ role: "user", parts: [{ text: en ? "(System: reply to the customer now in plain text, summarising the result and the next step.)" : "（系統：請現在直接用文字回覆客戶，說明目前的結果與下一步。）" }] });
          continue;
        }
        if (hasUi(ui)) return { text: fallbackText(en), ui, tools: used, model: pref.model ?? "" };
        throw new Error(`empty reply (${cand?.finishReason ?? out.promptFeedback?.blockReason ?? "unknown"})`);
      }
      // 壞掉的回覆（模型偶爾只吐出一兩個字，或在英文等站回中文字，例如菲律賓站只回「助」）：請它重講；一直壞就交給真人客服
      if (brokenReply(text, opts.m.locale)) {
        console.error(`[chat] broken reply (${opts.m.code}): ${JSON.stringify(text.slice(0, 80))}`);
        if (brokenRetries++ < 2 && round < MAX_ROUNDS - 1) {
          contents.push({ role: "model", parts });
          contents.push({ role: "user", parts: [{ text: `(System: your last reply was cut off or in the wrong language. Answer the customer's last message again, completely, in the customer's language (${opts.m.lang}). Do not mention this note.)` }] });
          continue;
        }
        if (hasUi(ui)) return { text: fallbackText(en), ui, tools: used, model: pref.model ?? "" };
        throw new Error("broken reply");
      }
      // 客人用英文等語言寫，回覆卻是中文（例如台灣站的外國客人）：請它用客人的語言重講
      // 回覆的語言和客人不同（客人寫英文卻回中文、寫日文卻回中文、寫中文卻回英文）：請它用客人的語言重講
      if (wrongLanguage(text, custScript) && langRetries++ < 2 && round < MAX_ROUNDS - 1) {
        console.error(`[chat] wrong language (${opts.m.code}, customer ${custScript})`);
        contents.push({ role: "model", parts });
        contents.push({ role: "user", parts: [{ text: `(System: the customer writes in ${LANG_NAME[custScript!]}, but your reply is in another language. Answer their last message again, completely, in ${LANG_NAME[custScript!]}, and keep using it. Do not mention this note.)` }] });
        continue;
      }
      // 說「請稍等，我馬上…／正在為您生成…」：回覆送出後就不會再動作，客人會一直等
      if (claimsPending(text) && pendingRetries++ < 1 && round < MAX_ROUNDS - 1) {
        console.error(`[chat] pending claim (${opts.m.code})`);
        contents.push({ role: "model", parts });
        contents.push({ role: "user", parts: [{ text: "(System check: you cannot do anything after this reply is sent, so never say you are doing something now or will do it shortly. If something needs doing, call the tool now; otherwise give the result or say plainly what is needed from the customer. Do not mention this check.)" }] });
        continue;
      }
      // 說「這是我為您設計的圖」，這一輪卻沒有做圖或排版：要它真的去做，或照實說
      if (claimsNewImage(text) && !used.some((u) => /^(create_artwork|preview_layout|remove_background|prepare_design)$/.test(u)) && imageRetries++ < 1 && round < MAX_ROUNDS - 1) {
        console.error(`[chat] image claim without tool (${opts.m.code})`);
        contents.push({ role: "model", parts });
        contents.push({ role: "user", parts: [{ text: "(System check: you did NOT create, edit or lay out any image in this turn, so nothing new is on the customer's screen. If the customer wants a new or changed design, call create_artwork (or preview_layout for a layout) now; otherwise do not say a new image is shown. Do not mention this check.)" }] });
        continue;
      }
      // 說「已轉達給客服」，這一輪卻沒有呼叫 notify_store（之前也沒轉過）：要它真的轉，否則不能這樣說
      if (claimsHandoff(text) && !used.includes("notify_store") && !opts.history.some((h) => h.role === "assistant" && /notify_store/.test(h.text)) && handoffRetries++ < 1 && round < MAX_ROUNDS - 1) {
        console.error(`[chat] handoff claim without notify_store (${opts.m.code})`);
        contents.push({ role: "model", parts });
        contents.push({ role: "user", parts: [{ text: "(System check: you said the request was passed to staff, but notify_store has NOT been called, so nobody was notified. If the customer needs staff (asked for a person, or something only staff can do), call notify_store now with a short summary and their contact details, then tell them. Otherwise do not claim it was passed on. Do not mention this check.)" }] });
        continue;
      }
      // 把寫成文字的工具呼叫拿掉；風格選項這種不需要參數的工具由伺服器補做，按鈕才會出現
      // 沒有真的建立訂單卻說「訂單已建立／訂單編號…」：退回去要它照實處理（這是最嚴重的錯誤：客人以為下單了）
      if (!orderPlaced && claimsOrder(text) && claimRetries++ < 2 && round < MAX_ROUNDS - 1) {
        contents.push({ role: "model", parts });
        contents.push({ role: "user", parts: [{ text: "(System check: NO order exists. place_order with confirm=true has NOT succeeded in this turn, so you must not say the order was created or give any order number. If the customer has clearly confirmed the summary, call place_order now with confirm=true and the same values (design_id from the confirmed layout). Otherwise reply honestly with what is still needed. Do not mention this check.)" }] });
        continue;
      }
      // 最後回覆只剩一句結尾（例如「歡迎上傳照片」），答案（尺寸、價格的說明）寫在呼叫工具那一輪：把那一段補在前面。
      // 只補最完整的一段，避免把「我再搜尋一次…」這類過程說明全部串進來
      const vis = (t: string) => t.replace(/\s/g, "").length;
      if (vis(text) < 60) {
        const best = preTexts.filter((t) => vis(t) >= 40 && !text.includes(t.slice(0, 20)) && !claimsPending(t) && !claimsOrder(t) && !claimsHandoff(t) && !claimsNewImage(t) && !wrongLanguage(t, custScript)).sort((x, y) => vis(y) - vis(x))[0];
        if (best) text = `${best}\n\n${text}`;
      }
      const fixed = stripPseudoTools(stripProgressNotes(text), TOOL_DECLARATIONS.map((d) => d.name));
      const lastUser = [...opts.history].reverse().find((h) => h.role === "user")?.text ?? "";
      const wantsStyles = fixed.called.includes("show_style_options") || (!ui.choices?.length && /\[photo: /.test(lastUser) && !used.includes("create_artwork") && /風格|style/i.test(fixed.text));
      if (wantsStyles && !ui.choices?.length) {
        await runTool("show_style_options", {}, { m: opts.m, who: opts.who, isMember: opts.isMember, user: opts.user, tracking: opts.tracking, ui, lastUser: [...opts.history].reverse().find((h) => h.role === "user")?.text });
        used.push("show_style_options");
      }
      // 對話紀錄裡的內部標記（商品、排版編號）不可以出現在給客人的回覆
      fixed.text = fixed.text.replace(/\[(?:products shown|layout preview|preview|design|image|photo):[^\]]*\]/gi, "").replace(/\[\s*:[^\]\n]*\]?/g, "").replace(/[ \t]+\n/g, "\n").trim();
      const finalText = fixed.text || (opts.m.locale !== "zh-TW" ? "Please pick an option below." : "請從下方選一個。");
      return { text: cleanLinks(finalText, seen + JSON.stringify(ui)), ui, tools: used, model: pref.model ?? "" };
    }
    // 模型這一輪的內容要原樣放回去（Gemini 3 會帶思考簽章，少了會被拒絕）
    contents.push({ role: "model", parts });
    const said = parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("").trim();
    if (said && !/^\s*[{[]/.test(said) && !preTexts.includes(said)) preTexts.push(said);
    const results: Part[] = [];
    for (const p of calls) {
      const fc = p.functionCall!;
      used.push(fc.name);
      let result: unknown;
      try { result = await runTool(fc.name, fc.args ?? {}, { m: opts.m, who: opts.who, isMember: opts.isMember, user: opts.user, tracking: opts.tracking, ui, designs, previewOpts, lastUser: [...opts.history].reverse().find((h) => h.role === "user")?.text }); } catch (e) { console.error("[chat] tool failed", fc.name, e); result = { error: "temporary error" }; }
      if (fc.name === "place_order" && (result as { order_no?: string } | null)?.order_no) orderPlaced = true;
      if (process.env.CHAT_DEBUG === "1") console.log(`[chat-debug] ${fc.name} ${JSON.stringify(fc.args ?? {}).slice(0, 400)} => ${JSON.stringify(result).slice(0, 600)}`);
      seen += JSON.stringify(result);
      results.push({ functionResponse: { name: fc.name, ...(fc.id ? { id: fc.id } : {}), response: { result } } });
    }
    contents.push({ role: "user", parts: results });
  }
  // 工具都跑完了但沒有文字：畫面上已經有結果（商品、圖、排版、按鈕）就用固定說明帶過
  if (hasUi(ui)) return { text: fallbackText(en), ui, tools: used, model: pref.model ?? "" };
  throw new Error("too many tool rounds");
}

/** 回覆裡宣稱已經建立訂單（各語系的說法） */
export const claimsOrder = (t: string) => /訂單(已|已經)?(成功)?(建立|成立|完成)|(已|已經)(為您|幫您|替您)?(成功)?(建立|成立|送出|完成)[^。！\n]{0,30}(訂單|下單)|(點擊|點選|按下?)下方的?[「『*\s]*(立即付款|付款)|(press|click|tap) the \*{0,2}pay now\*{0,2} button below|訂單編號|單號[:：]|order (has been |was )?(successfully )?(created|placed|confirmed)|order (number|no\.?|#)\s*[:：#]?\s*[A-Z0-9]|注文(が|を)?(完了|確定|作成)|注文番号|주문(이)? ?(완료|생성)|주문 ?번호|commande (a été )?(créée|passée|confirmée)|Bestellung (wurde )?(aufgegeben|erstellt|bestätigt)|Bestellnummer|pedido (fue |ha sido )?(creado|realizado|confirmado)|número de pedido|ordine (è stato )?(creato|effettuato)|numero d'ordine/i.test(t);

const hasUi = (ui: ChatUi) => !!(ui.products.length || ui.images.length || ui.actions.length || ui.layout || ui.choices?.length);
const fallbackText = (en: boolean) => (en ? "Here is the result below. Let me know if you would like any changes." : "結果在下方，請看看是否需要調整，有任何想改的地方直接告訴我。");

/**
 * 讓模型真的「看到」客戶上傳的圖（不然只看到網址會亂猜，例如把訂單截圖當成寵物照）。
 * 只附最近兩張，縮到 1024px 以內的 JPEG，控制用量。
 */
async function attachPhotos(contents: Content[]) {
  let left = 2;
  for (let i = contents.length - 1; i >= 0 && left > 0; i--) {
    const c = contents[i];
    if (c.role !== "user") continue;
    const text = String(c.parts[0]?.text ?? "");
    const urls = [...text.matchAll(/\[(?:photo|image): \/files\/uploads\/([\w-]+\.(?:png|jpe?g|webp))\]/g)].map((m) => m[1]).slice(-left);
    for (const file of urls) {
      const got = await readStored(["uploads", file]).catch(() => null);
      if (!got) continue;
      const jpg = await sharp(got.data, { failOn: "none" }).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer().catch(() => null);
      if (!jpg) continue;
      c.parts.push({ inlineData: { mimeType: "image/jpeg", data: jpg.toString("base64") } });
      left--;
    }
  }
}
