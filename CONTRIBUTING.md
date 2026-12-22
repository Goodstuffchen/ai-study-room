# 參與開發

歡迎回報問題和提出修改。比較大的改動請先開 Issue 討論，免得白做。

## 開始

```
npm ci
npm run setup
npm test
```

`npm run setup` 會啟用提交前的檢查，擋下信箱、使用者路徑和金鑰。請把 Git 的信箱設成 GitHub 提供的隱藏信箱（GitHub 的 Settings → Emails）。自己的名字之類的字樣可以寫在 `.private-words`，一行一個，這個檔案不會被提交。

## 不能違反的原則

- 不呼叫任何 AI 模型，不耗用使用者的額度。
- 資料只留在本機，不存對話內容、AI 的回答、指令、檔名和完整路徑。
- 掛鉤不能讓 Agent 變慢或出錯：任何失敗都安靜結束，不輸出核准決定。
- 改使用者的設定前先備份，只動自己加的部分，不影響其他程式的掛鉤。
- 美術必須原創，不使用任何遊戲或其他專案的素材。
- 不寫死使用者名稱、路徑和帳號。只用 Claude 或只用 Codex 的人也要能用。

## 程式架構

| 位置 | 用途 |
|---|---|
| `src/adapters.js` | 把兩邊的掛鉤事件翻成統一格式，並丟掉內容 |
| `src/record-hook.js`、`journal.js`、`waits.js` | 掛鉤執行的紀錄程式、本機資料庫、核准的配對規則 |
| `src/core.js` | 所有狀態規則；不碰畫面和檔案，時間由外面傳入 |
| `src/notifier.js` | 什麼時候通知 |
| `src/hooks.js` | 檢查、安裝、移除掛鉤 |
| `src/main.js`、`src/ui/` | 視窗、選單和畫面 |
| `claude-usage-plugin/` | 把 Claude 額度寫到本機的外掛 |

## 容易踩到的地方

- **掛鉤的指令不要改**。指令一變，使用者就要到 Codex 重新信任。紀錄程式本身可以更新，書房啟動時會自動換成新版。
- `record-hook.js`、`adapters.js`、`journal.js` 和 `waits.js` 會被複製到 `~/.ai-study` 單獨執行，只能互相引用或用 Node.js 內建模組。
- Codex 的信任紀錄依順序編號。重裝要在原位更換，移除時要一起改別人的編號。
- Codex 的掛鉤指令不要加引號，cmd 和 PowerShell 的處理不同。
- 核准之後兩邊都不會送事件，要等指令跑完才知道。
- Codex 送出 PermissionRequest 後馬上會送 PreToolUse，不能因此當成已經核准。

## 測試

測試不要用真正的家目錄，用環境變數 `AISTUDY_HOME` 指到暫存資料夾。修正漏報或誤報時，先加一個會失敗的測試再修。

## 發佈

1. 更新 `package.json` 的版本和 `CHANGELOG.md`。
2. 合併到 `main`，確認測試通過。
3. 到 GitHub 的 Actions → 發佈 → Run workflow。它會自動測試、打包、建立標籤，並發佈安裝檔和檢查碼。同一個版本不能發佈兩次。

要在自己的電腦打包時，執行 `npm run dist`，結果在 `dist/`。環境變數 `ELECTRON_RUN_AS_NODE` 不能設定。
