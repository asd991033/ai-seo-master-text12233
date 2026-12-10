import { sql, type SQL } from "drizzle-orm";
import { products } from "@/db/schema";

/**
 * 海外站不賣的商品：陶瓷馬克杯（陶瓷杯）太重，國際運費比售價還高（2026-12 起下架）。
 * 依中文品名與材質判斷：品名有「馬克杯」，或材質是陶瓷、品名有「杯」（杯墊除外）。之後新增的也會自動排除；台灣站照常販售。
 */
export const overseasBlocked = (name: string, material?: string | null) =>
  name.includes("馬克杯") || (!!material?.includes("陶瓷") && name.includes("杯") && !name.includes("杯墊"));

/** 同上規則的 SQL 條件（成立＝可以在海外站上架） */
export const overseasAllowedSql = (): SQL =>
  sql`not (${products.name} like '%馬克杯%' or (coalesce(${products.material}, '') like '%陶瓷%' and ${products.name} like '%杯%' and ${products.name} not like '%杯墊%'))`;
