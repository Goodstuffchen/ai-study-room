// 書房用處理器畫圖，不用顯示卡，這幾個 3D 元件用不到（約 35 MB）。
const fs = require('fs'), path = require('path');
exports.default = async ({ appOutDir }) => {
  for (const f of ['dxcompiler.dll', 'd3dcompiler_47.dll', 'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll']) fs.rmSync(path.join(appOutDir, f), { force: true });
};
