# 系統架構與啟動順序

## 責任分工

| 位置 | 責任 |
|---|---|
| Mac 本機 Codex | 理解指令，透過 MCP 讀取和要求操作，呈現結果 |
| server | TypeScript、MCP SDK、stdio；同一程序管理單一本機 WebSocket 監聽器 |
| shared | 訊息型別、執行期驗證、錯誤碼、測試資料 |
| plugin/ui | 配對、WebSocket、預覽與確認。只轉送已驗證訊息 |
| plugin/main | 透過 Plugin API 讀寫畫布，保有選取快照、核准狀態與副本參照 |
| tests | 工具契約、模擬通訊、幾何比對、失敗復原 |

資料經過本機橋接。工具回傳的摘要仍會進入 Codex 對話，不能宣稱整套流程離線。先使用虛構測試資料，關閉截圖、文字內文和設計稿上傳。

## 首次建置與連線

1. 檢查 Node.js、npm、Codex 及 Figma Desktop 的可用性。比對 SDK 相容版本。規劃根目錄提供 `npm ci`、`npm run build`、`npm test`、`npm run typecheck`，實作後將實測步驟寫回 README。
2. 建置 Node 入口與外掛 main、內嵌 UI、manifest。外掛 ID 使用 Figma 建立開發外掛時核發的值。實測 manifest 的開發網域與 CSP，僅允許所需回環端點。
3. 提供專案限定的 MCP 設定。以 Node 與建置入口的絕對路徑啟動 stdio，stdout 僅供 MCP，診斷走 stderr。重開本機工作階段後先呼叫 get_status，確保監聽器已啟動。避免另開第二份 server。
4. 預設僅綁定 127.0.0.1:38471，若已占用則明確報錯。外掛 UI 主動連至該端點。僅接受預定路徑、Host、有效配對與單一工作階段。不得只靠 Origin 辨識外掛。
5. 建議由本機配對助手顯示一次性隨機密碼，透過權限受限的本機管道取得，使用者貼入外掛。密碼不經模型、URL、日誌或版本控制。限制有效期、失敗次數與未配對訊息大小。斷線即撤銷，需重新配對。
6. 外掛 UI 與 main 經 Figma 訊息通道溝通。兩端檢查訊息結構。網路端不得傳入核准事件。確認按鈕只在本機 UI 觸發，確認時 main 再核對選取與快照。
7. 關閉外掛或 stdio 時結束工作階段、清理等待中的請求並釋放連線。補寫移除 MCP 設定和開發外掛的操作。

## 寫入一致性

main 僅保存本次工作階段的操作狀態。預覽時記錄頁面、選取 ID、來源尺寸與位置、樣式、子層順序及幾何。確認前重新比對並檢查右側空間。若位置已被占用就取消，避免重疊。預覽與實際寫入均按相同規則計算。

以 clone 建立新節點，只設定副本。先固定寬高、子層尺寸與順序，再套用垂直排列及內距，最後讀回驗證。失敗時只可清理本次新建且能確認歸屬的副本。無法確認時回報副本 ID 和狀態，絕不刪除原稿。重新連線後若結果未知，先由使用者查看畫布。

## 開發時核對

- [Codex MCP](https://developers.openai.com/codex/mcp/)
- [Figma Plugin Manifest](https://developers.figma.com/docs/plugins/manifest/)
- [Figma 網路請求](https://developers.figma.com/docs/plugins/making-network-requests/)
- [Figma 圖層屬性](https://developers.figma.com/docs/plugins/api/node-properties/)
- [Figma Variables](https://developers.figma.com/docs/plugins/working-with-variables/)

上述為規劃。Mac 上的 WebSocket、權限與外掛載入均待驗證。
