# AI 書房 Claude 額度同步

這個本機 Mod 在 Claude Code 完成一輪工作後，以及工作途中額度變動 1% 時，從官方 Mods API 讀取帳號的 5 小時與每週使用量，把百分比與重置時間寫入 AI 書房的本機資料夾。建議先啟動 AI 書房，再在 Claude 桌面版的本機 Code 對話中照常使用。Mod 呼叫的 API 只有讀取使用量、取得 Windows 使用者主目錄，以及寫入一份本機 JSON。

Requires a Windows AI Study installation and a Claude Code build with the Mods API. The mod reads subscription rate-limit numbers after local turns and whenever a limit moves by one percent and writes the two selected windows to AI Study. It works with the same Claude session the user is already using.
