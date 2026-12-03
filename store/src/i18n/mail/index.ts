/** 通知信文案（法、西、義、德、巴西葡文）；其他海外站用英文 */
import * as fr from "./fr";
import * as es from "./es";
import * as it from "./it";
import * as de from "./de";
import * as ptBR from "./pt-BR";
import * as ja from "./ja";
import * as ko from "./ko";

export const MAIL_COPY: Record<string, { recover: unknown; ship: unknown; payinfo: unknown }> = { fr, es, it, de, "pt-BR": ptBR, ja, ko };
/** 依語系挑信件文案：有當地語言版本就用，其餘海外站英文、台灣中文 */
export function mailCopy<T>(locale: string, kind: "recover" | "ship" | "payinfo", copy: { zh: T; en: T }): T {
  return (MAIL_COPY[locale]?.[kind] as T | undefined) ?? (locale.startsWith("zh") ? copy.zh : copy.en);
}
