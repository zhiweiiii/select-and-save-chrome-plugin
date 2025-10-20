#!/usr/bin/env node
// Node.js 打包脚本，使用 archiver，跨平台
// 使用方法：先 npm install archiver，然后 node scripts/build-zip.js

const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const root = path.resolve(__dirname, '..'); // 假设 scripts 在扩展根目录下
const outName = 'selection-recorder.zip';
const outPath = path.resolve(root, '..', outName);

console.log('扩展根目录：', root);
console.log('输出 ZIP：', outPath);

const output = fs.createWriteStream(outPath);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', function () {
  console.log('打包完成，字节数: ' + archive.pointer());
});

archive.on('warning', function (err) {
  if (err.code === 'ENOENT') console.warn(err);
  else throw err;
});

archive.on('error', function (err) {
  throw err;
});

archive.pipe(output);

// 添加扩展根目录所有文件，但排除 node_modules、.git、scripts
archive.glob('**/*', {
  cwd: root,
  ignore: ['node_modules/**', '.git/**', 'scripts/**', '**/*.DS_Store']
});

archive.finalize();