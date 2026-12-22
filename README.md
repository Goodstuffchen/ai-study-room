# AI 書房（AI Study Room）

[![測試](https://github.com/Goodstuffchen/ai-study-room/actions/workflows/test.yml/badge.svg)](https://github.com/Goodstuffchen/ai-study-room/actions/workflows/test.yml)
[![授權：MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **English**: A cozy pixel-art study for Windows that shows what your Claude Code and Codex agents are doing, and tells you when one of them is waiting for you. Everything stays on your computer. The app is currently in Traditional Chinese only.

Claude Code 和 Codex 在工作時，像素風的角色會替它們坐在書桌前。做完了、出錯了，或正在等你核准，看一眼螢幕角落就知道，不用一直切視窗。

![全螢幕書房：狐狸和貓頭鷹在書桌前工作](docs/images/room.png)

## 可以做什麼

- **一眼看懂**：平常只是螢幕角落的一條窄條，寫著哪個專案、在做什麼、做了多久。
- **不會漏掉等待**：需要你核准時整條變橘色並跳出通知，點一下就回到那個對話。
- **邊工作邊看**：小窗書房可以浮在角落，也能放大成全螢幕。
- **想休息時放空**：按一下「放空」，文字和按鈕都收起來，只留下房間、窗外的天氣和一隻可以摸的貓。有人在等你時，提燈會慢慢亮起。
- **回來時一句話交代**：離開一陣子再回來，會告訴你誰做完了、誰在等你。
- **今日回顧**：每完成一輪工作，書架就多一本書，還能看各專案花了多久。
- **剩餘額度**：顯示 Claude 和 Codex 的 5 小時與每週額度。

![窄條：有人在等你時變成橘色](docs/images/strip-waiting.png)

![小窗書房](docs/images/mini.png)

![放空模式：窗外下著小雨，貓被摸得趴下來](docs/images/calm.png)

## 安裝

**需要**：Windows 11，以及 Claude 桌面版的 Code 或 Codex 桌面版，至少一個。

1. 到 [Releases](https://github.com/Goodstuffchen/ai-study-room/releases) 下載最新的 `AI-Study-Room-Setup-….exe`。
2. 點兩下安裝，不需要系統管理員權限。
3. 照著設定引導的步驟接上 Claude Code 或 Codex，大約一兩分鐘。

安裝檔沒有購買程式簽章，所以 Windows 會跳出「已保護您的電腦」。確認是從這裡下載的，再按「其他資訊」→「仍要執行」。每一版都附有檢查碼 `SHA256SUMS.txt`，可以自己核對。

操作方式請看[使用說明](docs/使用說明.md)。

**移除**：到 Windows「設定 → 應用程式 → 已安裝的應用程式」解除安裝，Claude 和 Codex 的設定會自動還原。請不要直接刪資料夾。

## 隱私

- 資料只留在你的電腦。書房不連網、不自動更新，也不呼叫任何 AI 模型，不會用掉你的額度。
- 只記錄狀態、時間、工具種類和資料夾名稱，不存對話內容、AI 的回答、指令和檔名。事件最多保留 24 小時，還沒處理的核准保留到處理完為止。
- 為了顯示額度、判斷需不需要提醒你，會讀 Codex 本機紀錄裡的用量、結束原因和核准設定；點擊跳到 Claude 對話時，會在它的本機檔案裡找對話編號。其他內容都略過。
- 接上時會在 `~/.claude/settings.json` 和 `~/.codex/hooks.json` 加入「掛鉤」，修改前先備份，不動其他設定。勾選「顯示 Claude 剩餘額度」時，會用 Claude 自己的指令安裝一個額度外掛。

## 開發

需要 Node.js 24 以上。

```
npm ci
npm run setup    # 啟用提交前檢查，並下載要附帶的 Node.js
npm test
npm run demo     # 用假資料看各種狀態，不影響真正的設定
npm start
```

程式架構、注意事項和發佈方式寫在 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 回報問題

請到 [Issues](https://github.com/Goodstuffchen/ai-study-room/issues) 回報，並附上診斷資訊：在貓圖示按右鍵 →「更多」→「關於」→「複製診斷資訊」。裡面沒有資料夾名稱和對話內容。安全問題請看 [SECURITY.md](SECURITY.md)。

這是個人作品，會盡量處理，但不保證每一則都能回覆。

## 授權

[MIT](LICENSE)。角色和畫面都是原創，全部用程式畫出來。附帶的其他軟體列在[第三方授權](build/第三方授權.txt)。

Claude 是 Anthropic 的商標，Codex 和 ChatGPT 是 OpenAI 的商標。本專案與它們沒有關係，也沒有經過它們的認可。
