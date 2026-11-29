# 里里手記

長流社區發展協會小編用的手機網頁：選活動照片、寫下活動做了哪些事，一次產生給鄉親看的 Facebook 貼文，以及可直接傳給老師或活動單位的 LINE 謝詞。

- 網址：https://toylaff-prog.github.io/lili-notes/
- 長輩友善：大字、大按鈕、①②③④ 步驟，可用鍵盤麥克風說話輸入。
- 「現場看到的事」只放小編自己寫的句子，程式不會自己編故事。
- 一鍵用 LINE 傳送；分享到 FB 會帶照片，文字先複製好，在發文框長按貼上。
- FB 貼文依活動主題加符號（舞蹈 💃、共餐 🍲、運動 💪…），現場句子一句一行；複製時在空行放看不見的 U+2800，貼到 FB 空行才不會被吃掉。
- 最近 10 場草稿存在該手機；打開過一次後沒有網路也能用。
- 平常全部在手機瀏覽器裡執行，不上傳照片或文字。只有按「AI 幫我寫句子」時，活動名稱、做了哪些事，以及有選的照片（縮小到 1024 像素、最多 6 張）會送到你自己的 Apps Script，再由它交給 Google Gemini。AI 以活動主題為主軸寫句子，照片只當輔助參考（沒選照片也能用）；句子要小編勾選才會用。

## 更新網站

網站由 `gh-pages` 分支發布。改完程式後，`main` 和 `gh-pages` 都要推上去：

```
git push origin main
git push origin main:gh-pages
```

改了檔案也請把 `sw.js` 裡的 `CACHE` 版本號加一，手機才會換成新版。

## AI 看照片（選用）

網頁不放任何金鑰。金鑰放在你自己的 Google Apps Script 裡，網頁只知道 Apps Script 的網址和通行碼。

1. 到 Google AI Studio 建立 Gemini API 金鑰。
2. 到 script.google.com 新增專案，把 `apps-script/Code.gs` 的內容整份貼上。
3. 專案設定 → 指令碼屬性，新增：`GEMINI_API_KEY`（金鑰）、`ACCESS_CODE`（自訂通行碼）。選填：`MODEL`（預設 gemini-3.5-flash）、`FALLBACK_MODEL`（預設 gemini-3.1-flash-lite）、`DAILY_LIMIT`（預設每天 40 次）。
4. 編輯器選 `testSetup` 按執行，確認屬性都已設定。
5. 部署 → 新增部署作業 → 網頁應用程式，執行身分「我」，存取權「所有人」，複製網址（…/exec）。
6. 打開網站最下面「AI 看照片設定」，填網址和通行碼後儲存，再把「設定連結」用 LINE 傳給小編。

注意：免費額度送出的內容，Google 可能用來改進產品；照片裡有長輩，啟用帳單（付費方案）比較安心。
