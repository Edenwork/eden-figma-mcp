# 開發與測試筆記

以下為常見問題的排查方式；實際執行紀錄見後段。

| 現象 | 優先檢查 |
|---|---|
| Codex 看不到工具 | 確認本機模式、設定作用範圍、入口絕對路徑、建置輸出與 stdio 日誌 |
| 外掛連線失敗 | 呼叫 get_status，再檢查連接埠、manifest、CSP 和外掛 console |
| 畫面看來相同但驗收失敗 | 檢查 layoutMode、間距及子層座標，確認回讀實際節點 |
| 回應遺失 | 先查 operationId 並檢查畫布，不重送寫入 |

## 每次測試追加一筆

- 日期、分支／版本、macOS、Figma、Codex、Node 版本
- 層級（單元、模擬整合、實機）與案例 ID
- 前置條件、命令或手動步驟
- 預期結果、實際觀察、證據位置
- 狀態（通過、失敗、受阻、未測）
- 根因、修正、重測結果、下一步

配對碼、真實檔名及公司畫面不放進紀錄。

## 2026-12-22 · v0.1.0 本機開發

環境 macOS 15.7.7 (24G720)、arm64、Node 20.20.2、npm 10.8.2、pnpm 11.25.0、Codex CLI 0.146.1、Figma Desktop 安裝版本 126.12.8、Git 2.39.5。專案初始無 .git。

| 命令／層級 | 實際結果 | 狀態 |
|---|---|---|
| npm install | 103 套件、產生 package-lock.json | 通過 |
| npm ci --cache /tmp/eden-figma-npm-cache --offline --no-audit --no-fund | 乾淨重裝 103 套件 | 通過 |
| npm run typecheck | TypeScript 嚴格型別檢查 | 通過 |
| npm run build | Node server、pair helper、plugin main／UI、未填 ID manifest | 通過（建置） |
| npm test（沙箱內） | 本機 listen EPERM | 受阻 |
| npm test（授權本機回環網路） | MCP SDK stdio、真實 loopback WebSocket 與畫布替身 | 通過（3/3，0 失敗），見 tests/ |
| Figma Desktop T001–T012 | 尚未建立 Figma 開發外掛 ID、未實際載入及配對 | 未驗證 |

開發期間第一次整合測試配對助手讀取不到配對檔，因 SDK 子程序環境可能與一般終端 TMPDIR 不一致。改用固定 /tmp 路徑、UID 專屬檔名與 0600 權限，重測通過。初次 npm registry 查詢受限於 DNS，授權網路後安裝成功。

模擬涵蓋四工具列舉、未配對請求、錯誤配對、有效配對、摘要、預覽狀態、查詢、模擬遺失回應後 5 秒逾時並查回已套用狀態、拒絕未宣告核准欄位、斷線，以及 CanvasSession 替身的確認、回讀、去重、原稿比對、取消、逾期、改選、來源異動和目標占用。替身無法再現 Figma 排版引擎、manifest/CSP、實際圖層屬性、視覺結果或真實 Codex 工作階段。T012 遺失成功回應的實機行為仍未驗證。

下一步依 README 取得開發外掛 ID、在專案 Codex 工作階段啟用 MCP、執行 T001–T012。請使用虛構 Source，避免記錄配對碼。

## 2026-12-22 · Figma 開發外掛安裝與配對

- 找到使用者建立的開發外掛資料夾，取得 Figma 核發的 ID，寫入排除 Git 的 plugin-id.txt。
- npm run typecheck、npm run build 通過；node scripts/install-plugin.mjs 已成功更新登錄 manifest，原始 manifest 保留備份。
- npm run test:live（本機回環網路授權）已實際透過 SDK stdio 啟動，工具列舉四個，listener=true、paired=false。Figma UI 尚待使用者操作。
- T001 的 Codex 工作階段仍待測。實際外掛載入、CSP、配對及畫布驗收待記錄。

## 2026-12-22 · Manifest 實機載入修正

Figma Desktop 實際回報 devAllowedDomains 中 ws://127.0.0.1:38471 為無效 URL。調整 manifest 及外掛 endpoint 為 ws://localhost:38471，Server 仍綁定 IPv4 回環位址，Host 明確允許 localhost:38471 與 127.0.0.1:38471。npm run typecheck、npm run build、npm run plugin:install 及 npm test（3/3）重測通過；SDK 實機助手已重啟。Figma manifest 重新載入與 CSP 仍待實機確認。

## 2026-12-22 · 真實 Figma 配對與首次畫布訊息

- 修正 localhost 後，使用者於 Figma Desktop 顯示已連線；SDK 驗收助手 get_status 實際回傳 listener=true、paired=true、pluginVersion=0.1.0。確認 manifest 載入與本機 WebSocket 配對成功。
- 首次 get_selection 逾時（TIMEOUT）。針對 Figma iframe 訊息來源與受限 JavaScript sandbox，停用 Zod 動態 validator、允許 Figma host 的 parent/top/null 來源，並新增畫布握手狀態；已重新建置與安裝。
- 新增 IPC 測試，在停用動態程式碼的 VM 中執行建置後 main，驗證握手與無選取回應，1/1 通過。
- 使用者重新配對後，get_status 再次回傳 paired=true，get_selection 回傳 INVALID_SELECTION 與「請單選一個 Frame。」。這是實際 Figma Desktop ↔ SDK MCP 讀取通道的回應，無選取拒絕情境已驗證。T002 的來源摘要與 T003 的多選、矩形、有效 Frame 尚待實機測試。

## 2026-12-22 · 真實 Figma Auto Layout 副本

- 使用者建立虛構 Source Frame。實際 get_selection 回傳 320 × 160、#FFFFFF、opacity=1、兩個直接子層。T004 通過。
- 初次預覽因子層幾何不符回傳 UNSUPPORTED_LAYOUT，使用者調整後重新選取。
- request_vertical_copy 實際回傳 pending，預覽尺寸 320 × 160、間距及內距 16。確認前 get_operation 兩次回傳 pending；等待使用者在外掛按確認。
- 確認後 get_operation 實際回傳 applied，副本名稱 Eden MCP Test、320 × 160、VERTICAL、四邊內距 16、間距 16、兩個子層。子層位置 (16,16)、(16,88)，尺寸均 288 × 56，sourceUnchanged=true、differences=[]。下次 get_selection 仍回傳 Source。
- 本次具備 T002/T004 的配對與摘要證據、T005–T008 的 API 回讀證據；畫布新增數量、實際 Figma 右側面板及圖層 ID/名稱的使用者目視核對仍待記錄。
- 後續另一個預覽回傳 STALE_SELECTION，尚未驗證目標占用案例。T001、T003 完整選取組合、T009–T012 仍待實機驗收。操作及節點識別碼未寫入文件。

- 使用者回覆完成目視核對：畫布只有一份新增副本，右側面板的 Auto Layout 設定正確。T005–T008 依 API 回讀與使用者確認列為通過。T002 連線與來源摘要已確認。
- 嘗試進行目標已占用的下一輪讀取時，工具權限核可遭使用者拒絕，未執行該命令；保留其餘測試為待測。

## 2026-12-22 · 目標已占用（T011 子案例）

使用者保留原稿與已建立的副本，重新單選 Source。實際 get_selection 成功（320 × 160、兩個子層），以新的 operationId 提出 preview。真實 Figma 外掛回傳 TARGET_OCCUPIED、右側目標區域已被占用。確認目標占用時拒絕新預覽，未進入核准或寫入階段。

## 2026-12-22 · 取消操作（T011 子案例）

使用者向下移動既有副本 200 px 並單選 Source；新的 request_vertical_copy 實際回傳 pending。使用者按下取消後，get_operation 回傳 cancelled，未回傳副本。取消狀態的真實 Figma 通訊已驗證。尚待其他 T011 子案例及完整畫布核對。

## 2026-12-22 · 預覽逾期（T011 子案例）

真實 Figma 外掛的新預覽回傳 pending，等待超過 120 秒，get_operation 回傳 expired、TIMEOUT、預覽已逾期，無副本回傳。逾期保護通過。

## 2026-12-22 · 多選防護（T003 子案例）

使用者確認同時選取 Source 與 Eden MCP Test；SDK 真實 get_selection 回傳 INVALID_SELECTION。多選拒絕已驗證，等待選取單一矩形與回讀 Source 完成 T003。

另外透過 codex -c 專案限定的 MCP 設定覆寫執行 mcp get eden_figma，CLI 實際顯示 enabled: true、transport: stdio 及正確入口。T001 SDK 工具列舉已有實測，Codex 實際工具呼叫仍待驗證。
- 使用者以截圖確認單獨選取 Source 內 Rectangle 1；真實 get_selection 回傳 INVALID_SELECTION。單選矩形拒絕已驗證。
- 重新單選 Source 後，真實 get_selection 成功，T003 四種選取情境通過。

## 2026-12-22 · 改選保護（T011 子案例）

新 preview 回傳 pending；使用者改選另一個 Frame，get_operation 回傳 cancelled / STALE_SELECTION（來源或選取已變更），沒有副本回傳。改選保護通過。

## 2026-12-22 · 來源異動保護（T011 子案例）

新預覽處於 pending，使用者保持 Source 選取並以 Figma Scale 工具縮放 Frame 與子層。實際 get_operation 回傳 cancelled / STALE_SELECTION；get_selection 顯示 Source 為 358 × 179、兩個直接子層，證實來源已異動。請使用者復原至原測試尺寸。T011 五種保護情境均已實測。

## 2026-12-22 · 斷線重連（T009）

Source 復原為 320 × 160，送出預覽 pending。使用者關閉並重開真實 Figma 外掛、重新配對。舊 operationId 查詢 unknown，新工作階段選取識別重新起始，且可讀取 Source。舊預覽未重送寫入，畫布數量待使用者目視核對。

## 2026-12-22 · Codex CLI 正式工具驗收（T001）

- 一次性 CLI 設定已確認自製 MCP 使用 stdio、入口正確。
- Codex CLI 透過現有 ChatGPT 登入啟動，預設模型與 gpt-5.4 回傳 model_not_found。依本機模型目錄選擇 gpt-5.6-luna 後成功啟動模型。
- CLI JSON 事件顯示真實 mcp_tool_call，server=eden_figma、tool=get_status、arguments={}；工具呼叫核可取消（user cancelled MCP tool call），未取得結果，因此 T001 未通過完整驗收。未改全域設定。

## 2026-12-22 · 配對與越權防護（T010）

以新版 SDK 實機驗收助手在實際本機橋接 Server 尚未配對時送出 auth 測試。get_selection 回傳 UNPAIRED；兩次真實 WebSocket 連線分別送出未配對讀取、固定不可能配對的碼，均 closeCode=1008、receivedMessages=0；越權 approve 參數回傳 unauthorizedParameterRejected=true；最終 paired=false。T010 通過。未接觸真實設計資料。

重新執行 npm test 最終結果 4/4 通過（含 Figma main IPC VM 測試），實際 Figma 驗收另記。

## 2026-12-22 · T012 首輪

重新配對後，SDK 助手以 preview-lost 刻意不使用首次請求的回應，get_operation 查到 pending；以同 operationId 與 selectionRef 重送仍為同一筆 pending。等待使用者確認期間已逾期，查詢 expired / TIMEOUT，未新增副本。因此 T012 的回應遺失查詢與待確認去重已驗證，核准後的同 ID 去重仍待測。嘗試停止助手以改做 T001 時，終端機權限被拒絕，保留驗收助手現行工作階段。

## 2026-12-22 · T012 重送與回讀驗收

再次單選 Source，以 preview-lost 送出預覽並刻意捨棄首次成功回應。使用者於外掛核准一次；同一 operationId、selectionRef 重送後回傳 applied，get_operation 回讀相同副本 ID，第二次同 ID 重送也回傳相同副本 ID。兩次回讀差異均為空，sourceUnchanged=true。驗證同一工作階段同 ID 只指向同一份副本、遺失首次回應後可查回狀態。未將操作及節點 ID 寫入文件。畫布總數待最後目視確認。

## 2026-12-22 · T001 正式 Codex CLI 驗收通過

以一次性 MCP 設定啟動互動 Codex CLI 0.146.1，gpt-5.6-luna，read-only sandbox，保留工具核可。Codex 顯示「Allow the eden_figma MCP server to run tool get_status?」，選擇 Allow（僅核可一次）。實際工具輸出：{"listener":true,"paired":false,"pluginVersion":null}。四個工具的列舉已有 SDK stdio 證據。Codex 回報結果後已正常退出（exit 0），沒有更改全域設定。T001 通過。

## 2026-12-22 · v0.1.0 最終驗收（完成）

使用者確認最終 Figma 畫布只有三個 Frame（原稿 Source、第一次核准後移開的副本、T012 核准的新副本），完成 T009 與 T012 的最終數量核對。所有操作使用虛構測試資料。

| ID | 實際證據 | 狀態 |
|---|---|---|
| T001 | SDK 列舉四工具；真正 Codex CLI 核准一次 get_status 並取得 listener=true、paired=false | 通過 |
| T002 | Figma 外掛顯示已連線及選取摘要，Server 回報 paired=true | 通過 |
| T003 | 空選、多選、單選矩形回傳 INVALID_SELECTION；重新單選 Source 成功 | 通過 |
| T004 | Source 320 × 160、#FFFFFF、opacity=1、直接子層數 2 | 通過 |
| T005 | 未核准時 pending，核准後 applied；使用者目視確認只新增一份 | 通過 |
| T006 | 讀回 Eden MCP Test，原稿仍為 Source；使用者目視核對 | 通過 |
| T007 | VERTICAL、四邊內距 16、間距 16、子層位置 (16,16)/(16,88)、子層尺寸 288 × 56，使用者檢查右側面板 | 通過 |
| T008 | sourceUnchanged=true、differences=[]，原稿保持選取，使用者目視確認 | 通過 |
| T009 | pending 時關閉外掛，重連後舊 ID unknown、新工作階段可讀取，最終畫布數量證實未增加副本 | 通過 |
| T010 | 實際本機 Server 拒絕未配對請求、錯誤碼與越權 approve 參數，WebSocket 無資料回傳 | 通過 |
| T011 | 真實 Figma 的取消 cancelled、逾期 expired/TIMEOUT、改選與縮放來源 cancelled/STALE_SELECTION、目標占用 TARGET_OCCUPIED 均拒絕建立 | 通過 |
| T012 | 驗收助手刻意捨棄首次回應；實際 Figma 核准一次，重送同 ID 並查詢均回傳相同 applied 副本 ID，使用者確認總數僅三個 Frame | 通過 |

自動測試與實機證據分開。T012 的回應遺失採客戶端刻意捨棄回應的模擬方式，未在真實 Figma 製造網路封包遺失；同 ID 去重、實際副本建立及回讀均已驗證。T010 的攻擊訊息為驗收助手送出的測試輸入，目標為實際本機 Server。

最終重新執行 `npm run typecheck && npm test`，exit 0；TypeScript 型別檢查、建置及自動測試均通過，四項測試共 4/4、0 失敗。正式 Codex 與 SDK 實機助手皆已正常結束。v0.1.0 開發及驗收完成，未初始化 Git 或發布版本，待使用者按 HANDOFF.md 的 Commit 建議自行提交。

## v0.1.0 Git 基線與 v0.2.0 開發起點

- 使用者已自行把已驗收的 v0.1.0 全部 30 個追蹤檔合成一個 commit 推送個人 GitHub Repo；確認 git status main 與 origin/main 同步，commit ae3d43d。
- 使用者選擇保留已推送的歷史。實際 git ls-remote 確認 main 指向該 commit，沒有 v0.1.0 標籤；執行 git tag -a v0.1.0 與 git push origin refs/tags/v0.1.0 成功；建立並切換 feat/v0.2.0，本機分支尚未推送。
- 新增 V0.2.0.md 與 src/shared/card.ts（Card Zod 契約草稿）。曾開始接入工具註冊，但為避免半完成工具暴露而撤回本輪對既有 protocol 與 server 入口的暫時變動。
- npm run typecheck、npm run build 實際通過；既有 runtime 仍是 v0.1.0。未執行本輪完整自動測試，v0.2.0 功能尚未接通亦未實機驗證。
- 使用者要求先整理交接，明日從另一台電腦繼續；後續步驟及跨電腦 clone 指令見 HANDOFF.md。本輪草稿和文件按功能拆分提交至開發分支。


## 2026-12-23 · v0.2.0 Card 接續開發

環境：macOS 15.7.2（arm64）、Node.js v22.16.0、npm 10.9.2、Codex CLI 0.179.0-alpha.5.1、Figma Desktop 126.13.7。工作目錄乾淨，main 原指向 ae3d43d，origin/feat/v0.2.0 指向 0e1d95e。已建立本機追蹤分支，保留 v0.1.0 標籤。

### 執行紀錄

| 命令 | 結果 |
|---|---|
| git status --short --branch、git branch -avv、git log -5 --oneline --all | 確認初始 main 乾淨且遠端開發分支存在 |
| git switch --track origin/feat/v0.2.0 | 沙箱限制 .git/index.lock；取得核准後成功切換 |
| npm ci | 初次無法寫入 npm log 目錄且安裝中斷；取得核准後成功安裝 103 個套件。npm audit 摘要回報 5 項（2 moderate、3 high），依賴版本沿用既有鎖定檔，本輪未調整依賴 |
| npm run typecheck | 最終通過 |
| node --check scripts/live-test.mjs | 通過 |
| node --test tests/card.test.mjs | Card 畫布替身 3/3 通過 |
| npm test | 沙箱內 loopback listen EPERM，6/7；取得核准後最終 7/7 通過（包含 build、MCP stdio、WebSocket 整合與 IPC） |
| git diff --check | 通過 |

### 自動化與實機狀態

| 案例 | 本輪自動化結果 | Figma 實機 |
|---|---|---|
| v0.1.0 四項自動回歸 | 4/4 通過，新增五工具枚舉與 Card IPC 路徑 | 歷史 T001–T012 於 2026-12-22 通過，本輪未重跑 |
| C001 | MCP SDK 枚舉五工具、0.2.0 配對與 Card request 轉送通過 | 未執行，需真實 Codex + Figma |
| C002 | Card IPC 預覽與取消、畫布替身核准前零新增通過 | 未執行 |
| C003–C004 | 虛構畫布替身建立六個節點與幾何、樣式、字型及排版檢查通過 | 未執行，真實 Auto Layout 行為待驗 |
| C005 | 畫布替身修訂 Fill/Hug、文字、顏色、寬度及原稿比對通過 | 未執行 |
| C006 | 畫布替身取消、逾期、跨頁/改選、占用、斷線、去重、修訂來源異動、非同步字型競態及部分建置失敗清理通過 | 未執行 |

兩端配對版本均為 0.2.0，封包版號沿用 1；舊版外掛需重新建置並更新。建置成功時警示本 clone 尚未填入 plugin-id.txt，manifest 需 Figma 核發 ID 才能完成載入。實機驗收待使用者建立或提供本機 Development plugin 資料夾路徑。沒有操作任何實際畫布，沒有覆寫全域 MCP 設定。測試替身的 Hug/Fill 計算僅代表模擬成功。

具體實機操作及虛構 Card 範例見 V0.2.0.md，下一個動作見 HANDOFF.md。


### 本機 Git 提交

依使用者要求，先執行 `git status --short --branch`、`git diff --check`、`git diff --cached --stat` 與 `git ls-files --others --exclude-standard`，確認起始無 staged 變更、diff 無空白錯誤。依 HANDOFF.md 分組執行 `git add -- <分組檔案>` 與 `git commit -m <文案>`，將本輪已驗證的變更拆成四筆 commit。程式碼與測試內容沿用本輪 7/7 通過的結果。C001–C006 仍待真實 Figma 驗收。


### 另一台 Mac 的外掛安裝

使用者已建立 Eden Figma MCP 開發外掛資料夾。讀取其 manifest 核發 ID 並寫入 plugin-id.txt，新增該資料夾至 .gitignore。已執行 npm run build、npm run plugin:install -- "Eden Figma MCP"，核對登錄 ID、入口路徑、main/UI 建置產物一致及原始 manifest 備份存在。git check-ignore 確認 ID 與外掛資料夾受到排除。

npm run test:live（取得本機回環權限）成功啟動 stdio MCP SDK 驗收助手，列出五個工具且 listener=true，初始 paired=false。等待使用者重新開啟 Figma 外掛及配對。此結果為 SDK 實機助手啟動證據，C001 尚待正式 Codex CLI 及配對驗證。


### 第一輪真實 Card 驗收與回讀修正

- 0.2.0 已成功配對，SDK status 回報 listener=true、paired=true、pluginVersion=0.2.0。
- 首次在有節點的區域提出 (0,0) 新建，正確回報 TARGET_OCCUPIED；使用者切至空白測試頁後，新操作回傳 pending。
- 真實畫布經使用者在外掛確認，建立一張 320 × 294 Sample Card；get_selection 與 Figma 右側面板均可讀取四個直接子層，圖層列顯示完整六節點，框架垂直 Hug、間距 12、內距 16、圓角 12。
- get_operation 兩次逾時，外掛 UI 仍顯示舊預覽，連線和 get_selection 正常。確認畫布確有一張 Card，未重送該寫入。
- 回讀通訊修正：將文字字型轉成明確 family/style，main 經 JSON 邊界轉換並驗證操作回應；不符 schema 時回報可判讀的欄位錯誤。此為針對可能的 native object/IPC 序列化問題的修正，實際根因待重測確認。
- node --test tests/card.test.mjs 3/3、npm run typecheck、npm test 最終 7/7 通過。已重新安裝外掛並啟動驗收助手，等待重新配對及以獨立的新操作重測。


### 回讀修正後的 Figma Desktop 真實結果

- 重新配對成功；新獨立操作於 (500,0) 核准後回傳 applied、differences=[]。
- 真實 Card 320 × 294，框架 Fixed/Hug；圖片 288 × 144 Fill/Fixed；標題 288 × 24、描述 288 × 17 皆 Fill/Hug；按鈕 288 × 41 Fill/Hug、標籤 50 × 17 Hug/Hug。字型均 Inter Regular；框架四邊 16、間距 12、圓角 12。
- 同配對的修訂於 (1000,0) 核准後回傳 applied、sourceUnchanged=true、differences=[]。框架 400 × 330 Fixed/Hug，圖片 368 × 180 Fill/Fixed；按鈕 95 × 41 Hug/Hug；背景與文案、按鈕綠色均符合完整修訂規格。
- repeat 同一修訂操作回傳同一 Frame 及六個節點的 ID，sourceUnchanged=true、differences=[]。Figma 圖層列核對為三張 Card（第一次回讀失敗但已建立的樣本、第二張讀回成功的樣本、修訂副本）；未出現第四張。右側面板與外掛皆顯示修訂版 400 × 330、垂直 Auto Layout、間距 12、內距 16、圓角 12。
- 新操作在 (1600,0) 預覽後改變選取，回傳 cancelled / STALE_SELECTION；再次新操作由外掛按取消，回傳 cancelled，未建立新節點。
- 此次實機使用 SDK 驗收助手。正式 Codex CLI 的五工具驗收仍待 C001。


### 最終 C001–C006 實機驗收結果

- 逾期測試保持選取及畫布 120 秒後，get_operation 回傳 expired / TIMEOUT；未建立節點。
- 待確認操作斷線時，Figma 外掛清除預覽與核准按鈕。再次配對後 get_operation 針對舊操作回傳 unknown，新選取摘要可讀取。C006 的位置占用已在請求時以真實既有阻擋驗證，預覽後放入阻擋物的變體只有替身證據。
- 斷線重連後檢視 Figma 左側圖層，仍為三張 Card。右側面板實際檢查原版圖片 288 × 144 Fill/Fixed、修訂按鈕 95 × 41 Hug/Hug，符合回讀。C002–C006 核心條件通過。
- SDK 助手輸入 quit 結束。正式 Codex CLI 以一次性 -c mcp_servers.eden_figma.command、-c mcp_servers.eden_figma.args 指定本機 Node 與 dist/server/index.js。先用 codex exec --ephemeral --no-subagents -s read-only 列出五工具，但 get_status 被非互動環境取消（interactive approval is unavailable in exec mode），該次配對碼隨程序結束撤銷。
- 改用 codex --no-alt-screen -s read-only 並沿用上述一次性設定。互動式工具核可選擇本次 Allow，使用者重新配對後，實際 get_status 回傳 listener=true、paired=true、pluginVersion=0.2.0。C001 通過。
- CLI 輸入 /exit 正常結束；再次使用時需重新啟動並配對。未修改全域 MCP 設定、未發布外掛、未提交配對資料或實際節點 ID。

| 編號 | 本輪實機結果 |
|---|---|
| C001 | 通過，正式 Codex 確認五工具與配對 |
| C002 | 通過，外掛顯示 pending，核准前未增加節點 |
| C003 | 通過，真實畫布六個可編輯節點 |
| C004 | 通過，Figma 實際幾何及模式與 get_operation 一致 |
| C005 | 通過，修訂內容與樣式均正確，sourceUnchanged=true |
| C006 | 核心條件通過，真實實測取消、改選、逾期、初始占用、斷線與去重；預覽後移入阻擋物變體由替身覆蓋 |

型別檢查與自動測試 7/7 的結果未變；尚未重跑 v0.1.0 T001–T012 真實畫布基線。最新 IPC 修正和驗收文檔經使用者授權拆為本機提交。

### 實機驗收後 Git 提交

依使用者要求，執行 git status --short --branch、git diff --cached --stat、git diff --check 及 git check-ignore 核對本輪變更及本機外掛排除規則，確認初始無已暫存變更。依 HANDOFF.md 的三組檔案分別執行 git add 與 git commit，沿用已驗證的 7/7 自動測試及 C001–C006 核心實機結果；未修改程式碼或測試內容、未推送。


### 本機 v0.2.0 標籤與自然語言 MVP 實機驗收

- 單獨建立 annotated tag v0.2.0，指向 b6ae85b（先前 C001–C006 核心實機驗收 Commit），git rev-parse v0.2.0^{commit} 驗證成功。未推送、未合併 main。
- 建立專案 .codex/config.toml 的 mcp_servers.eden_figma，指定本機 Node v22.16.0 及 dist/server/index.js 絕對路徑；初次 Python 版本缺少 tomllib，改以確認目標不存在後的獨占建立方式成功。既有全域設定保持原樣，.git/info/exclude 加入 /.codex/config.toml；git check-ignore 核對通過。
- codex mcp get eden_figma 回報 enabled=true、transport=stdio、實際 command/args 正確。現有桌面對話工具清單尚未載入新 server，需新工作階段載入。
- 在專案根目錄執行 codex --no-alt-screen -s read-only，沒有再傳入一次性 MCP 參數；互動式 CLI 實際 get_status 回傳 listener=true、paired=true、pluginVersion=0.2.0。使用者在 Figma 外掛完成配對與兩次核准。
- MVP 第一段自然語言要求：製作虛構 AI 模型介紹卡片、360 px、圓角 16、淺紫圖片區、紫底白字 Fill 按鈕。Codex 自行轉換成受限 request_card 契約並提出預覽，採內距 24、間距 16、圖片高 160；使用者核准後 state=applied，實際回讀 360 × 355、六個可編輯節點，中文文案與排版正確，differences=[]。
- 第二段自然語言要求：修訂為 420 px 寬、圖片高度 180、中文描述與按鈕文案更新、綠底白字 Hug 按鈕，原稿保留，右側空白 64 px。Codex 先查詢原卡片應用結果，再以 revisionOf 提出預覽，位置 (424, 0)；使用者核准後 state=applied，實測 420 × 358、圖片 372 × 180、按鈕 80 × 41 Hug/Hug、內距 24、間距 16，sourceUnchanged=true、differences=[]。
- Figma Desktop Page 3 的圖層清單目視核對為兩張 Card，外掛顯示 applied。此案例證實已安裝專案 MCP 由 Codex 讀取設定啟動，具備自然語言建立、修訂及回讀流程。測試使用虛構內容，未記錄實際節點 ID、配對碼或設計稿。
- CLI 輸入 /exit 正常退出。此輪未修改程式碼，沿用既有自動測試與核心實機驗收證據。下次由新 Codex 桌面專案工作階段重新啟動 MCP 並配對。

- 依使用者授權，核對 git status、git diff --check、git check-ignore，將 HANDOFF.md 和 DEV_NOTES.md 單獨提交。標籤 v0.2.0 保留在已驗收的版本 Commit；本機 MCP 設定、配對資訊及開發外掛均受 Git 排除。


## v0.3.0 第一階段開發

從 7414703 的乾淨 feat/v0.2.0 基線以 git switch -c codex/v0.3.0 建立本機分支，前兩版標籤保留。

- npm run typecheck：最終通過。新增 absoluteRenderBounds 檢查時初次 TypeScript 回報 StickyNode 不含該屬性，以 in 判斷後通過。
- node --test tests/organize.test.mjs：4/4。智慧命名、巢狀兩方向、Fill、字型載入、取消、逾期、深層文字變更、占用、斷線、驗證失敗清理；均為畫布替身。
- npm test（需本機 loopback 核可）：11/11，包含 v0.1.0/v0.2.0 原有回歸、六工具 MCP/WebSocket、IPC 檢查。node --check scripts/live-test.mjs、git diff --check 通過。
- npm run plugin:install -- "Eden Figma MCP" 成功更新本機開發外掛，核發 ID 仍排除 Git。
- npm run test:live 成功啟動 SDK 驗收助手，列出六個工具，listener=true，初始 paired=false；實機需使用者配對。


### v0.3.0 實機第一階段

- SDK 驗收助手成功配對 0.3.0，原先選取由 Atlas Mini Pro 改選 Atlas Mini，外掛顯示 cancelled / STALE_SELECTION，原預覽確認按鈕收起。兩次查詢的執行請求曾被使用者拒絕；後續以畫布 UI 確認未新增，重新單選並提出新操作。
- 既有虛構 Atlas Mini Pro：保留外層及按鈕兩個 Auto Layout，原有自訂名稱、中文文字與樣式均保持。核准後 applied，副本 420 × 358，六節點，sourceUnchanged=true、differences=[]。
- 使用者以兩張既有虛構 Card 的複製品移除外層 Auto Layout，再包入普通父 Frame（844 × 358）。預覽推導外層 Horizontal、間距 64、零內距；兩個內層 Vertical、內距 24、間距 16，保留兩個既有按鈕排版。核准後 applied，實測 13 節點、三個新 Auto Layout、兩個既有保留；原尺寸與文字/樣式完整，sourceUnchanged=true、differences=[]。
- 實際回讀外層第一張 Card Fixed 360 × 355；第二張 420 × 358，垂直 Fill。內層圖像及文字跨軸 Fill，標題及描述維持高度 Hug，既有按鈕自有排版保留。
- 使用者首次在另一份測試 Frame 改名，選中無改名的副本；預覽無命名變更，因此取消該操作。重啟工作階段後，Codex 桌面直接提供六個自製 MCP 工具（不再需要 SDK 助手中轉），get_status 實際 listener=true、paired=true、pluginVersion=0.3.0。
- 透過目前 Codex 對話直接提出智慧命名預覽：Frame 2 → Vertical Stack，保留全部五個既有 Auto Layout。核准後實際回讀 13 節點、改名符合、原稿不變、differences=[]；同 ID 同輸入重呼只返回同一個既有副本。測試資料均為虛構，未記錄實際節點 ID 或配對碼。


### 縮放與拒絕實機驗收

- 使用者僅將最新命名驗收副本的最外層高度從 358 改為 400。get_selection 實讀 844 × 400，Figma 右側面板第一個子 Frame 360 × 355（Fixed），第二個 420 × 400（垂直 Fill）。get_operation 實際回讀新高度、兩個幾何差異及 sourceUnchanged=true，表示後續人工修改偵測正常。
- 選取第二個內層 Card，get_selection 可讀取單一 Frame，但 request_organize_copy 正確拒絕 UNSUPPORTED_LAYOUT（須為當頁頂層 Frame），無新增副本。
- N001–N004 核心實機已完成；N005 實機命名、既有排版與縮放通過，Text 字級命名及不確定排列保留僅替身覆蓋；N006 實機改選、取消、越界來源及去重通過，其他故障變體僅替身覆蓋。更接近實際 Stitch 的去識別範例尚待提供。Figma 曾顯示待重新連線同步提示，本輪以本機實際畫布及自製 MCP 回讀作為證據。
- 目前 Codex 專案已直接載入自製 MCP，不需另開 SDK 助手。本輪驗收階段未推送、發布或提交開發變更。


### v0.3.0 第一階段 Git 提交

依使用者授權核對 git status、git diff --check、git diff --cached --stat 及 git check-ignore。發現升版時鎖定檔誤改 forwarded 的套件版本及引用，復原兩處為 0.2.0，使用 JSON 比對確認與前一版完全一致（僅本專案版本升為 0.3.0）。重新執行 npm run typecheck 通過；node --test tests/organize.test.mjs tests/card.test.mjs tests/canvas.test.mjs tests/plugin-ipc.test.mjs 通過 10/10。完整 11/11 測試沿用前次驗收紀錄，本次未重新執行回環通訊整合測試。依 HANDOFF.md 的五組檔案明確暫存與提交，保留 v0.1.0、v0.2.0 標籤，不提交本機外掛、配對或 MCP 設定。


## v0.3.0 第二階段開發

- 以 d4d3a3a 第一階段乾淨基線接續。擴充 Group、幾何對齊與非等距 Spacer，原有工具和依賴維持。
- 初次 npm run typecheck 發現 UI 保留原因未含 GROUP_RETAINED；補上後通過。
- node --test tests/organize.test.mjs：7/7（新增普通群組、非等距置中、複雜群組與不確定排列）。
- npm run typecheck、npm run build、node --test tests/canvas.test.mjs tests/card.test.mjs tests/organize.test.mjs tests/plugin-ipc.test.mjs：13/13 通過。git diff --check 通過。
- npm run plugin:install -- "Eden Figma MCP" 成功。現在 Codex 啟動的舊版 MCP 仍占用 38471 port，未重跑整合監聽測試，亦未用舊 Server 傳送新版寫入請求。必須重新啟動工作階段及外掛，待去識別 Stitch 實際來源與使用者配對。
- 測試替身未模擬 Figma Group 自動邊界變化的所有實機情形；本次無 S001–S003 實機通過證據。已通知使用者準備匯入稿與重新連線。


### 真實 Stitch 匯入稿初步驗收及容量修正

- 使用者已重新載入並配對 0.3.0，於指定測試頁提供 PNG 及可編輯匯入稿。get_selection 成功讀取匯入根 Frame；request_organize_copy 回傳 UNSUPPORTED_LAYOUT（24 節點或五層上限），無畫布寫入。
- 使用者另複製一個局部區塊。改選時 stale selection、選取內層時頂層限制均正確拒絕。再次選取頂層測試 Frame，仍回傳舊節點／深度限制。
- 修正受限容量至 96 來源節點、12 層，輸出最多 192；支持向量、橢圓與線段留存及複製比對。旋轉葉節點、超界及零尺寸線段等會讓父層保留排列。配對前 JSON 仍限制 16 KiB，已配對回應允許 128 KiB。
- npm run typecheck、npm run build、node --test tests/organize.test.mjs tests/card.test.mjs tests/canvas.test.mjs tests/plugin-ipc.test.mjs：14/14 通過。git diff --check、npm run plugin:install 通過。
- 需重新啟動本機 Codex MCP Server 和外掛同時載入新規則。此次真實匯入稿驗收只確認安全拒絕，尚無實際轉換通過證據。未記錄設計稿實際節點資料。


### 真實 Stitch 向量診斷追加

- 新工作階段已配對 0.3.0，選取同一頂層測試副本；request_organize_copy 回傳通用 VERIFY_FAILED，無預覽或寫入。
- 新增外掛內部讀取階段、節點類型與索引路徑診斷（不傳原始名稱或文字）。重新安裝及配對後，定位為匯入 VECTOR 的 vectorPaths 讀取失敗。
- 改用 Figma 的 vectorNetwork 在本機序列化比對完整向量，限制每個向量的快照大小，保留原圖形；新增替身模拟原 vectorPaths getter 拋錯的回歸。npm run typecheck、npm run build、node --test tests/organize.test.mjs（8/8）、npm run plugin:install 通過。
- 已通知使用者重新開啟新版外掛並配對；尚待真實向量讀回重測。未發送寫入或修改原稿。


### 真實 Stitch 匯入稿最終回讀

- vectorNetwork 同樣在實機讀取失敗；新增不可讀向量的本機 PNG 快照備援，保留直接父容器原排列，核准前重查及複製後比對，get_operation 再次比對。影像位元組僅存在外掛記憶體，最多 24 個不可讀向量、每張 1 MiB；不傳原始文字、圖像或實際節點 ID。
- npm run typecheck、npm run build、node --test tests/organize.test.mjs tests/card.test.mjs tests/canvas.test.mjs tests/plugin-ipc.test.mjs：16/16 通過（增加不可讀向量的視覺比對及來源異動拒絕）。npm run plugin:install、git diff --check 通過。完整 WebSocket 整合測試仍待目前 Codex listener 釋放。
- 使用者重開新版外掛並配對 0.3.0；真實 Stitch 獨立測試 Frame 成功預覽，15 項命名變更、13 項保留（12 個已有 Auto Layout、1 個單子層）。
- 使用者核准後，get_operation 實機回讀 applied、23 節點、15 項命名符合、無新 Auto Layout、sourceUnchanged=true、differences=[]。表示真實匯入向量與文字成功保留。既有排版維持，因此無視覺改動是本案例預期行為。
- S001 群組轉 Frame、S002 非等距轉換仍只有畫布替身測試；這份實際匯入稿既有排版已可用，沒有適合重組的區塊。使用者回報額度所剩不多，暫停額外實機操作；下一次需使用源自匯入稿、普通群組與非等距的獨立測試副本。

- 依使用者授權核對 git status、git diff --check、git diff --cached --stat 及 git check-ignore，將第二階段分四筆本機提交。沿用 16/16 非監聽測試與真實匯入區塊回讀證據，本次暫停剩餘實機及完整 WebSocket 測試，待額度恢復再續。
