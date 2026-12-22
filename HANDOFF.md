# 接手進度｜2026-12-22

**目前階段：v0.1.0 開發與驗收完成。T001–T012 全數通過，尚未發布。**

## 已完成

- [x] 解壓並閱讀十份規格文件，確認工作目錄原先僅含 ZIP，尚無 Git repository。
- [x] 盤點 Mac、Node、npm、Codex CLI、Figma Desktop 安裝版本。
- [x] 建立嚴格 TypeScript、鎖版依賴、共享契約、MCP stdio server 與配對助手。
- [x] 建立外掛 UI/main、雙向通訊、單一 Frame 摘要、預覽確認、複製、回讀、去重與失敗處理。
- [x] 執行 npm ci、型別檢查、建置、MCP SDK/WebSocket 模擬及畫布替身測試。
- [x] 新增 README 建置、設定、啟動、移除方式及 MCP 設定範例。

## 實機驗收

- [x] 取得 Figma 核發的真實 ID，填寫 plugin-id.txt，建置並透過 install-plugin.mjs 更新已登錄外掛資料夾。首次載入回報 IP 字面網域無效，已改 localhost 並重建、重新安裝；使用者已重新載入並完成 WebSocket 配對。首次畫布讀取逾時，修正握手後，實際收到無選取拒絕回應。
- [x] 以一次性專案設定啟動真實 Codex CLI，工具核可後 get_status 取得實際結果，T001 通過。
- [x] 依 TEST_PLAN.md 建立虛構測試頁、手動配對並實際執行 T002–T012。T002–T008、T010、T011 通過。T009 斷線重連後舊操作 unknown、新選取回讀成功；T012 真實副本 applied、同 ID 重送兩次均回傳同一副本的證據。
- [x] 使用者最終確認畫布只有三個 Frame（原稿、第一份已移開副本、T012 新副本），完成 T009/T012 的目視數量核對。
- [x] 最終 npm run typecheck、npm test（包含 build）重測通過，自動測試 4/4。

## 下一個工作

- [ ] 使用者依下列分類自行初始化 Git 並提交 v0.1.0。
- [ ] 提交完成後，依 ROADMAP.md 開始規劃 v0.2.0，涵蓋可編輯 Card、文字、矩形及 Hug、Fill、Fixed 排版。

### 建議 Git Commit 分類

- docs(spec): 建立 v0.1.0 產品規格與驗收計畫
- chore(project): 初始化 TypeScript 專案與鎖定依賴
- feat(protocol): 建立 MCP 與外掛通訊契約
- feat(server): 實作本機 MCP Server、配對與通訊橋接
- feat(plugin): 實作 Figma 外掛預覽與垂直排版副本
- build(plugin): 建立外掛建置及開發安裝流程
- test(integration): 新增 MCP、畫布替身與實機驗收測試
- docs(handoff): 更新 v0.1.0 安裝與最終驗收紀錄

## 變更與阻礙

尚無 Git repository，因此無 diff 或分支。所有新增檔留給使用者自行提交。未修改全域 MCP 設定、未發布外掛、未使用真實設計資料。已取得 Figma 核發 ID，保存在 Git 排除的 plugin-id.txt 及原始開發外掛資料夾。

詳細驗證方式及 T001–T012 的最終證據見 [開發筆記](DEV_NOTES.md)。T012 的遺失回應是驗收助手刻意捨棄回應的模擬情境，實際副本建立、重送及回讀均在 Figma Desktop 驗證。正式 Codex CLI 與驗收助手均已結束，使用下一次工作階段需重新配對。
