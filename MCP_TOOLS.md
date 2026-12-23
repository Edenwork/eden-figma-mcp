# MCP 工具契約 · v0.1.0

只公開四個工具。以下為工具層資料，不是完整 JSON-RPC 封包。拒絕未宣告欄位。識別碼為不透明字串，僅在目前連線有效。

| 工具 | 輸入 | 回傳及副作用 |
|---|---|---|
| get_status | 空物件 | listener、paired、pluginVersion，不回傳配對碼 |
| get_selection | 空物件 | selectionRef、name、width、height、background、childCount。單色以十六進位及透明度表示，其他類型標記 mixed、none 或 complex |
| request_vertical_copy | selectionRef、operationId | 驗證來源，顯示外掛本機預覽，立即回傳 pending 與 plan。核准後由外掛執行一次 |
| get_operation | operationId | 讀取 pending、applied、cancelled、expired、failed 或 unknown。已套用時重新讀取副本及原稿，回傳實測結果 |

## 範例資料

get_selection 成功回傳的示意值如下。

```json
{"selectionRef":"s1","name":"Source","width":320,"height":160,"background":{"color":"#FFFFFF","opacity":1},"childCount":2}
```

request_vertical_copy 的輸入範例。

```json
{"selectionRef":"s1","operationId":"op-001"}
```

get_operation 的成功回傳範例。實作必須讀取畫布，禁止直接複製預覽值。

```json
{"operationId":"op-001","state":"applied","sourceUnchanged":true,"copy":{"id":"12:8","name":"Eden MCP Test","width":320,"height":160,"layoutMode":"VERTICAL","padding":[16,16,16,16],"gap":16,"childCount":2,"childPositions":[[16,16],[16,88]]},"differences":[]}
```

## 生命週期

- 只允許一個待確認操作。預覽 120 秒失效，取消、改選、來源異動或斷線即作廢。只需在外掛確認一次，下一輪對話可查結果，不持續輪詢。
- 以工作階段及 operationId 去重。同 ID 同輸入回傳現況，不再顯示預覽或複製。相同 ID 不同輸入回覆 CONFLICT。確認後立即消耗授權。
- WebSocket 訊息含 version、requestId、type、payload。回應以 requestId 對應；operationId 跨請求識別同一操作。一般通訊逾時建議 5 秒，人工確認另計。
- 錯誤使用 MCP 工具錯誤格式，附 code、message、nextAction。區分 NOT_CONNECTED、UNPAIRED、INVALID_SELECTION、UNSUPPORTED_LAYOUT、STALE_SELECTION、TARGET_OCCUPIED、CONFLICT、TIMEOUT、VERIFY_FAILED。若執行結果不明，回報 unknown，不能推定沒有寫入。

未來的元件、變數、圖層重組工具依 [版本規劃](ROADMAP.md) 另訂契約。


## v0.2.0 擴充

維持上述四個工具，新增 `request_card`，接受帶預設值的完整 Card 規格、position、operationId 及選填 revisionOf。詳細輸入與驗收見 [V0.2.0.md](V0.2.0.md) 及 [共享 schema](src/shared/card.ts)。既有 `get_operation` 增加 cardPlan（預覽）及 card（實際量測），包含六個可編輯節點的幾何、填色、文字、尺寸模式與字型、框架與按鈕排版。讀回已在人工作業中替換的文字時省略內容並回報差異。

Card 與垂直副本共用 operationId、單一待確認操作、120 秒失效、外掛核准與斷線清理。兩端配對版本同步為 0.2.0，封包格式 version 維持 1。


## v0.3.0 擴充

新增 request_organize_copy，輸入僅 selectionRef、operationId，來源限定目前頁面單選的受限頂層 Frame。回傳 organizePlan，包含副本位置、尺寸與名稱、預計命名變更、排版方向、內距、間距、子層順序、Fill 規則，以及保留排版的理由。路徑使用來源子層索引；UI 顯示一基索引供檢查。

get_operation 回傳 organized，包含實際副本 ID、尺寸、節點數、改名結果及新 Auto Layout 的實測屬性，並附 sourceUnchanged 與 differences。原始文字及樣式快照只存在外掛記憶體。兩端配對版本升為 0.3.0，既有五工具契約保留。詳見 [V0.3.0.md](V0.3.0.md)。

### v0.3.0 第二階段擴充

organizePlan.layouts 新增選填 alignment、convertGroup、spacers，retained 新增 GROUP_RETAINED。organized.layouts 新增對齊、群組轉換及透明間隔實測幾何。輸入及前版工具維持原契約。使用新版外掛必須重新啟動 MCP Server 以載入擴充 schema。

第二階段對已配對回應的訊息上限擴充至 128 KiB，未配對訊息仍限制 16 KiB；來源上限 96 節點及 12 層。原始向量路徑與文字仍留在外掛內。
