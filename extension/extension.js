'use strict';

const vscode = require('vscode');
const { spawn } = require('node:child_process');
const { constants, accessSync, chmodSync } = require('node:fs');
const path = require('node:path');

const petKey = 'pixelPerch.companion.v1';

function companion(value) {
    if (value?.version !== 1) return;
    const { name, pixels } = value;
    if (typeof name !== 'string' || !name.trim() || name.length > 12 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name)) return;
    if (pixels !== 'octo' && (typeof pixels !== 'string' || pixels.length !== 4096 ||
        !/^[0-9a-f]+$/.test(pixels) || /^(?:...0)+$/.test(pixels))) return;
    return { version: 1, name: name.trim(), pixels };
}

// One run = two hex digits of length followed by one RGBA4444 pixel.
function fromUri(uri) {
    if (uri.path !== '/adopt' || uri.query.length > 1900) return;
    const params = new URLSearchParams(uri.query);
    const runs = params.get('art');
    if (!runs || (runs !== 'octo' && !/^(?:[0-9a-f]{6})+$/.test(runs))) return;
    let pixels = '';
    if (runs === 'octo') pixels = runs;
    else for (let i = 0; i < runs.length; i += 6) {
        const count = parseInt(runs.slice(i, i + 2), 16);
        if (!count || pixels.length + 4 * count > 4096) return;
        pixels += runs.slice(i + 2, i + 6).repeat(count);
    }
    const hex = params.get('name');
    if (!/^(?:[0-9a-f]{2}){1,36}$/.test(hex || '')) return;
    return companion({ version: 1, name: Buffer.from(hex, 'hex').toString('utf8'), pixels });
}

// The helper knows two composers: iDev's Ducc input and the VS Code Chat input.
function supported(env) {
    return /\bidev\b/i.test(env.appName + ' ' + env.uriScheme) || ['vscode', 'vscode-insiders'].includes(env.uriScheme);
}

// Tell the helper which app to follow: the .app bundle on macOS, the program file on Windows.
function hostApp(windows) {
    if (windows) {
        const exe = typeof process.execPath === 'string' ? path.win32.basename(process.execPath) : '';
        return /^[^\\/:*?"<>|]{1,128}\.exe$/i.test(exe) ? ['--app', exe] : [];
    }
    const root = vscode.env.appRoot;
    if (typeof root !== 'string' || !root) return [];
    const bundle = path.posix.resolve(root, '..', '..', '..');
    return bundle.endsWith('.app') ? ['--app', bundle] : [];
}

function activate(context) {
    const windows = process.platform === 'win32';
    if ((!windows && process.platform !== 'darwin') || !['arm64', 'x64'].includes(process.arch) ||
        !supported(vscode.env)) return;
    const app = hostApp(windows);

    const binary = context.asAbsolutePath(windows ? `bin/OctoAnchor-${process.arch}.exe` : 'bin/OctoAnchor');
    function offset() {
        const value = vscode.workspace.getConfiguration('pixelPerch').get('horizontalOffset', 0);
        return Number.isInteger(value) ? Math.max(-4096, Math.min(4096, value)) : 0;
    }
    let current = companion(context.globalState.get(petKey));
    let child;
    let warned = false;

    function warn(message) {
        if (warned) return;
        warned = true;
        vscode.window.showWarningMessage('Pixel Perch：' + message);
    }

    function stop() {
        const old = child;
        child = undefined;
        if (old) old.kill();
    }

    function update({ focused }) {
        if (!focused) return stop();
        if (child) return;
        try {
            // Some VSIX extractors drop the executable bit on macOS.
            if (!windows) {
                try { accessSync(binary, constants.X_OK); }
                catch { chmodSync(binary, 0o755); }
            }
            const helper = spawn(binary, ['--offset', String(offset()), ...app], {
                stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
                env: {
                    ...(windows ? { SystemRoot: process.env.SystemRoot } : { HOME: process.env.HOME }),
                    ...(current && current.pixels !== 'octo' ? { PIXEL_PERCH_SPRITE: current.pixels } : {})
                }
            });
            child = helper;
            helper.stdin.on('error', err => {
                if (child === helper && err.code !== 'EPIPE') warn('位置更新失败：' + err.message);
            });
            // Save the offset once per completed drag or spring landing.
            let pending = '';
            helper.stdout.setEncoding('utf8');
            helper.stdout.on('data', chunk => {
                const lines = (pending + chunk).split('\n');
                pending = lines.pop();
                for (const line of lines) {
                    if (!/^-?\d+$/.test(line.trim())) continue;
                    const value = Number(line);
                    if (value < -4096 || value > 4096) continue;
                    Promise.resolve(vscode.workspace.getConfiguration('pixelPerch')
                        .update('horizontalOffset', value, vscode.ConfigurationTarget.Global))
                        .catch(err => warn('无法保存伙伴位置：' + err.message));
                }
            });
            helper.once('error', err => {
                if (child !== helper) return;
                child = undefined;
                warn('本地定位组件启动失败：' + err.message);
            });
            helper.once('exit', code => {
                if (child !== helper) return;
                child = undefined;
                if (code === 77) {
                    warn(`需要辅助功能权限来定位输入框。请在“系统设置 → 隐私与安全性 → 辅助功能”中检查 ${vscode.env.appName} 的权限，然后重新加载窗口。`);
                } else if (code !== 0) {
                    warn('本地定位组件已退出，请重新加载窗口。');
                }
            });
        } catch (err) {
            warn('无法启动本地定位组件：' + err.message);
        }
    }

    function handleUri(uri) {
        if (uri.path === '/install') {
            return vscode.window.showInformationMessage(
                'Pixel Perch 已安装。未选择伙伴时克劳德会先陪你；回宠物谷打开已领养伙伴的资料卡即可更换。');
        }
        if (uri.path === '/import') return importPet();
        return adopt(fromUri(uri));
    }

    async function adopt(pet) {
        if (!pet) return vscode.window.showWarningMessage('伙伴数据无效，请从宠物谷重新导出。');
        const choice = await vscode.window.showInformationMessage(`让「${pet.name}」陪你工作吗？`,
            { modal: true, detail: '仅替换本机的桌面伙伴，不会改变宠物谷存档。' }, '带到聊天框');
        if (choice !== '带到聊天框') return;
        try {
            await context.globalState.update(petKey, pet);
            current = pet;
            stop();
            update(vscode.window.state);
        } catch {
            vscode.window.showWarningMessage('未能保存伙伴，请稍后重试。');
        }
    }

    async function importPet() {
        const paths = await vscode.window.showOpenDialog({ canSelectMany: false, canSelectFolders: false,
            filters: { 'Pixel Perch': ['perch'] }, openLabel: '导入伙伴' });
        if (!paths?.length) return;
        let pet;
        try {
            const file = paths[0];
            if (file.scheme === 'file' && (await vscode.workspace.fs.stat(file)).size <= 8192) {
                const bytes = await vscode.workspace.fs.readFile(file);
                if (bytes.length <= 8192) pet = companion(JSON.parse(Buffer.from(bytes).toString('utf8')));
            }
        } catch { /* Show the same message for unreadable and invalid files. */ }
        return adopt(pet);
    }

    context.subscriptions.push(vscode.commands.registerCommand('pixelPerch.import', importPet),
        vscode.window.registerUriHandler({ handleUri }),
        vscode.window.onDidChangeWindowState(update),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration('pixelPerch.horizontalOffset') && child?.stdin.writable) {
                child.stdin.write(offset() + '\n');
            }
        }), { dispose: stop });
    update(vscode.window.state);
}

module.exports = { activate };
