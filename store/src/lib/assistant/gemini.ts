import "server-only";
import { cleanLinks, stripPseudoTools } from "./links";
import { TOOL_DECLARATIONS, runTool, type ChatUi, type ChatUser } from "./tools";
import type { Market } from "@/config/markets";

/**
 * 線上客服的模型呼叫（Google Gemini，與 AI 設計共用 AI_IMAGE_API_KEY）。環境變數：
 *   AI_CHAT_MODEL：文字模型代號，預設 gemini-3-flash-preview；找不到時依序改用後備模型
 */
type Part = { text?: string; thought?: boolean; functionCall?: { name: string; args?: Record<string, unknown>; id?: string }; [k: string]: unknown };
type Content = { role: "user" | "model"; parts: Part[] };
export type ChatTurn = { role: "user" | "assistant"; text: string };

const MAX_ROUNDS = 6;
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
export async function chat(opts: { key: string; base: string; system: string; history: ChatTurn[]; m: Market; who: string; isMember: boolean; user: ChatUser }): Promise<{ text: string; ui: ChatUi; tools: string[]; model: string }> {
  const ui: ChatUi = { products: [], images: [], actions: [] };
  const used: string[] = [];
  const contents: Content[] = opts.history.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.text }] }));
  const pref: { model?: string } = {};
  let seen = "";
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const out = await generate(opts.base, opts.key, { systemInstruction: { parts: [{ text: opts.system }] }, contents, tools: [{ functionDeclarations: TOOL_DECLARATIONS }] }, pref);
    const cand = out.candidates?.[0];
    const parts = cand?.content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length) {
      const text = parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("").trim();
      if (!text) throw new Error(`empty reply (${cand?.finishReason ?? out.promptFeedback?.blockReason ?? "unknown"})`);
      // 把寫成文字的工具呼叫拿掉；風格選項這種不需要參數的工具由伺服器補做，按鈕才會出現
      const fixed = stripPseudoTools(text, TOOL_DECLARATIONS.map((d) => d.name));
      const lastUser = [...opts.history].reverse().find((h) => h.role === "user")?.text ?? "";
      const wantsStyles = fixed.called.includes("show_style_options") || (!ui.choices?.length && /\[photo: /.test(lastUser) && !used.includes("create_artwork") && /風格|style/i.test(fixed.text));
      if (wantsStyles && !ui.choices?.length) {
        await runTool("show_style_options", {}, { m: opts.m, who: opts.who, isMember: opts.isMember, user: opts.user, ui });
        used.push("show_style_options");
      }
      const finalText = fixed.text || (opts.m.locale === "en" ? "Please pick an option below." : "請從下方選一個。");
      return { text: cleanLinks(finalText, seen + JSON.stringify(ui)), ui, tools: used, model: pref.model ?? "" };
    }
    // 模型這一輪的內容要原樣放回去（Gemini 3 會帶思考簽章，少了會被拒絕）
    contents.push({ role: "model", parts });
    const results: Part[] = [];
    for (const p of calls) {
      const fc = p.functionCall!;
      used.push(fc.name);
      let result: unknown;
      try { result = await runTool(fc.name, fc.args ?? {}, { m: opts.m, who: opts.who, isMember: opts.isMember, user: opts.user, ui }); } catch (e) { console.error("[chat] tool failed", fc.name, e); result = { error: "temporary error" }; }
      seen += JSON.stringify(result);
      results.push({ functionResponse: { name: fc.name, ...(fc.id ? { id: fc.id } : {}), response: { result } } });
    }
    contents.push({ role: "user", parts: results });
  }
  throw new Error("too many tool rounds");
}
