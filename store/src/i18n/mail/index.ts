/** 通知信文案（法、西、義、德、巴西葡文）；其他海外站用英文 */
import * as fr from "./fr";
import * as es from "./es";
import * as it from "./it";
import * as de from "./de";
import * as ptBR from "./pt-BR";
import * as ja from "./ja";
import * as ko from "./ko";
import * as nl from "./nl";
import * as sv from "./sv";
import * as da from "./da";
import * as nb from "./nb";
import * as pl from "./pl";
import * as th from "./th";
import * as idm from "./id";
import * as vi from "./vi";
import * as ptPT from "./pt-PT";
import * as es419 from "./es-419";

export const MAIL_COPY: Record<string, { recover: unknown; ship: unknown; payinfo: unknown; account?: unknown }> = { fr, es, it, de, "pt-BR": ptBR, ja, ko, nl, sv, da, nb, pl, th, id: idm, vi, "pt-PT": ptPT, "es-419": es419 };
/** 依語系挑信件文案：有當地語言版本就用，其餘海外站英文、台灣中文 */
export function mailCopy<T>(locale: string, kind: "recover" | "ship" | "payinfo" | "account", copy: { zh: T; en: T }): T {
  return (MAIL_COPY[locale]?.[kind] as T | undefined) ?? (locale === "de-CH" ? (MAIL_COPY.de?.[kind] as T | undefined) : undefined) ?? (locale.startsWith("zh") ? copy.zh : copy.en);
}
