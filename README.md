# 暗影防线 · iOS 原生 `.ipa` 云端打包工程

本目录是《暗影防线》的原生 iOS 打包工程，专为 **只有 Windows 电脑、没有 Mac、没有 $99 苹果开发者账号** 的玩家准备：

1. 将本目录（`ios_ipa_project/` 里的全部文件，注意包含 `.github/workflows/build-ios-ipa.yml`）推送到你自己的 GitHub 仓库（公开或私有仓库都可以）。
2. GitHub 免费的云端 Mac（`macos-latest`）会自动编译并打包出 `ShadowDefense-unsigned.ipa`。
3. 在 GitHub 仓库顶部点 **Actions** → 点最新一条绿色勾记录 → 下载底部的 **`ShadowDefense-unsigned-ipa`** 压缩包，解压得到 `ShadowDefense-unsigned.ipa`。
4. 把 `.ipa` 传到 iPhone 13，通过 **AltStore** 安装即可完全离线游玩！

## 后续更新画质或数值

在上一级目录双击 **`同步最新暗影防线.bat`**，会自动更新本目录下的 `www/`，重新推送到 GitHub 即可自动打出新版 `.ipa`。

详细图文式小白教程请查看上一级目录的 `iPhone独立运行指南.md`。
