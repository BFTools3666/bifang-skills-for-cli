import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { check, hostPlatform, initialize, validateOptions } from './.agents/skills/desktop-add-cli-adapter/scripts/workspace.mjs';

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { 'rust-core': { type: 'string' } },
  });
  const [action, destination, projectId] = positionals;
  if (!destination || !['create', 'check'].includes(action) || positionals.length !== (action === 'create' ? 3 : 2)) {
    throw new Error('用法：node scaffold.mjs create <目录> <项目 ID> | check <目录> [--rust-core <能力包目录>]');
  }
  const rust = values['rust-core'] ?? fileURLToPath(new URL('../bifang-skills-for-rust/', import.meta.url));
  const skillResource = (id, relative) => {
    if (id !== 'rust.core') throw new Error('独立脚手架未提供能力：' + id);
    return pathToFileURL(path.resolve(rust, '.agents/skills/bifang-rust-core', relative));
  };
  const root = path.resolve(destination);
  const context = { root, skillResource };
  if (action === 'create') {
    context.identity = { projectId, targetPlatforms: [hostPlatform] };
    validateOptions(context);
    if (!fs.existsSync(skillResource('rust.core', 'scripts/workspace.mjs'))) throw new Error('找不到共享 Rust 工作区脚本');
    fs.mkdirSync(root);
    await initialize(context);
  }
  process.stdout.write(JSON.stringify(await check(context), null, 2) + '\n');
} catch (error) {
  process.stderr.write('Rust CLI: ' + error.message + '\n');
  process.exitCode = 1;
}
