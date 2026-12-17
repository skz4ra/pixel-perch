'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const source = fs.readFileSync(__dirname + '/extension.js', 'utf8');
const key = 'pixelPerch.horizontalOffset';

function host(platform, arch, appName = 'iDev', extra = {}) {
    const calls = [], subscriptions = [], warnings = [], saved = [];
    let focus, change, offset = -80, handler, read, file, answer, stored;
    const prompts = [];
    const vscode = {
        ConfigurationTarget: { Global: 1 },
        env: { appName, uriScheme: extra.uriScheme ?? appName.toLowerCase(), appRoot: extra.appRoot },
        commands: { registerCommand(id, fn) {
            assert.equal(id, 'pixelPerch.import'); read = fn; return { dispose() {} };
        } },
        window: {
            registerUriHandler(value) { handler = value; return { dispose() {} }; },
            showOpenDialog() { return [{ scheme: 'file' }]; },
            showInformationMessage(msg) { prompts.push(msg); return answer; },
            state: { focused: false },
            onDidChangeWindowState(fn) { focus = fn; return { dispose() {} }; },
            showWarningMessage(text) { warnings.push(text); }
        },
        workspace: {
            fs: { stat: () => ({ size: file.length }), readFile: () => file },
            getConfiguration(section) {
                return {
                    get(name, fallback) { return section + '.' + name === key ? offset : fallback; },
                    update(name, value, target) { saved.push([section + '.' + name, value, target]); return Promise.resolve(); }
                };
            },
            onDidChangeConfiguration(fn) { change = fn; return { dispose() {} }; }
        }
    };
    const modules = {
        vscode,
        'node:fs': { constants: fs.constants, accessSync() {} },
        'node:child_process': {
            spawn(path, args, opts) {
                const proc = Object.assign(new EventEmitter(), {
                    path, args, opts, stdin: new PassThrough(), stdout: new PassThrough(), kill() { this.killed = true; }
                });
                calls.push(proc);
                return proc;
            }
        }
    };
    const mod = { exports: {} };
    vm.runInNewContext(source, { Buffer, URLSearchParams, module: mod, process: { platform, arch, execPath: extra.execPath, env: { HOME: '/home', SystemRoot: 'C:\\Windows' } },
        require: id => modules[id] || require(id) });
    mod.exports.activate({ subscriptions, globalState: {
        get() { return stored; }, update(key, value) { stored = value; }
    }, asAbsolutePath: s => '/My Extensions/' + s });
    return {
        calls, warnings, saved, prompts,
        import(data) { file = Buffer.from(data); return read(); },
        summon(query) { return handler.handleUri({ path: '/adopt', query }); },
        install() { return handler.handleUri({ path: '/install', query: '' }); },
        importUri() { return handler.handleUri({ path: '/import', query: '' }); },
        setFile(data) { file = Buffer.from(data); },
        accept() { answer = '带到聊天框'; },
        focus(focused) { vscode.window.state.focused = focused; focus?.({ focused }); },
        update(value, setting = key) { offset = value; change?.({ affectsConfiguration: k => k === setting }); },
        dispose() { subscriptions.forEach(s => s.dispose()); }
    };
}

test('settings expose a numeric center offset', () => {
    const def = require('./package.json').contributes?.configuration?.properties?.[key];
    assert.equal(def?.default, 0);
    assert.equal(def.type, 'integer');
    assert.ok(def.minimum <= -100 && def.maximum >= 100);
});

test('install link announces readiness without changing the companion', async () => {
    const h = host('darwin', 'arm64');
    h.focus(true);
    await h.install();
    assert.equal(h.warnings.length, 0);
    assert.equal(h.prompts.length, 1);
    assert.match(h.prompts[0], /已安装/);
    assert.equal(h.calls.length, 1);
    h.dispose();
});

test('import link opens the companion file flow', async () => {
    const h = host('darwin', 'arm64');
    h.focus(true);
    h.accept();
    h.setFile(JSON.stringify({ version: 1, pixels: 'c30f'.repeat(1024), name: '芋圆' }));
    await h.importUri();
    assert.equal(h.warnings.length, 0);
    assert.match(h.prompts[0], /芋圆/);
    h.dispose();
});

for (const [os, cpu, file] of [
    ['darwin', 'arm64', 'OctoAnchor'], ['darwin', 'x64', 'OctoAnchor'],
    ['win32', 'x64', 'OctoAnchor-x64.exe'], ['win32', 'arm64', 'OctoAnchor-arm64.exe']
]) {
    test(`${os}-${cpu}: correct binary, live offset, single process and cleanup`, () => {
        const h = host(os, cpu);
        assert.equal(h.calls.length, 0);
        h.focus(true); h.focus(true);
        assert.equal(h.calls.length, 1);
        const proc = h.calls[0];
        assert.equal(proc.path, '/My Extensions/bin/' + file);
        assert.deepEqual([...proc.args], ['--offset', '-80']);
        assert.equal(proc.opts.stdio[0], 'pipe');
        h.update(90, 'editor.fontSize');
        assert.equal(proc.stdin.read(), null);
        h.update(100); h.update('invalid'); h.update(-10000);
        assert.equal(proc.stdin.read().toString(), '100\n0\n-4096\n');
        assert.equal(h.calls.length, 1);
        h.focus(false);
        assert.equal(proc.killed, true);
        h.update(120); h.focus(true);
        assert.deepEqual([...h.calls[1].args], ['--offset', '120']);
        proc.emit('exit', 1);
        h.dispose();
        assert.equal(h.calls[1].killed, true);
        assert.deepEqual(h.warnings, []);
    });
}

test('a finished drag is saved as the user offset; junk lines are ignored', async () => {
    const h = host('win32', 'x64');
    h.focus(true);
    const out = h.calls[0].stdout;
    out.write('-37\n12'); out.write('0\nnoise\n99999\n1.5\n');
    await new Promise(r => setImmediate(r));
    assert.deepEqual(h.saved, [[key, -37, 1], [key, 120, 1]]);
    assert.equal(h.calls[0].opts.stdio[1], 'pipe');
    h.dispose();
});

test('VS Code runs the helper and names its own app', () => {
    const mac = host('darwin', 'arm64', 'Visual Studio Code', {
        uriScheme: 'vscode', appRoot: '/Applications/Visual Studio Code.app/Contents/Resources/app' });
    mac.focus(true);
    assert.deepEqual([...mac.calls[0].args], ['--offset', '-80', '--app', '/Applications/Visual Studio Code.app']);
    const win = host('win32', 'x64', 'Visual Studio Code', {
        uriScheme: 'vscode-insiders', execPath: 'C:\\Users\\a\\AppData\\Local\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe' });
    win.focus(true);
    assert.deepEqual([...win.calls[0].args], ['--offset', '-80', '--app', 'Code - Insiders.exe']);
    // Without a recognizable app location the helper keeps its iDev default.
    const odd = host('darwin', 'arm64', 'Visual Studio Code', { uriScheme: 'vscode', appRoot: '/opt/code/resources/app' });
    odd.focus(true);
    assert.deepEqual([...odd.calls[0].args], ['--offset', '-80']);
    for (const h of [mac, win, odd]) h.dispose();
});

test('no helper in another editor or unsupported OS', () => {
    for (const h of [host('linux', 'x64'), host('win32', 'ia32'), host('darwin', 'arm64', 'Code'),
                     host('darwin', 'arm64', 'Cursor', { uriScheme: 'cursor' })]) {
        h.focus(true); assert.equal(h.calls.length, 0);
    }
});

for (const platform of ['darwin', 'win32']) {
    test(`${platform}: confirm before switching, import a custom pet, summon and restore`, async () => {
        const h = host(platform, 'arm64');
        h.focus(true);
        const name = Buffer.from('年糕').toString('hex');
        const art = 'ff0000'.repeat(4) + '04ffff';
        await h.summon(`name=${name}&art=${art}`);
        assert.equal(h.calls.length, 1);
        assert.match(h.prompts[0], /年糕/);
        h.accept();
        await h.summon(`name=${name}&art=${art}`);
        assert.ok(h.calls[0].killed);
        assert.equal(h.calls[1].opts.env.PIXEL_PERCH_SPRITE, '0000'.repeat(1020) + 'ffff'.repeat(4));
        const pixels = 'c30f'.repeat(1024);
        await h.import(JSON.stringify({ version: 1, pixels, name: '芋圆' }));
        h.focus(false); h.focus(true);
        assert.equal(h.calls.at(-1).opts.env.PIXEL_PERCH_SPRITE, pixels);
        await h.summon(`name=${name}&art=octo`);
        assert.equal(h.calls.at(-1).opts.env.PIXEL_PERCH_SPRITE, undefined);
        const count = h.calls.length;
        for (const invalid of ['00face', art+'01ffff', '01ffff', 'ff0000'.repeat(4)+'040000']) {
            await h.summon(`name=${name}&art=${invalid}`);
        }
        for (const invalid of ['bad', ' '.repeat(9000), JSON.stringify({ version: 1, name: 'x', pixels: '0000'.repeat(1024) })]) {
            await h.import(invalid);
        }
        assert.equal(h.warnings.length, 7);
        assert.equal(h.calls.length, count);
        h.dispose();
    });
}
