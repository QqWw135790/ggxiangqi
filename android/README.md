# 暮光棋室 · Android

[下载正式版 APK](https://github.com/QqWw135790/ggxiangqi/releases/latest/download/ggxiangqi.apk) · [所有版本和校验文件](https://github.com/QqWw135790/ggxiangqi/releases)

需要 Android 8.0（API 26）或以上、支持 OpenGL ES 3 的设备和可运行 WebGL 2、模块 Worker、WebAssembly 的新版 Android System WebView。遇到加载问题时先更新系统 WebView。首次安装时，安卓可能提示为当前浏览器或文件管理器允许安装应用。

应用内置棋室资源和 gpt 6.2 astra，使用本地 HTTPS 源加载，未申请联网或共享存储权限。通过系统文件选择器导入 Bot 或导出示例。返回键依次关闭弹窗、退出对局、退出应用。旋转屏幕保留棋局，切到后台时暂停。应用进程结束后不会保存棋局和外部 Bot。

## 编译与验证

使用 Linux、Node.js 24、JDK 21、zip、OpenSSL 和 Android SDK，设置 `ANDROID_HOME`。在仓库根目录运行以下命令。

```sh
sdkmanager 'platforms;android-35' 'build-tools;35.0.0'
npm ci
npm run test:unit
npm run android
adb install android/out/ggxiangqi.apk
```

脚本先构建 Vite 前端，再通过 AAPT2、javac、D8 和 zipalign 打包，最后用 apksigner 签名和验签。输出在 `android/out/`，使用 `sha256sum -c ggxiangqi.apk.sha256` 校验。默认版本号取自 package.json，版本代码取自 2024 年元旦起的秒数，可用 VERSION_NAME 和 VERSION_CODE 指定。

## GitHub Actions 和签名

- 推送到 main 或在 main 手动运行 Android APK 工作流时，自动发布预览版到 GitHub Releases。预览版包名为 `com.ggxiangqi.app.preview`，每次构建使用不同临时签名，更新前需先卸载旧预览版。可与正式版并存。
- 将原正式签名库（PKCS12、别名 ggxiangqi）和密码分别配置为仓库 Actions Secrets 后，推送版本标签（如 v1.0.1）即可自动发布正式版 `com.ggxiangqi.app`。标签只使用可信提交。未配置密钥时，标签构建仅保存未签名产物，供持有者离线签名。
- 正式版证书 SHA-256 为 `d46f174336b68a8462402964d354a038f474b9c9ab9e6ff16480472943bee622`。更新须使用原签名库。请妥善备份签名库和密码，不要将它们上传到仓库、日志或 Releases。

持有密钥的管理员可以从私人目录配置 Secrets。以下命令假定签名库和密码文件在当前目录，密码文件只含一行密码。

```sh
base64 -w0 ggxiangqi.p12 | gh secret set ANDROID_KEYSTORE_BASE64 -R QqWw135790/ggxiangqi
gh secret set ANDROID_KEYSTORE_PASSWORD -R QqWw135790/ggxiangqi < password
```

在仓库根目录本地构建正式版时，将 ANDROID_KEYSTORE 设为签名库的绝对路径，从安全位置导出 ANDROID_KEYSTORE_PASSWORD，随后运行以下命令。

```sh
bash android/build.sh release
bash android/sign.sh release
```
