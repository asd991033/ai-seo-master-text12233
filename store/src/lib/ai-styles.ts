/** AI 設計的風格清單（前後端共用；prompt 只在伺服器使用，不會送到瀏覽器） */
export type AiStyle = { id: string; zh: string; en: string; prompt: string };

/**
 * 每個風格都寫成「設計師的美術指導」：具體的線條、色彩、光影與質感，
 * 避免模型產生廉價、塑膠感或過度飽和的結果。id 不要改（前端與紀錄會用到）
 */
export const AI_STYLES: AiStyle[] = [
  { id: "cartoon", zh: "卡通", en: "Cartoon", prompt: "a premium modern cartoon illustration in the style of a high-end children's picture book: confident smooth outlines with slight line-weight variation, a harmonious curated palette of 5–6 colours, soft two-tone cel shading with a gentle rim light, charming appealing proportions and tidy simplified details" },
  { id: "anime", zh: "動漫", en: "Anime", prompt: "a polished contemporary anime key-visual illustration: crisp clean line art, luminous soft cel shading with subtle gradients, glossy expressive eyes, delicate hair strands and highlights, warm cinematic lighting and a refined pastel-to-vivid colour palette" },
  { id: "watercolor", zh: "水彩", en: "Watercolour", prompt: "an elegant hand-painted watercolour illustration on cold-press paper: loose but controlled brushwork, transparent layered washes, soft wet-in-wet blooms and fine pencil-like details on the key features, an airy muted palette with a few rich accent colours, and soft edges fading out into the white paper" },
  { id: "lineart", zh: "線稿", en: "Line art", prompt: "a refined minimalist line drawing: one continuous elegant black ink line style with confident varied stroke weight, only the essential contours and a few interior details, generous white space, no fills or shading — sophisticated enough for a boutique logo or tattoo flash" },
  { id: "pixel", zh: "像素", en: "Pixel art", prompt: "high-quality 32-bit era pixel art: a clean readable sprite with crisp square pixels and no blur, a carefully chosen 24-colour palette, deliberate dithering and hue-shifted shading, a dark 1-pixel outline and soft highlights — like a premium indie game character portrait" },
  { id: "oil", zh: "油畫", en: "Oil painting", prompt: "a museum-quality classical oil portrait: rich layered glazes, visible confident impasto brush strokes, warm chiaroscuro lighting with deep soft shadows, luminous skin or fur tones, a harmonious earthy palette and a subtle canvas texture — painted like an old master" },
  { id: "pop", zh: "普普風", en: "Pop art", prompt: "a bold, stylish pop-art print: clean heavy black outlines, flat areas of a punchy limited palette (4–5 saturated colours that work together), crisp Ben-Day halftone dots in the shadows and a graphic colour-block background shape behind the subject — gallery screen-print quality" },
  { id: "sticker", zh: "貼紙", en: "Sticker", prompt: "an adorable premium die-cut sticker design: a cute simplified version of the subject with smooth rounded shapes, clean outlines, soft gradient shading and small glossy highlights, a curated pastel-and-bright palette and an even, thick white border around the whole silhouette" },
  { id: "chibi3d", zh: "3D Q版", en: "3D chibi", prompt: "an irresistible 3D chibi collectible figure: big head and small body, smooth matte vinyl-toy materials with subtle subsurface softness, large glossy eyes, rounded stylised features that still resemble the subject, soft three-point studio lighting with gentle ambient occlusion — like a premium designer art toy render" },
  { id: "sketch", zh: "素描", en: "Pencil sketch", prompt: "a fine-art graphite portrait drawing on textured cream paper: accurate proportions, delicate cross-hatching and smooth blended tonal values from soft grey to rich deep blacks, crisp detail on the eyes and key features and loose expressive strokes fading out at the edges" },
  { id: "vintage", zh: "復古插畫", en: "Vintage", prompt: "a stylish mid-century modern illustration like a 1960s travel poster: simplified geometric shapes, a sophisticated muted palette (mustard, teal, coral, cream, charcoal), subtle risograph grain and slight print misregistration, flat lighting with soft shape shadows" },
  { id: "papercut", zh: "剪紙", en: "Paper cut", prompt: "an exquisite layered paper-cut artwork: the subject built from 6–8 stacked layers of matte coloured card with precise clean cut edges, realistic soft drop shadows between layers giving real depth, a harmonious tonal palette and subtle paper fibre texture — like a handcrafted shadow-box" },
  { id: "flat", zh: "極簡插畫", en: "Minimal flat", prompt: "a sleek minimal flat vector illustration: simplified geometric shapes, no outlines, a refined limited palette of 4–5 harmonious colours with one accent, subtle shape-based shadows and lots of clean negative space — modern editorial / brand illustration quality" },
  { id: "gouache", zh: "粉彩插畫", en: "Gouache", prompt: "a cosy hand-painted gouache storybook illustration: opaque matte paint with soft dry-brush texture, warm gentle lighting, a soft pastel palette with earthy accents, rounded friendly shapes and small charming details — like a premium picture-book page" },
];

/** 每種模式共用的品質要求：讓結果看起來是專業設計，而不是隨手生成 */
export const AI_QUALITY =
  "Art direction: make it look like the work of a top professional illustrator — polished, tasteful and print-ready, with a cohesive harmonious colour palette, clean confident edges, rich but controlled detail, appealing proportions and a pleasing balanced composition. Avoid anything cheap-looking: no muddy or oversaturated neon colours, no plastic AI sheen, no distorted faces, hands, paws or eyes, no extra limbs, no noise, blur or artifacts.";

export const AI_PROMPT_MAX = 300;
