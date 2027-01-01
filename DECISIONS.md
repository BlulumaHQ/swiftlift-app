# DECISIONS — swiftlift-app

新的放最上面。格式：`- YYYY-MM-DD：決定內容（為什麼）`。資料來源：roadmap.md、AGENTS.md 與 git commit 訊息。

- 2027-01-01：preview-desk 收 `business`（客人沒給店名時，Claude 從客人網站取真名存進 projects），email 主旨不再寫 your business（SwiftSite 表單只收網址和 email；改走月費 Claude 後沒人寫入店名）
- 2027-01-01：SwiftLift 和 SwiftSite 的真客人 preview 全部改走月費 Claude（app_config `desk_emails` = `*`），目標 30 分鐘內寄出。12 分鐘沒開工或 40 分鐘沒做完，就關單並通知 Sony，不改用 API。退回舊做法：把 `desk_emails` 改回 `sony@bluluma.com`。Sony 決定（「全部走月費的 Claude」）。
- 2027-01-01｜上線檢查有紅燈就不上線：main 檢查過才推到 release 分支，Cloudflare 從 release 部署（已有 live/auto-preview 分支，不能再開 live）｜12 月 18 次紅燈有 16 次已上線｜Claude 提出，Sony 同意先修漏洞
- 2026-12-31：新增 /insights 文章區（只有英文）和第一篇狗美容前後對照；店家是虛構示範，文中有註明；入口在頁尾。Sony 通過內容和配圖後同意發佈。
- 2026-12-30：速度優化（Performance Optimization）統一收 US$150，社群啟動包（Social Media Launch Kit）先不賣。部署頁結帳、/addons 付款連結、上線信一起改（舊的指向 Stripe 已停用的 US$99 價格和已停用的商品，客人付不了款）。社群啟動包要再賣：先在 Stripe 重新啟用商品和付款連結，再加回 pricing.ts、Deployment.tsx、Addons.tsx 和 create-deployment-checkout。Sony 決定。
- 2026-12-24：預覽引擎 v4 第二批（更舊、更多元的 5 家：律師 Piché、修船 Blue Marine、雞舍 Duncan、石頭店 Rockhound、磨地板 All-In）。Sony 對第一批三家的判定是全部通過，包括引擎擋下的 Fraser，所以及格線放寬：兩邊都要贏舊網站、沒有硬傷、match/fresh/calm 至少 7、craft 至少 6、平均 7.5，而且至少一邊 craft 有 7。舊線自己過：Piché、Blue Marine；新線才過：Duncan、Rockhound、All-In。真正完全沒有人插手的是 2／5：Duncan、Rockhound 的狀態是人工改成過關，Rockhound 另刪一行會過期的營業狀態，All-In 的 logo 是人工從舊網站畫面裁的。修好的洞：客人圖片先搬到我們的儲存空間；平台限流會等；CSS 背景裡的 logo 也找；404 不算 logo；不准寫會過期的字（今天有開、節日公告）；OpenAI 到花費上限時停下並寫明原因，不拿備用圖頂替。還沒做：logo 直接印在背景圖裡的舊網站，引擎還不會自己裁。Claude 費用每家 US$0.86–1.60，OpenAI 圖片另計。
- 2026-12-24：預覽引擎 v4（`preview-lab`，仍只在測試，不寄信）。Sony 給手工 Mainland 9 分，做法搬進引擎：重製客人自己的照片、電腦和手機各一張 hero、每張圖先檢查、審稿跟舊網站比，輸給舊網站＝不過關。修正最多 3 輪。三家自動結果：Dan the Man 過、Metro Dogs 過、Fraser Valley Tree 沒過（四輪都贏舊站、沒有硬傷，但電腦版做工 6，要 7）→ 正確擋下。Claude 費用每家 US$1.5–2.0，OpenAI 圖片另計。等 Sony 打分數才進正式引擎。
- 2026-12-24：v3 測試頁被 Sony 退件（四家都比原本網站醜）。改成先手工做一家當標準：`lab-pages/mainland.html`（測試頁 /pv/b42d1b7b-06b5-404e-88d2-d2c55daf6265/B）。有效的做法：把客人自己的小照片用 OpenAI 重製成大圖，電腦和手機各一張構圖；真人照片不用 AI 改；車門小字和電話會被 AI 亂寫，一律去掉；滿版照片，不縮成小框；用客人的價目和知識做一個能操作的東西。Sony 給到 8.5 分才搬進引擎。正式系統自動寄預覽不暫停（Sony）。
- 2026-12-24：預覽引擎 v3（`preview-lab`，仍只在測試）。停掉的原因是 Supabase 2 秒 CPU 上限，改用 Anthropic 批次 API（半價，用 `tick` 每分鐘收件），沒再停過。電腦和手機各自評分、兩邊都要及格（Sony 要求）；顏色只用客人 logo 的顏色和近親，標題字體要像 logo 的字（Sony：其他版用色太大膽、字體跟 logo 不搭）。測試改用網站過時的本地商家。客人網站擋外連圖片時預覽會全變警告圖，搬進正式引擎前要先處理。
- 2026-12-24：preview 連結縮短成 `/p/店名-6碼`（Sony 核准；SwiftSite 同步）。短碼由資料庫產生，產生後不變；舊連結照樣能開。過期後 `/pv/…` 原始頁也一起關，改帶到重新開放頁；Sony 自己的連結（通知信裡，尾巴有 `?k=`）永遠打得開，不可以寄給客人。同時收回公開金鑰讀 projects 編號的權限（原本任何人都能列出全部編號再打開 preview）。
- 2026-12-24：`preview-studio` 第一批 10 個 cold lead 完成（約 US$2.4／版，不含照片；每個約 40–70 分鐘，Batches API，要每分鐘叫一次 tick，臨時 cron 已移除）。正式 `auto-preview` 還沒換：只寫一次、不看成品的做法放自由後 hero 會被切壞，要換就換成會看截圖的 `preview-studio`，等 Sony 給這 10 個打分數再校準及格線。
- 2026-12-24：預覽引擎拿掉所有寫死的版型（三張輪播 hero、固定高度、巨大電話 footer、固定區塊）。原因：Sony 看 10 個網站都長一樣。新引擎 `preview-studio`（測試中）和正式的 `auto-preview` 都改成每個案子從 `_shared/directions.ts` 隨機抽題材卡當起點，可以改、可以不用。**不記上一批、不跟別的客人比、長得像也不退件**：Sony 說新客人沒看過別人的，重複沒關係，只是不要每次都一樣，以後作品集才有變化。
- 2026-12-24：OpenAI 生圖已上正式引擎（`auto-preview`，commit 9eb2b1f；退回點 3ddb752b，不生圖）。實測每版約 US$0.31–0.36，其中照片約 US$0.15–0.21，2–2.5 分鐘；照片被退多張時到過 US$0.43。同時修好：沒有 `<nav>` 的舊網站也讀得到內頁；傳真不再當電話；特大字一定放得進螢幕；照片題材避開內行人會挑錯的機器和接合；有寫案名、地址、型號的區塊，沒有證據就不放客人照片。
- 2026-12-24：預覽引擎接 OpenAI 生圖（Sony：圖都喜歡用 ChatGPT 生）。客人沒有兩張夠大的照片（1100px 以上）才生，每版最多 3 張；不生店面、員工、招牌、before/after、餐點、醫療成果。生完由 Claude 看圖，不合格重生一次。沒有 key 或失敗就照舊用大字 hero，不影響寄出。key 放 Supabase secret `OPENAI_API_KEY`。
- 2026-12-24：preview 手機版的倒數和按鈕移到螢幕底部一條，按鈕在右邊（Sony：原本擠在上面很難看）。SwiftSite 同步。cookie 橫幅在 /preview 手機版改到上方，不蓋住按鈕。
- 2026-12-24：正式預覽引擎（auto-preview）升級：hero 和 footer 要有設計感、不能像模板；模糊舊圖不放大（圖片附真實尺寸）；別家機構的 logo 太小就改用文字，不重畫；沒有 logo 檔時不准自己畫圖案；手機 header 只放圓形電話按鈕（Sony 看 Arbor Body Shop 測試後的意見）。同時修掉 Wix 圖片網址讀壞、header 裡的 logo 抓不到。模型換成 claude-sonnet-5-6，並讓它看得到客人的照片。
- 2026-12-24：所有表單加 Turnstile（只驗證送出，不擋爬蟲；密鑰在 Cloudflare Worker `human-check`）。可疑 lead 標 `held`：不寄確認信、不做 AI preview，Sony 收到「疑似垃圾」信，按信裡的按鈕（/hold/…）才開始。SwiftSite 表單共用同一套（client-journey）。
- 2026-12-24：自動預覽 v2（`preview-lab`＋`preview-shot`，只在測試，不寄信、不影響正式流程）。Sony 給 HSIN HSIN 手做版 A、B 都 8.5 分，當及格標準。學到：先從客人故事找點子；A/B 互相避開；用真實照片＋大字＋一個簡單形狀，不准畫插圖；裝飾不跟著捲動；寄出前看截圖打分數、自己修，最多兩輪。截圖用 PageSpeed（免費）。未解決：Supabase function 有 400 秒和 2 秒 CPU 上限，生成常中途停掉，上線前要搬到能長時間執行的地方。預覽要自動寄，不等 Sony 點頭（Sony 決定）。
- 2026-12-24：SwiftLift preview 統一 72 小時（Sony 核准）。正式後端（Supabase czdbnlewbbwbtgjjwute）本來就是 72 小時；是 repo 裡 12/10 之後還沒部署的版本寫成 48，已改回 72（SwiftSite 在新版是 48）。注意：後端用 Supabase 部署一個指向 GitHub commit 的 index.ts，不是 Lovable；Lovable Cloud kydyqplnuyfmqsvkttgt 是沒在用的舊後端，不要部署到那裡。12/10 的 client-journey（含 Choose This One、自動預覽）已於 12/24 部署到正式後端（Sony 核准，client-journey v13、send-intake-confirmation v9，commit cee2b64），測試 lead 全程通過。
- 2026-12-23：首頁加「What do you need?」三選一，直接帶到已選好方案的 Build Your Price；報價器從價格區最底下移到方案卡正下方，選擇會跟著 lead 一起送出（Sony 核准：先看到價格，再留資料）。
- 2026-12-23：每頁靜態 HTML 都帶完整正文（build 時用真正的 React 頁面產生），不跑 JavaScript 的 AI 爬蟲也讀得到；原本 16 頁都是 0 字。上線檢查加「爬蟲讀得到正文」，讀不到就是紅燈。（Sony 要求自己公司網站不能漏）
- 2026-12-14：首頁 hero 改用 Hero工廠 H07 重做，依裝置調整大小。
- 2026-12-11：header logo 桌面 64px / 手機 44px，12px 說明文字提高到 14px。
- 2026-12-10：SEO：首頁與 6 個產業頁用關鍵字開頭的 meta，首頁 H1 改為「Website Facelift」。
- 2026-12-10：加入 IndexNow key 檔與 `npm run indexnow` 部署後通知腳本。
- 2026-12-10：自動預覽：lead → 首頁概念 → QC → 自動 email；預覽檢視器只顯示「Concept style」列、2 天倒數、Choose This One。
- 2026-12-09：新增 $99 Website Quick Fix（修任何平台上的既有網站）。
- 2026-12-06：首頁價格區加 Build Your Price 配置器，一次性總額與每年 Care Plan 分開顯示。
- 2026-11-27：SwiftSite 設定費 $99 → $199（新的 Stripe price）。
- 2026-11-27：預覽申請 lead 加 Google Ads 轉換與 ChatGPT Ads pixel。
- 2026-11-26：管理端新增 Pushover 手機推播。
- 2026-11-25：Worker 把 www 轉址到裸網域；Cloudflare Worker 設定加入，SPA fallback 移到 `netlify.toml`（不放 `public/_redirects`，因為 Cloudflare Workers 判成無限迴圈）。
- 2026-11-23：預覽存取規則：72 小時未回覆、回覆後 7 天、重開 48 小時、付款後開到上線。
- 2026-11-23：客戶流程加入 SwiftSite 品牌：預覽時付款結帳、上線後 2 輪修改。
- 2026-11-19：Terms & Privacy 改寫為符合現行政策，移除「Operated by Bluluma Design」。
- 2026-11-19：夥伴方案：Build Partner（30% 折扣）與 White-label System（$2,500 + $99/月）；託管不對 Build Partners 打折。
- 2026-11-19：新增 `llms.txt`，所有頁面 title / meta 以 facelift 為主。
- 2026-11-19：品牌更新：Before→After 視覺語言、paper / ink / violet / highlighter 色票、Archivo 標題。

## 2026-12-25 Preview 改由月費 Claude 做（n8n 叫醒），API 只當備援
- 決定：客人下單 → preview-desk 收資料 → n8n 叫醒 Claude 任務 → A+B 兩版 → 自動寄出。目前只接 app_config `desk_emails` 裡的測試信箱，真客人照舊。
- 原因：API 版一店約 US$2–3、45–75 分鐘，Sony 覺得太貴太慢；目標 15–25 分鐘。之後要用 API 一定先報價再問。
- 試跑（Henry Strobel 小提琴店，在對話裡手動做）：下單到收信 13 分 45 秒；當中「叫醒」還沒測。
- 試跑抓到：頁面用了客人網站上沒有的引言 → `page` 現在會自動退回原站找不到的引言；抓資料漏了主標題連結的頁面 → scrape.ts 已補。
- 其他：OpenAI 照片 key 每月上限 US$10 → US$30（Sony 12/25 同意）。
- 誰決定：Sony（「yes」）。退回舊版：auto-preview 釘回 9eb2b1f485316f9da71e4b2d40456c59bd3541dc。

## 早期（日期不明）
- 首頁與 /portfolio 的作品展示改用只讀的 CMS 目錄，保留其他區塊與共用素材（roadmap.md，已完成，沒有日期）。
- 不改寫已推送的 git 歷史（AGENTS.md，沒有日期）。
