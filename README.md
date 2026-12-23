# Eden Figma MCP · 開發交接包

2026-12-23　｜　v0.3.0 開發中，既有 Frame 命名與巢狀 Auto Layout

v0.1.0 已通過 12 項實機驗收與 4 項自動測試。實機包含真實 Codex CLI 的 MCP 工具呼叫、Figma Desktop 操作及回讀；完整證據見 [DEV_NOTES.md](DEV_NOTES.md)。

## 在 Mac 開始

1. 將解壓後的 `eden-figma-mcp` 移到固定位置。在 Mac 的 Codex 選擇本機專案，開啟直接含有 AGENTS.md 的那層資料夾。
2. 貼上下方指令。第一次開發不用提供金鑰、公司設計檔或 Design Token JSON。
3. 等 Codex 完成建置，再用 Figma Desktop 載入開發外掛，依 [測試計畫](TEST_PLAN.md) 建立測試畫面。這份 ZIP 不能直接匯入 Figma。

## 第一則 Codex 指令

> 請讀取 AGENTS.md、HANDOFF.md 和其餘規格文件，直接開始實作 Eden Figma MCP v0.1.0。先檢查 Mac 本機環境與現有檔案，完成 TypeScript MCP Server、Figma 開發外掛、配對、讀取選取範圍、預覽、複製並套用垂直 Auto Layout、回讀驗證。先用模擬外掛測試雙向通訊，再準備 Figma Desktop 實測。補上可重現的建置、註冊、啟動與移除步驟，列出需要我操作的最少步驟。請區分模擬與實機結果，更新 HANDOFF.md、DEV_NOTES.md、CHANGELOG.md，附上建議的 Git Commit 文案，保留變更給我自行提交。

## 外掛連線後的第一則測試指令

> 讀取我選取的 Frame，告訴我尺寸、背景和直接子層數。保留原稿，在右邊複製一份，命名為 Eden MCP Test，改成垂直 Auto Layout。先顯示修改預覽，等我在外掛確認後再執行，最後回報實際量測結果。

## 文件索引

| 用途 | 文件 |
|---|---|
| 新對話接手 | [進度](HANDOFF.md) · [協作規則](AGENTS.md) |
| 確認範圍 | [需求](PRD.md) · [版本規劃](ROADMAP.md) |
| 寫程式 | [架構](ARCHITECTURE.md) · [工具契約](MCP_TOOLS.md) |
| 驗收與維護 | [驗收](TEST_PLAN.md) · [開發筆記](DEV_NOTES.md) · [異動](CHANGELOG.md) |

後續對話只要輸入「讀取 HANDOFF.md，接續第一個尚未完成的工作，並更新驗證紀錄」。

## 本機建置

本機使用 Node 20、npm 10，已鎖定 SDK、Figma 型別及建置套件版本。先從專案根目錄執行：

```sh
npm ci
npm run typecheck
npm run build
npm test
```

測試需要本機回環 socket 權限及空閒的 38471 port。不要同時啟動 Codex MCP 與自動整合測試。建置輸出為 `dist/server/index.js`、`dist/server/pair.js`、`dist/plugin/main.js`、`dist/plugin/ui.html`、`dist/plugin/manifest.json`。未配置外掛 ID 時 manifest 仍待補齊。

### 註冊本機 MCP

1. 參考 [mcp.config.example.toml](mcp.config.example.toml)，合併至本專案的 `.codex/config.toml`。如路徑有異，將 command 與 args 改為 Node 與入口的絕對路徑。
2. 若只想測試一次 CLI 工作階段，可在專案根目錄啟動：

   ```sh
   codex -c 'mcp_servers.eden_figma.command="/opt/homebrew/opt/node@20/bin/node"' -c 'mcp_servers.eden_figma.args=["/Users/edenchen/Projects/eden-figma-mcp/dist/server/index.js"]'
   ```

3. 重新開啟本機 Codex 工作階段並信任本專案。呼叫 `get_status`，預期 listener=true、paired=false。若啟動失敗，檢查 port 是否已使用及工作階段是否允許本機網路。勿另開第二份 Node server。
4. 已透過互動 Codex CLI 實際取得 get_status 結果。若 CLI 要求核可，選擇本次 Allow；成功回傳 listener=true、paired=false。

### 建立並載入 Figma 開發外掛

1. 開啟 Figma Desktop，在空白 Design 檔案中選 Plugins → Development → New plugin。
2. 依 Figma 畫面選擇具有 UI 的開發外掛，選任一臨時資料夾建立，打開核發的 manifest.json。
3. 將該 manifest 的數字 `id` 單獨填入本專案根目錄 `plugin-id.txt`（一行，勿提交）。執行 `npm run build`。
4. Plugins → Development → Import plugin from manifest，選本專案的 `dist/plugin/manifest.json`。若 Figma 已登錄該 ID，也可沿用下方的開發安裝流程。已實測更新後的外掛及 localhost WebSocket 連線。
5. 開啟外掛，顯示「尚未配對」。在已啟動 MCP 的同一台 Mac 終端機執行 `npm run pair`，將顯示的八位數碼直接貼到外掛。請勿貼到 Codex 對話或截圖。配對碼有效 120 秒，五次錯誤後等待下一組；配對成功、斷線或重啟將撤銷舊碼。
6. 完成配對後兩端顯示已連線，並依 [TEST_PLAN.md](TEST_PLAN.md) 建立 Source。

### 進行第一次畫布驗收

先在 Codex 呼叫 get_selection，確認回傳 320 × 160、白底及兩個直接子層。使用回傳的 selectionRef 與新的 operationId 呼叫 request_vertical_copy。外掛顯示預覽，確認零新增後再按「確認建立副本」。呼叫 get_operation 查詢同一 operationId，並手動檢查畫布與 Figma 右側面板。若連線中斷或回應遺失，先查畫布與操作狀態，勿自動重送。完整案例及預期結果見 TEST_PLAN.md。

### 移除

關閉 Figma 外掛及相關 Codex 工作階段。從 Figma Development 選單移除本專案開發外掛；從專案 `.codex/config.toml` 移除 `[mcp_servers.eden_figma]` 區塊。一次性 CLI 設定於工作階段結束即失效。若不再需要建置產物，可自行移除 dist、node_modules 與 plugin-id.txt。

參考：[Codex MCP](https://developers.openai.com/codex/mcp/) · [Figma manifest](https://developers.figma.com/docs/plugins/manifest/) · [Figma 網路權限](https://developers.figma.com/docs/plugins/making-network-requests/)

### 已在 Figma 建立開發外掛時

若已登錄外掛並保留 Figma 生成的資料夾，可將建置產物安裝到該資料夾，沿用已核發的 ID。原始 manifest 會保存為 manifest.figma-template.json。請先填入 plugin-id.txt，再執行：

```sh
npm run build
npm run plugin:install -- "Eden Figma MCP"
```

於 Figma 關閉並重新開啟 Development 外掛即可載入更新。若選單尚未刷新，可選原本登錄名稱；若 Figma 要求重新登錄，請選該資料夾內更新後的 manifest.json。

### 本機 SDK 實機驗收助手

在沒有啟用 Codex MCP 的情況下，可用以下指令暫時由 MCP SDK 啟動 stdio server 並列出工具：

```sh
npm run test:live
```

從另一個 Mac 終端機執行 npm run pair，將顯示的八位數碼貼入外掛。驗收助手支援 status、selection、preview、preview-lost、organize、card x y、revision x y、repeat、operation、auth 及 quit。Card 範例與驗收方式見 [V0.2.0.md](V0.2.0.md)。0.3.0 Server 與外掛必須同步更新。既有 Frame 整理驗收流程見 [V0.3.0.md](V0.3.0.md)，先執行 selection，取得 selectionRef 後執行 organize，在外掛核准再以 operation 確認回讀。實際使用 Codex 之前請先輸入 quit，釋放 38471 port。此助手的結果用於 SDK 與 Figma 實機通訊驗收，Codex 工作階段的 T001 另行驗證。
