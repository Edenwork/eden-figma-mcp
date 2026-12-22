# 接手進度｜2026-12-22

**目前階段：v0.1.0 已完成驗收並推送 GitHub；v0.2.0 開發分支已建立，Card 規格與契約草稿完成，尚未接入 MCP 或 Figma 外掛。**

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

1. 先讀 [V0.2.0.md](V0.2.0.md) 的第一版受限 Card 工具規格，並檢查 [src/shared/card.ts](src/shared/card.ts) 的 Zod 草稿。這兩份是本輪新增的草稿。
2. 把 request_card 接入共享 request/response 契約、MCP Server 及 CanvasSession。沿用跨工具 operationId 去重與單一待確認規則，不能讓網路端代替外掛確認。
3. 實作建立可編輯 Frame、Rectangle、Text、Button Frame，處理 Fixed、Fill、Hug。字型載入須在寫入前完成；非同步等待後再確認工作階段、頁面、選取、修訂來源及目標空間仍一致。
4. 支援已建立 Card 的修訂副本、回讀實際結果及失敗清理，保留原稿。新增外掛 UI 預覽、錯誤與量測展示。
5. 新增測試，重跑 v0.1.0 既有 4 項自動測試，依 V0.2.0.md 的 C001–C006 進行真實 Figma Desktop 驗收。尚無 v0.2.0 實機證據。

目前卡在第 2 步之前；為讓 v0.1.0 原有工具保持可用，尚未註冊 request_card，未修改既有 main/bridge/UI/CanvasSession。package.json 仍為 0.1.0；版本更新及配對相容性策略須在接通工具時一併處理。

### 本輪建議 Commit

- docs(spec): 定義 v0.2.0 Card 建立與修訂驗收範圍
- feat(protocol): 新增 Card 結構及排版契約草稿
- docs(handoff): 記錄 v0.1.0 標籤與 v0.2.0 接手進度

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

未修改全域 MCP 設定、未發布外掛、未使用真實設計資料。已取得 Figma 核發 ID，保存在 Git 排除的 plugin-id.txt 及原始開發外掛資料夾。本輪草稿與交接檔屬於 feat/v0.2.0 開發分支，尚未合併 main 或標記 v0.2.0。

詳細驗證方式及 T001–T012 的最終證據見 [開發筆記](DEV_NOTES.md)。T012 的遺失回應是驗收助手刻意捨棄回應的模擬情境，實際副本建立、重送及回讀均在 Figma Desktop 驗證。正式 Codex CLI 與驗收助手均已結束，使用下一次工作階段需重新配對。
