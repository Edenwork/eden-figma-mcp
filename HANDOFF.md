# 接手進度｜2026-12-23

**目前階段：v0.3.0 第二階段已完成真實 Stitch 匯入區塊命名與原稿保留驗收，16/16 非監聽測試通過；群組及非等距的獨立實機案例待續。**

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

## Git 狀態

- [x] 使用者已將整個 v0.1.0 提交至個人 Private GitHub Repo（Edenwork/eden-figma-mcp），main 與 origin/main 均指向 `ae3d43d`。
- [x] 使用者選擇保留既有 commit 歷史。已建立並成功推送 annotated tag `v0.1.0`。
- [x] 已建立 `feat/v0.2.0` 開發分支；本輪交接以該分支保存。

## v0.2.0 接手順序

- [x] 從乾淨 main 切換至既有 origin/feat/v0.2.0，建立本機追蹤分支，安裝鎖定依賴。
- [x] 接入 request_card、get_operation Card 回讀、跨工具去重、單一待確認、0.2.0 兩端配對。
- [x] 建立可編輯 Card、字型非同步載入後重新核對、修訂副本、預覽與實際量測、失敗清理。
- [x] 自動測試 7/7（既有四項回歸、三項 Card 畫布替身測試），更新實機驗收助手。
- [x] 取得本機 Figma 核發 ID，寫入 Git 排除的 plugin-id.txt。已更新 Development plugin 資料夾 Eden Figma MCP，並核對 manifest、main、UI 與原 manifest 備份。
- [x] SDK 實機助手成功配對。首次 Card 確已建立但回讀逾時，修正 native 字型物件與 JSON IPC 邊界，重新建置安裝後實際建立及修訂回讀無差異。
- [x] C002–C006 核心畫布案例通過；三張虛構 Card（含第一次的測試樣本）數量一致，同 ID 去重、取消、改選、逾期、斷線重連及初始目標占用均實測。預覽後移入阻擋物的變體另由替身驗證。
- [x] C001 正式互動式 Codex CLI 列出五個工具並實際呼叫 get_status，回傳 listener=true、paired=true、pluginVersion=0.2.0。
- [x] 依使用者授權將本輪變更拆為四筆本機 Conventional Commits。
- [x] 依使用者授權將 IPC 回讀修正、本機外掛排除規則及實機驗收紀錄拆為三筆本機 Conventional Commits。
- [x] 依使用者授權建立本機 annotated tag v0.2.0（指向已驗收的 b6ae85b）。
- [x] 在本專案建立 .codex/config.toml，使用本機 Node 及 server 絕對路徑；以本機 Git 排除規則保護設定檔。Codex mcp get 已確認 stdio 啟用。
- [x] 自然語言 MVP 測試：直接啟動本專案設定的 Codex CLI，建立 Atlas Mini（360 × 355）與修訂 Atlas Mini Pro（420 × 358），兩張均實際回讀成功；原稿不變、differences=[]。
- [x] 依使用者授權將自然語言 MVP 驗收及交接文件另行提交本機 Git。
- [x] v0.2.0 自然語言 MVP 已完成，開始 v0.3.0 第一階段。由使用者決定合併或推送 v0.2.0。

## v0.3.0 開發與驗收

- [x] 建立本機 codex/v0.3.0 分支，保留前兩版標籤及既有工具。
- [x] 定義 [V0.3.0.md](V0.3.0.md) 限定範圍、命名推導、巢狀排版規則及 N001–N006。
- [x] 完成第六個工具 request_organize_copy、外掛預覽、核准、複製、量測、深層來源驗證、字型載入與失敗清理。
- [x] npm run typecheck、npm test 11/11，前兩版既有七項自動測試回歸通過。已安裝本機 0.3.0 外掛。
- [x] 透過本機 Figma 實機驗證既有 Card 保留排版、文字及樣式；兩張虛構 Card 的普通父 Frame 轉換為一個 Horizontal、兩個 Vertical Auto Layout，共 13 節點，原稿不變、differences=[]。
- [x] 目前 Codex 專案對話已直接載入六個工具，成功配對 0.3.0；智慧命名 Frame 2 → Vertical Stack、保留五個既有 Auto Layout，與同 ID 去重均實測通過。
- [x] 使用者將最新整理副本的父 Frame 高度 358 → 400，第一張 Fixed Card 維持 355，第二張 Fill Card 變為 400；get_operation 正確偵測手動異動，來源保持不變。
- [x] 實機改選失效、取消、同 ID 去重、子 Frame 越界拒絕；逾期、斷線、預覽後占用、字型失敗與清理仍只完成替身測試。
- [x] 依使用者授權將 v0.3.0 第一階段規格、契約、外掛、測試及交接文件拆為五筆本機 Conventional Commits。
- [x] 第二階段擴充普通 Group 轉 Frame、保留複雜群組、置中/末端對齊、非等距透明間隔，以及匯入預設命名。完成三項新增畫布替身測試。
- [x] 型別檢查、建置、13/13 非監聽自動測試通過；新版外掛已安裝。
- [x] 使用者將真實 Stitch PNG 與匯入稿放在 Page 4。首頁及獨立子區塊均超出舊 24 節點／五層限制，未建立任何副本。
- [x] 擴充至 96 來源節點／12 層，支援常見向量、橢圓、線段的保留；型別檢查、建置與 14/14 非監聽測試通過，外掛已更新。
- [x] 重新啟動後實機分析回傳通用 VERIFY_FAILED；加入節點屬性診斷並確認真實匯入 Vector 的 vectorPaths 讀取失敗，改用 vectorNetwork，本機 8/8 整理測試通過。
- [x] vectorNetwork 同樣不可讀，新增本機 PNG 快照備援及前後視覺驗證。16/16 非監聽測試通過。
- [x] 真實 Stitch 區塊預覽及核准回讀成功，23 節點、15 項命名，保留 12 個既有 Auto Layout，原稿不變、無差異。
- [x] 依使用者授權拆分第二階段功能修正、測試與實機驗收紀錄，共四筆本機 Conventional Commits。
- [ ] **下一個動作：待額度恢復後，以含普通群組與非等距排列的獨立匯入測試副本完成 S001–S002 實機，並在 listener 釋放後重跑完整 WebSocket 整合測試。**


### v0.3.0 第二階段 Commit

- feat(protocol): 擴充 Stitch 整理契約與受限通訊容量
  - src/shared/organize.ts、src/server/bridge.ts
- feat(plugin): 支援群組、不規則排版與匯入向量備援
  - src/plugin/{organize,canvas,main,ui}.ts
- test(organize): 增加 Stitch 匯入與向量視覺比對測試
  - tests/{organize,plugin-ipc}.test.mjs
- docs(handoff): 記錄 v0.3.0 第二階段實機結果與待測項目
  - CHANGELOG.md、DEV_NOTES.md、HANDOFF.md、MCP_TOOLS.md、V0.3.0.md

### v0.3.0 第一階段 Commit

- docs(spec): 定義既有 Frame 智慧命名與巢狀排版驗收範圍
  - AGENTS.md、V0.3.0.md
- feat(protocol): 新增整理副本工具並更新 0.3.0 雙端配對版本
  - src/shared/{organize,protocol}.ts、src/server/index.ts、package.json、package-lock.json
- feat(plugin): 實作保守命名、巢狀排版及安全整理副本
  - src/plugin/{organize,canvas,main,ui}.ts
- test(organize): 新增整理副本及前兩版回歸測試
  - tests/{organize,integration,plugin-ipc}.test.mjs、scripts/live-test.mjs
- docs(handoff): 更新 v0.3.0 實機驗收與交接紀錄
  - HANDOFF.md、DEV_NOTES.md、CHANGELOG.md、MCP_TOOLS.md、README.md

### v0.2.0 Commit

- feat(protocol): 接通 Card 工具契約並更新雙端配對版本
  - src/shared/{protocol,card}.ts、src/server/{index,bridge}.ts、package.json、package-lock.json
- feat(plugin): 實作 Card 預覽、建立與修訂副本及實際量測
  - src/plugin/{card,canvas,main,ui}.ts
- test(card): 增加 Card 畫布替身、MCP 整合與 IPC 回歸驗證
  - tests/{card,integration,plugin-ipc}.test.mjs、scripts/live-test.mjs
- docs(handoff): 更新 v0.2.0 操作指南與驗收交接
  - README.md、MCP_TOOLS.md、V0.2.0.md、HANDOFF.md、CHANGELOG.md、DEV_NOTES.md

### 本次實機驗收後 Commit

- fix(plugin): 修正 Card 量測回讀的 IPC 序列化並驗證契約
  - src/plugin/{card,main}.ts、tests/card.test.mjs
- chore(plugin): 排除本機 Figma 開發外掛資料夾
  - .gitignore
- docs(handoff): 記錄 v0.2.0 Card 實機驗收結果
  - README.md、V0.2.0.md、HANDOFF.md、CHANGELOG.md、DEV_NOTES.md

## 另一台電腦接手

先在可存取私人 GitHub Repo 的環境 clone 開發分支：

```sh
git clone --branch feat/v0.2.0 https://github.com/Edenwork/eden-figma-mcp.git
cd eden-figma-mcp
npm ci
npm run typecheck
npm run build
```

依 README.md 在該電腦設定 Figma 開發外掛 ID 及 Codex MCP 入口絕對路徑。原電腦的 plugin-id.txt 和已登錄開發外掛資料夾均由 Git 排除。請在新對話讀取本檔及 V0.2.0.md 後接續實作，不需重新驗收已標記的 v0.1.0 基線。

## 變更與阻礙

未修改全域 MCP 設定、未發布外掛、未使用真實設計資料。原電腦曾取得 Figma 核發 ID 並存放於 Git 排除檔案。目前 clone 已配置本機核發 ID 與開發外掛資料夾（皆排除於 Git）。先前 Card 實作已拆四筆 commit，最新 IPC 修正、外掛排除規則與實機驗收文件已另拆三筆本機 commit。分支及 v0.2.0 本機標籤尚未推送，未合併 main。v0.2.0 實機助手、MVP CLI 已結束。v0.3.0 目前 Codex 專案對話直接配對；下一工作階段需重新配對。

詳細驗證方式及 T001–T012 的最終證據見 [開發筆記](DEV_NOTES.md)。T012 的遺失回應是驗收助手刻意捨棄回應的模擬情境，實際副本建立、重送及回讀均在 Figma Desktop 驗證。正式 Codex CLI 與驗收助手均已結束，使用下一次工作階段需重新配對。
