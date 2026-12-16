# STATUS — swiftlift-app

最後更新：2026-12-16

## 一句話
SwiftLift 的官方網站與客戶流程系統：主打「Website Facelift」（既有網站改版），含作品集、六個產業頁、合作夥伴方案、報價與自動預覽流程。

## 正式網址
- swiftlift.app（robots／sitemap 內記載的網域）

## 目前狀態
上線（Cloudflare Worker `swiftlift`）。

## 已完成的主要功能
- 首頁、六個產業頁、Before→After 作品集（full-length CMS 首頁截圖 hover 捲動）、About、Hosting Guide、價目表、Terms & Privacy。
- 價格：Build Your Price 配置器（一次性總額與每年 Care Plan 分開顯示，2026-12-06）、$99 Website Quick Fix（2026-12-09）、SwiftSite 設定費 $99 → $199（2026-11-27）。
- 夥伴方案：Build Partner（30% 折扣）與 White-label System（$2,500 + $99/月）；託管不給夥伴折扣。
- 客戶流程：lead → 首頁概念 → QC → 自動 email 的自動預覽（2026-12-10）；預覽檢視器（只顯示「Concept style」列、2 天倒數、Choose This One）；預覽存取規則（72 小時未回覆、回覆後 7 天、可重開 48 小時、付款後開到上線）；SwiftSite 品牌的客戶旅程與付款。
- 管理端：寄信（每封可加個人訊息與附件、寄前預覽）、B4 關心信、Pushover 手機推播、六個確認表單的隱形欄位垃圾訊息規則（5 個測試通過）。
- SEO：關鍵字開頭的 meta、`llms.txt`、IndexNow、FAQ / offer / founder schema；非公開客戶頁 noindex。
- 廣告與追蹤：Google Ads 轉換與 ChatGPT Ads pixel（預覽申請 lead）。
- 品牌：header logo 桌面 64px / 手機 44px；首頁 hero 以 Hero工廠 H07 重做（2026-12-14）。
- 首頁與 /portfolio 改讀只讀的 CMS 目錄。

## 已知問題 / 未完成
- `roadmap.md` 仍未完成：在外部 email 目的地部署並驗證垃圾訊息防護；記載原因為沒有部署權限且雲端後端暫停中。

## 下一步
- 就是上面 `roadmap.md` 未勾選的那一項。其他下一步 repo 內沒有記載。

## 架構與部署
- Vite + React + TypeScript + shadcn/ui + Tailwind；Cloudflare Worker `swiftlift`（`worker/index.js`）提供 `./dist` SPA，`run_worker_first: true`；www 轉址到裸網域。
- 保留 Netlify 設定（`netlify.toml` 的 SPA fallback 不放 `public/_redirects`，因為 Cloudflare Workers 會判成無限迴圈）；另有 `supabase/` 與 `functions/`。
- 部署目錄是 `./dist`，根目錄 md 不會被公開。
- 不改寫已推送的 git 歷史（AGENTS.md）。
