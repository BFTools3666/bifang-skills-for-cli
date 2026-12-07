import fs from 'node:fs';
import path from 'node:path';

const neutral = new URL('../../desktop-add-cli-adapter/assets/example_tool_cli/src/', import.meta.url);

export function cliJsonSmoke({ root, entry, core, projectId, skillResource }) {
  const config = path.join(root, 'cli-smoke.json');
  const stat = fs.lstatSync(config, { throwIfNoEntry: false });
  if (stat) {
    if (!stat.isFile() || stat.size > 16 * 1024) throw new Error('cli-smoke.json 必须是普通的 JSON 文件');
    const value = JSON.parse(fs.readFileSync(config, 'utf8'));
    const args = value?.args;
    if (!Array.isArray(args) || Object.keys(value).length !== 1 || args.length > 32 ||
        !args.includes('--json') || args.some(arg => typeof arg !== 'string' || !arg.length || arg.length > 256 || /[\u0000-\u001f]/u.test(arg))) {
      throw new Error('cli-smoke.json 必须用 args 声明含 --json 的只读命令参数');
    }
    return { source: 'project', args };
  }

  // Older products have no probe configuration. Only run the known neutral command on the original template.
  const coreEntry = core?.targets.find(target => target.kind.includes('lib'))?.src_path;
  if (!coreEntry || path.basename(entry) !== 'main.rs') return;
  const directory = path.dirname(entry);
  const seed = skillResource('rust.core', 'assets/core-workspace/example_tool_core/src/lib.rs');
  const sources = [[entry, new URL('main.rs', neutral)], [path.join(directory, 'adapter.rs'), new URL('adapter.rs', neutral)],
    [coreEntry, seed]];
  const matches = sources.every(([file, template]) => {
    const expected = fs.readFileSync(template, 'utf8').replaceAll('example_tool', projectId);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > Buffer.byteLength(expected.replaceAll('\n', '\r\n'))) return false;
    const actual = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    return actual === expected || actual === expected.replace('CARGO_BIN_NAME', 'CARGO_PKG_NAME');
  });
  if (matches) return { source: 'scaffold', args: ['scaffold', 'status', '--json'] };
}

export function jsonSmokeCommand(bytes) {
  const fail = () => { throw new Error('CLI 归档只读探测未返回有效的成功 JSON 信封'); };
  let result;
  try {
    if (bytes.at(-1) !== 0x0a || bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) fail();
    result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    fail();
  }
  const { meta } = result ?? {};
  if (result?.ok !== true || result.error !== null || typeof result.data !== 'object' ||
      typeof meta?.schemaVersion !== 'string' || !meta.schemaVersion || typeof meta.command !== 'string' || !meta.command ||
      typeof meta.timestamp !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/u.test(meta.timestamp) ||
      !Number.isFinite(Date.parse(meta.timestamp))) fail();
  return meta.command;
}
