/** 定時工作（只在 Node.js 執行環境載入） */
export function start() {
  const g = globalThis as unknown as { __supplierTimer?: ReturnType<typeof setInterval> };
  if (g.__supplierTimer) return;
  const run = async () => {
    try {
      // 先補查 Stripe 的付款結果，剛確認付款的訂單才能接著送給供應商
      const { syncStripePayments } = await import("@/lib/stripe-sync");
      const paid = await syncStripePayments();
      if (paid) console.log(`[stripe] confirmed ${paid} payment(s)`);
      const { syncPaypalPayments } = await import("@/lib/paypal-sync");
      const ppPaid = await syncPaypalPayments();
      if (ppPaid) console.log(`[paypal] confirmed ${ppPaid} payment(s)`);
      // 綠界超商代碼／ATM：付款通知沒收到的，向綠界補查
      const { syncEcpayPayments } = await import("@/lib/ecpay-sync");
      const ecPaid = await syncEcpayPayments().catch((e) => { console.error("[ecpay] sync failed", e); return 0; });
      if (ecPaid) console.log(`[ecpay] confirmed ${ecPaid} payment(s) by query`);
      // 補送瀏覽器沒送出的「購買」轉換（ATM／超商付款、追蹤碼被擋）
      const { sendMissedPurchases } = await import("@/lib/ga-server");
      const tracked = await sendMissedPurchases();
      if (tracked) console.log(`[ga] sent ${tracked} server-side purchase event(s)`);
      // Meta 轉換 API：補送已付款但還沒送過的 Purchase
      const { sendPendingMetaPurchases } = await import("@/lib/meta-server");
      const metaSent = await sendPendingMetaPurchases();
      if (metaSent) console.log(`[meta] sent ${metaSent} server-side purchase event(s)`);
      // 付款確認信：付款當下寄失敗的補寄
      const { sendPendingPaidMails } = await import("@/lib/order-notify");
      const paidMails = await sendPendingPaidMails();
      if (paidMails) console.log(`[order-mail] sent ${paidMails} payment confirmation(s)`);
      // 未付款訂單的提醒信（要放在補查付款之後，剛付款的人才不會收到提醒）
      const { sendPaymentReminders } = await import("@/lib/recover");
      const reminded = await sendPaymentReminders();
      if (reminded) console.log(`[recover] sent ${reminded} payment reminder(s)`);
      const { sendPendingToSupplier, syncAllFromSupplier } = await import("@/lib/supplier");
      const sent = await sendPendingToSupplier(), synced = await syncAllFromSupplier();
      if (sent || synced) console.log(`[supplier] sent ${sent}, synced ${synced}`);
      // 出貨通知信（放在同步物流單號之後，剛拿到單號的訂單這一輪就會寄）
      const { sendShipNotices } = await import("@/lib/ship-notify");
      const notified = await sendShipNotices();
      if (notified) console.log(`[ship-mail] sent ${notified} shipping notice(s)`);
      // EZ WAY 報關申報：寄台灣的跨境訂單出貨後寄教學信、24 小時提醒、48 小時通知店家
      try {
        const { runEzway } = await import("@/lib/ezway");
        const ez = await runEzway();
        if (ez.notices || ez.reminders || ez.alerts) console.log(`[ezway] notices ${ez.notices}, reminders ${ez.reminders}, store alerts ${ez.alerts}`);
      } catch (e) { console.error("[ezway] job failed", e); }
      // IndexNow：商品／設計款／文章有變動就通知 Bing 等搜尋引擎（只送變動的網址）
      const { syncIndexNow } = await import("@/lib/indexnow");
      const pinged = await syncIndexNow();
      if (pinged) console.log(`[indexnow] submitted ${pinged} URL(s)`);
    } catch (e) {
      console.error("[supplier] scheduled job failed", e);
    }
  };
  // 啟動後自動確認 Stripe 的付款通知端點已建立
  setTimeout(async () => {
    try {
      const origin = (process.env.SITE_URL ?? "").replace(/\/$/, "");
      const { ensureWebhook } = await import("@/lib/stripe-sync");
      const r = await ensureWebhook(origin);
      if (r !== "skipped") console.log(`[stripe] webhook endpoint ${r}`);
    } catch (e) {
      console.error("[stripe] webhook setup failed", e);
    }
  }, 15 * 1000);
  // 商品內容的自動翻譯（Gemini）：預設關閉，翻譯改由人工放進 catalog/i18n/；設 I18N_AI=on 才會執行
  const translate = async () => {
    try {
      const { registerTrSources } = await import("@/lib/tr-sources");
      const { translatePending } = await import("@/lib/tr");
      registerTrSources();
      const n = await translatePending();
      if (n) console.log(`[i18n] translated ${n} string(s)`);
    } catch (e) {
      console.error("[i18n] translate job failed", e);
    }
  };
  // 啟動後檢查一次 Meta／GA4 的伺服器端追蹤設定（結果寫在日誌）
  setTimeout(async () => {
    try { const { checkTracking } = await import("@/lib/tracking-check"); for (const line of await checkTracking()) console.log(`[tracking-check] ${line}`); }
    catch (e) { console.error("[tracking-check] failed", e); }
  }, 30 * 1000);
  setTimeout(translate, 90 * 1000);
  setInterval(translate, 10 * 60 * 1000);
  g.__supplierTimer = setInterval(run, 30 * 60 * 1000);
  setTimeout(run, 60 * 1000);
  // 一次性修正（李小姐訂單：綠色換香檳金），執行過就不會再跑
  setTimeout(async () => {
    try { const x = await import("@/lib/oneoff-recolor"); await x.oneoffRecolor(); await x.oneoffResend(); await x.oneoffRelayout(); await x.oneoffRelayoutSend(); } catch (e) { console.error("[oneoff-recolor] failed", e); }
    // 毛毯訂單：套用客戶在線上客服傳的圖，送給供應商
    try { await (await import("@/lib/oneoff-blanket")).oneoffBlanket(); } catch (e) { console.error("[oneoff-blanket] failed", e); }
    // 同一位客人同地址的三張單合併送 HiCustom
    try { await (await import("@/lib/oneoff-merge")).oneoffMerge(); } catch (e) { console.error("[oneoff-merge] failed", e); }
    try { await (await import("@/lib/oneoff-chatdump")).oneoffChatDump(); } catch (e) { console.error("[chatdump] failed", e); }
    // 美國站 25 個陶瓷馬克杯（運費過高）：全額退款並寄缺貨通知
    try { await (await import("@/lib/oneoff-refund-mug")).oneoffRefundMug(); } catch (e) { console.error("[oneoff-refund-mug] failed", e); }
    try { await (await import("@/lib/oneoff-qty-mail")).oneoffQtyMail(); } catch (e) { console.error("[oneoff-qty-mail] failed", e); }
    try { await (await import("@/lib/oneoff-paypal-recheck")).oneoffPaypalRecheck(); } catch (e) { console.error("[oneoff-paypal-recheck] failed", e); }
    try { await (await import("@/lib/oneoff-jp-addr")).oneoffJpAddr(); } catch (e) { console.error("[oneoff-jp-addr] failed", e); }
    try { await (await import("@/lib/oneoff-jp-relink")).oneoffJpRelink(); } catch (e) { console.error("[oneoff-jp-relink] failed", e); }
    try { await (await import("@/lib/oneoff-vn-blanket")).oneoffVnBlanket(); } catch (e) { console.error("[oneoff-vn-blanket] failed", e); }
  }, 20 * 1000);

  // 每天自動清理磁碟：先刪超過 10 天沒下單的設計稿，再刪沒有被任何資料用到的舊上傳圖
  // （設計稿刪掉後，只被它用到的上傳圖也會變成沒用到，同一輪一起清掉）
  const cleanup = async () => {
    try {
      const { cleanupOldDesigns } = await import("@/lib/cleanup-designs");
      const { cleanupOrphanUploads } = await import("@/lib/cleanup-uploads");
      const d = await cleanupOldDesigns();
      const u = await cleanupOrphanUploads();
      if (d.deleted || u.deleted) console.log(`[cleanup] designs ${d.deleted} (${d.freedMb} MB), uploads ${u.deleted} (${u.freedMb} MB)`);
    } catch (e) {
      console.error("[cleanup] failed", e);
    }
  };
  // Google Merchant Center：幫還沒有商品資料來源的國家站建立每天抓取的 feed（啟動後一次，之後每天檢查）
  const gmc = async () => {
    try {
      const { syncGmcFeeds } = await import("@/lib/gmc");
      const r = await syncGmcFeeds();
      if (r) console.log(`[gmc] created ${r.created.length ? r.created.join(",") : "none"}; existing ${r.existing.length}; failed ${r.failed.map((f) => `${f.code}: ${f.error}`).join(" | ") || "none"}${r.error ? `; error ${r.error}` : ""}`);
    } catch (e) {
      console.error("[gmc] sync failed", e);
    }
  };
  setTimeout(gmc, 2 * 60 * 1000);
  setInterval(gmc, 24 * 60 * 60 * 1000);
  setTimeout(cleanup, 10 * 60 * 1000);
  setInterval(cleanup, 24 * 60 * 60 * 1000);
}
