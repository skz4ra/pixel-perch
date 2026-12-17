# Pixel Perch · 宠物谷

在带画框的像素地图里逛宠物谷。伙伴沿小路来玩，待一会儿再自行离开；点地图里的伙伴可以看性格、爱好和口头禅，在资料卡里改个名字就能留下。

- 480×312 的地图保留浅水、花圃和树下秋千。青蛙会走进浅水，其他伙伴会在岸上散步或进屋休息。来客自然出现和离开，不弹通知，也不列名单。
- 圣诞雪谷、春节灯会和万圣南瓜夜按本机日期切换整张场景。点时间旁的场景名可以手动预览，不改变限定来客的到访时间；留下的伙伴节后仍住在谷里。
- 每份存档最多留下 12 只，同外观可以养多只。个体性格和口头禅随领养保存；临时来客不占名额。进度只保存在当前浏览器和站点。
- 每只新住下的伙伴都会写一封信。来信时地图上方会短暂飘过一行提示，点它能直接拆信。错过了就点小屋旁露出信纸的邮筒。新来客走进山谷时，小脚印会捎来一句悄悄话。没拆过的信封上有红色封蜡。伙伴们偶尔轮流捎来问候，圣诞、春节和万圣节会寄手绘贺卡。来信只保存在本机浏览器，切换地图预览不会触发寄信。
- 第一次进谷就会收到宠物谷邮局的「带伙伴去 VS Code · 安装须知」，可从信箱或伙伴资料重读。伙伴的手写信和贺卡单独保存。
- 点小屋旁的画板可以选图或手绘，点时间旁的场景名可切换天气。天气默认跟随本地，首次打开会请求定位，不允许时用上海天气；选固定天气后不再定位。点已领养伙伴，在资料里选「带去 VS Code」即可带到 Chat 输入框旁。只逛宠物谷不需要安装扩展。
- 图片在本机处理。只有主动点「带去 VS Code」才会传送昵称与像素。图案过长时这一步会生成 `.perch` 供 VS Code 导入，文件不含养成记录。
- 单人游戏，不上传宠物，无需账号。

**在线试玩：** <https://skz4ra.github.io/pixel-perch/> · **VS Code 扩展：** [下载 .vsix](https://github.com/skz4ra/pixel-perch/releases/latest)，[安装与权限说明](extension/README.md) · [版本记录](CHANGELOG.md)

## 目录

| 目录 | 内容 |
| --- | --- |
| `extension/` | 扩展入口、macOS Swift / Windows C 原生组件、构建和自检。扩展 ID 为 `skz4ra.pixel-perch`。 |
| `web/` | 宠物谷静态文件，入口是 `index.html`。`engine.js` 用本地 Phaser Canvas 绘制角色动作，`phaser.js` 是含 MIT 授权的 Phaser 3.90.0；`Meadow` 继续管理路线和小屋。`themes.js` 与 `events.js` 负责节日地图和来客，`collect.js` 负责自然偶遇，`home.js` 保存个体资料并读取旧档。 |
| `scripts/` | 生成独立 HTML 预览与像素地图素材。 |
| `tests/` | 伙伴行为、浏览器交互、安装包升级和原生遮挡测试。 |

## 本地预览与测试

直接用浏览器打开 `web/index.html` 或离线预览即可玩游戏；地图默认跟随本地天气：首次打开请求浏览器定位，不允许时查询上海天气，查询失败时使用山谷模拟天气；选择固定天气后会记住，不再定位。点击已领养伙伴，再点「带去 VS Code」即可唤起 VS Code；安装与权限说明也可以在地图的信箱中查看。

在仓库根目录执行。Node 测试只用内置模块；浏览器测试需要 Python 3、Playwright 和 Chromium。

```sh
node --test extension/extension.test.js tests/*.test.js
python3 -I -B tests/bundle_test.py
mkdir -p build
python3 -I -B scripts/preview.py build/living-valley-local.html
python3 -I -B scripts/preview.py --site build/living-valley-local-site
python3 -I -B tests/engine_test.py web build/living-valley-local.html build/living-valley-local-site
python3 -I -B tests/events_test.py web build/living-valley-local.html build/living-valley-local-site
python3 -I -B tests/valley_test.py web
python3 -I -B tests/valley_test.py build/living-valley-local.html
python3 -I -B tests/cottage_test.py
python3 -I -B tests/preview_test.py build/living-valley-local.html
python3 -I -B tests/install_test.py build/living-valley-local-site
python3 -I -B tests/performance.py build/living-valley-local-site
```

用浏览器打开生成的 `build/living-valley-local.html`。如果输出路径已存在，请改用新路径，并把测试参数指向新产物。`python3 -I -B scripts/valley.py build/art` 需要 Pillow，会在**新目录**生成底图和伙伴素材供比较，不会改动 `web/`。`python3 -I -B scripts/generate_assets.py` 同样需要 Pillow，以 `web/valley.png` 为底图生成节日地图，并生成星灵与异色素材（覆盖同名文件）。

## 构建与发布验证

在安装了 Xcode Command Line Tools、Node、Python 3、Pillow 和 Zig 0.14.1 的 Mac 上执行：

```sh
python3 -I -B extension/build.py build/extension /path/to/zig
python3 -I -B tests/overlay/fixture.py
```

构建需要新的输出目录，包含 macOS 双架构与 Windows x64、ARM64 组件检查。遮挡测试需辅助功能权限，使用独立 Chromium 窗口，不操作编辑器里的真实对话。交叉构建不能代替 Windows 真机回归。

站点部署使用 `--site` 生成新目录，保持脚本、样式和地图分离，脚本和样式地址带内容摘要；仅部署该目录到同一 HTTPS 路径。推送到 `main` 后，[GitHub Actions](.github/workflows/pages.yml) 会用同一命令构建并发布到 GitHub Pages。本地双击请选单文件 HTML。输出文件或目录必须不存在，父目录需已创建。页面不提供安装包下载；扩展从 GitHub Releases 下载 `.vsix` 安装，网页用 `vscode://skz4ra.pixel-perch/adopt?…` 唤起 VS Code。

```sh
python3 -I -B scripts/preview.py build/Pixel-Perch.html
python3 -I -B scripts/preview.py --site build/site
python3 -I -B tests/install_test.py build/site
python3 -I -B tests/events_test.py build/site
python3 -I -B tests/valley_test.py build/Pixel-Perch.html
python3 -I -B tests/preview_test.py build/Pixel-Perch.html
python3 -I -B tests/cottage_test.py build/Pixel-Perch.html
```

正式发布前单独核对扩展构建包摘要，并在目标站点验证桌面 URI 唤起与文件导入。测试不通过真实站点分发文件。不要提交 VSIX、发行 HTML 或构建目录。

## 许可

[MIT](LICENSE)。`web/phaser.js` 是 Phaser 3.90.0，保留其自带的 MIT 授权声明。
