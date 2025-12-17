#!/bin/bash

# Active Tab History - Build Script
# Chrome拡張機能のzipファイルを生成します

set -e

# 出力ディレクトリ
BUILD_DIR="build"
ZIP_NAME="active-tab-history.zip"

# クリーンアップ
echo "Cleaning up previous build..."
rm -rf "$BUILD_DIR"
rm -f "$ZIP_NAME"

# 一時ビルドディレクトリを作成
echo "Creating build directory..."
mkdir -p "$BUILD_DIR"

# 必要なファイルをコピー
echo "Copying files..."
cp manifest.json "$BUILD_DIR/"
cp background.js "$BUILD_DIR/"
cp sidepanel.html "$BUILD_DIR/"
cp sidepanel.css "$BUILD_DIR/"
cp sidepanel.js "$BUILD_DIR/"

# _localesディレクトリをコピー
cp -r _locales "$BUILD_DIR/"

# iconsディレクトリが存在すればコピー
if [ -d "icons" ]; then
  cp -r icons "$BUILD_DIR/"
else
  echo "Warning: icons directory not found"
fi

# zipファイルを作成
echo "Creating zip file..."
cd "$BUILD_DIR"
zip -r "../$ZIP_NAME" . -x "*.DS_Store"
cd ..

# ビルドディレクトリを削除
echo "Cleaning up build directory..."
rm -rf "$BUILD_DIR"

echo "Build complete: $ZIP_NAME"
echo "File size: $(du -h "$ZIP_NAME" | cut -f1)"
