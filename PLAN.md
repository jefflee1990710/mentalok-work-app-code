# WorkCode 第一版

已實作：單檔離線 Monaco 編輯、基本語法上色、尋找、復原、工作區開啟及另存新檔。讀取上限 2 MiB，僅 UTF-8，Monaco 會統一換行符號。切換檔案前確認未儲存內容，讀入期間如有變更即中止。獨立預覽使用瀏覽器選檔與下載，無 Agent 權限。

已啟用 `toolContext: active-view`。可見且持有宿主編輯權的視窗每約 2 秒續約（有效 6 秒），隱藏或關閉時離開，重新顯示或開啟文件會換新權杖。非擁有者不能處理請求；操作前再次向宿主確認註冊、權杖及期限，不能僅憑共享狀態執行。

所有工具以空字串取得目前 `token`，非空 JSON 必須帶回該值，例如 `{"token":"…","start":0}`。宿主透過 `awaitEditor` 等待即時結果；`result` 可用 `{"token":"…","id":"…"}` 查詢同文件的最新回覆。一次一筆，忙碌回傳 `busy`，請求 10 秒、回覆最長 30 秒後失效，逾時資料於下次 worker 執行時清除。未收到確認時重新讀取，不盲目重送。

- `read` 以零起算 UTF-16 位移讀取最多 1024 單位；`search` 精確比對最多 20 筆。`selection` 讀取選取範圍及有限文字，`goto` 以 1 起算行號定位。
- `edit` 需最新 `revision`、`start`、`original`、`text`。同步核對版本及原文，局部編輯後回讀驗證，保留復原且不自動寫入磁碟。

- `show_diff` 比對上次開啟或成功另存的內容與目前文字，以唯讀 Monaco 顯示行內增刪。差異運算上限 2,000 個編輯步驟、120 毫秒，超限不允許套用。工具列可輸入行號跳轉。
- `replace_all` 需 `revision`、`query`、`text`，只預覽區分大小寫的單行字面替換（最多 500 處，查詢 256、替換 1,024 單位）。必須由使用者按「套用」，提交前重新核對完整原文與版本。`undo` 需 `revision`，僅可復原最近一次已驗證的工具編輯，且必須仍為該版本、內容完全相同；復原後再次回讀。鍵盤復原仍由 Monaco 管理。
- `diagnostics` 檢查嚴格 `.json` 語法，最多回報 20 筆行列位置；`format_json` 需 `revision`，使用兩個空格縮排，保留重複鍵、數字字面值與換行樣式。巢狀深度上限 64。差異、批次替換及 JSON 工具的輸入與輸出各限 131,072 個 UTF-16 單位。
- WorkCode 介面提供 12 種語系，優先使用宿主設定的文件 `lang`，其次使用瀏覽器語言，未支援時回退英文。Monaco 內建介面不另行翻譯。封裝含 `dist/icon.png`、`dist/licenses.txt` 及 `dist/ThirdPartyNotices.txt`。

後續：實機 Desktop 安裝與多視窗路由驗證、多檔分頁、其他編碼與語言服務。第一版不執行程式、不載入外部 CDN、不啟用背景 worker 或放寬 CSP、不接管 HTML、Markdown 或 CSV。

使用 Node 22.13+，保留相鄰的 `../../mentalok-work/sdk/app-sdk`。`npm ci` 後以 `npm run dev` 預覽，`npm test`、`npm run typecheck`、`npm run build` 驗證並產生 `dist/app.mentalokapp`。建置後 `npm run smoke` 以本機 Chrome 測試獨立模式與模擬宿主。
