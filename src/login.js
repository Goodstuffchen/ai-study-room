const { app } = require('electron');
// 登入時啟動的登錄項目。建立和移除要用同一組內容才對得上
function loginEntry() {
  const project = app.getAppPath();
  return { path: process.execPath, args: app.isPackaged ? [] : [/\s/.test(project) ? `"${project}"` : project] };
}
module.exports = { loginEntry };
