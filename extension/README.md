# Pixel Perch · 宠物谷

把在宠物谷领养的克劳德、灰豆、麦芽或自己制作的像素伙伴带到 VS Code 的 Chat 输入框上。默认是克劳德。伙伴可以点击小跳、长按蓄力弹跳或左右拖动。遇到菜单、补全列表、对话框或通知遮挡输入区时会暂时躲开。

适配 VS Code 桌面版，保留 iDev 的 Ducc 输入框兼容。VS Code Insiders 可加载扩展，但尚未真机验证；网页的「带去 VS Code」默认唤起稳定版。

## 安装与召唤

1. 从 [GitHub Releases](https://github.com/skz4ra/pixel-perch/releases/latest) 下载 `pixel-perch-<版本>.vsix`。在 VS Code 扩展面板右上角「…」菜单选「从 VSIX 安装…」，或在命令面板执行「扩展: 从 VSIX 安装…」。VS Code 自带的扩展市场里搜不到它。扩展 ID 为 `skz4ra.pixel-perch`。
2. 在已信任的工作区打开 Chat 视图（Mac ⌃⌘I，Windows Ctrl+Alt+I）。Mac 需在「系统设置 → 隐私与安全性 → 辅助功能」为 Visual Studio Code 开启权限，然后重新加载窗口。
3. 在[宠物谷](https://skz4ra.github.io/pixel-perch/)点一只已领养的伙伴，点「带去 VS Code」，允许浏览器打开 VS Code 并确认更换。图案复杂时网页会同时下载 `.perch` 文件，在命令面板执行 `Pixel Perch: 导入伙伴` 选择它即可。

伙伴文件只含版本、昵称和像素（克劳德用内置标识）。扩展只在手动选择时读取该文件，确认后将伙伴存入本机扩展状态，不同步游戏进度。切换时请以当前窗口为准，其他已打开窗口可重新加载。禁用或卸载请在扩展列表搜索 Pixel Perch。

## 趴在哪里

伙伴趴在 Chat 输入框的上沿，输入框上方有紧贴的提示条时会趴到提示条上。已在 macOS 的 VS Code 1.148 侧栏 Chat 验证。底部面板、编辑器区或多个 Chat 并排时也会尝试跟随当前聚焦的输入框，但这些布局尚未逐一验证。

## 调整位置

点一下伙伴，它会往上跳约 14 像素再落回原位，不改变保存的位置。按住超过 0.3 秒会压扁蓄力，松手后朝空位更大的一侧弹出去，落点会被记住。按下后 0.3 秒内移动超过 3 像素算拖动。

直接按住伙伴左右拖动即可，松开后写入下面的设置项，下次打开保持不变。拖动只改水平位置，不会离开输入框上沿；如果落点被按钮挡住，会自动挪到最近的空位。伙伴身体覆盖的 42×30 区域会接住鼠标，不再点到下方的界面。

也可以打开用户设置，搜索 `pixelPerch.horizontalOffset`，输入整数。`-100` 向左，`0` 居中，`100` 向右，单位为逻辑像素。以输入框中心为基准，超出范围时停在最近的可用位置。修改后自动生效，无需重启。也可在用户设置 JSON 中配置：

```json
"pixelPerch.horizontalOffset": 100
```

## 平台和权限

- macOS 13+，Apple Silicon 或 Intel。使用系统辅助功能定位；如未授权，按提示在「系统设置 → 隐私与安全性 → 辅助功能」检查编辑器的权限，重新加载窗口。无需屏幕录制权限。
- Windows 10 22H2 / 11，x64 或 ARM64。使用 Windows UI Automation 和 Win32 系统组件。Windows 端在 VS Code 里的显示尚未经过真机验证。
- 两端是同一份安装包。用户不需要额外安装 Node、Python、Swift、Zig 或编译工具。此包为本地构建，未做商店签名、Apple 公证或 Windows 发行者签名；请遵守所在组织的软件安装策略。

## 工作方式

VS Code 没有让扩展在 Chat 输入框上挂载装饰的接口。插件仅在编辑器窗口聚焦时启动包内对应的本机组件，读取界面结构与位置，用透明窗口绘制角色，角色以外的区域不拦截鼠标。组件只跟随启动它的那个编辑器。在 macOS 上，组件会通过 Electron 提供给辅助工具的 `AXManualAccessibility` 开关，让编辑器公开界面结构；该开关在编辑器退出后失效。窗口失焦、停用或卸载时停止。不读取聊天文字、选区、账户或工作区文件内容，不截屏，不监听键盘，不联网，不改编辑器安装文件。定位依赖 VS Code 1.148 Chat 视图的界面结构（`interactive-input-part`、`chat-input-container`），界面变化或系统不提供控件信息时可能无法显示。

## 从源码构建（仅开发者）

在装有 Xcode Command Line Tools、Node、Python 3 和 Pillow 的 Mac 上，运行 `python3 -I -B build.py <新的输出目录> <Zig 0.14.1 可执行文件绝对路径>`。构建过程包含 JS、跨平台几何、Mac 原生及 VSIX 文件结构测试。Windows 的 C 组件由 Zig 交叉编译。构建不自动安装或发布。

在 Mac 上可以用 `bin/OctoAnchor --probe --app "/Applications/Visual Studio Code.app"` 检查当前打开的 Chat 输入框能否识别。
