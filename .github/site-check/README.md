# 每次 deploy 自動檢查

- `check.mjs`：檢查程式（不用 AI）。紅 = 擋住上線；黃 = 該修但不擋。
- `config.json`：網域；`ignore` 放刻意保留的項目，每條都要寫 `why`。
- 流程在 `.github/workflows/site-check.yml`，結果寫進 HQ（`pcc_deploy_checks`）。
- 沒有紅燈才會把 main 推到 `release` 分支，Cloudflare 只從 `release` 上線。有紅燈時正式網站維持上一版，修好再 push 就會自動上線。
- 直接放行要 Sony 點頭：Actions → site-check → Run workflow 勾 force，或 `git push origin main:release --force`。
- 規則只能變嚴，不准為了過關放寬。每修好一種新 bug，就加一條檢查。

本機跑：先 `npm run build`、`npx wrangler dev`，再 `node .github/site-check/check.mjs http://127.0.0.1:8787`
