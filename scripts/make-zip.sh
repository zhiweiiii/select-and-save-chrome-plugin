#!/usr/bin/env bash
# 用法: 在扩展根目录外或者内都可运行，脚本会把当前目录打包为 selection-recorder.zip 放到上级目录
# 示例: ./scripts/make-zip.sh

set -e

EXT_NAME="selection-recorder"
OUT_DIR=".."
OUT_ZIP="${OUT_DIR}/${EXT_NAME}.zip"
ROOT_DIR="$(cd "$(dirname "$0")/.."; pwd)"

echo "打包扩展（根目录: ${ROOT_DIR}）到 ${OUT_ZIP} ..."

# 进入扩展根目录再打包，排除 node_modules、.git 和临时文件
cd "${ROOT_DIR}"
if command -v zip >/dev/null 2>&1; then
  zip -r -X "${OUT_ZIP}" . -x "node_modules/*" ".git/*" "scripts/*" "*.DS_Store"
else
  echo "未检测到 zip 命令，请安装 zip 或使用其它脚本（如 PowerShell 或 Node）"
  exit 2
fi

echo "打包完成：${OUT_ZIP}"