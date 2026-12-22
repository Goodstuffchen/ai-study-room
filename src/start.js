// 進入點。解除安裝程式會用 --uninstall 叫起書房來還原設定，這時不開視窗，也不讀寫書房的資料
if (process.argv.includes('--uninstall')) require('./uninstall'); else require('./main');
