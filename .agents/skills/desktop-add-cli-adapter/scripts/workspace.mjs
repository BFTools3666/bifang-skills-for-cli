import fs from 'node:fs';
import path from 'node:path';

const platforms = ['macos', 'windows', 'linux'];
const template = new URL('../assets/', import.meta.url);
export const hostPlatform = { darwin: 'macos', win32: 'windows', linux: 'linux' }[process.platform];

const crateName = projectId => projectId.endsWith('_cli') ? projectId : projectId + '_cli';

function sharedWorkspace(skillResource) {
  return import(skillResource('rust.core', 'scripts/workspace.mjs').href);
}

export function validateOptions({ identity, options = {} }) {
  const { projectId, targetPlatforms } = identity;
  if (!/^[a-z][a-z0-9_]{0,47}$/u.test(projectId ?? '')) throw new Error('CLI 需要有效的项目 ID');
  if (!Array.isArray(targetPlatforms) || !targetPlatforms.length ||
      new Set(targetPlatforms).size !== targetPlatforms.length ||
      targetPlatforms.some(platform => !platforms.includes(platform))) {
    throw new Error('CLI 目标平台需从 macos、windows 和 linux 中选择');
  }
  if (Object.keys(options).length) throw new Error('Rust CLI 创建不接受额外选项');
}

export async function initialize({ root, identity, options, skillResource }) {
  validateOptions({ identity, options });
  if (fs.readdirSync(root).length) throw new Error('CLI 初始化需要空项目目录');
  const { projectId, targetPlatforms } = identity;
  const packageName = crateName(projectId);
  const files = ['Cargo.toml', 'src/adapter.rs', 'src/main.rs', 'tests/cli.rs']
    .map(file => [file, fs.readFileSync(new URL('example_tool_cli/' + file, template), 'utf8')
      .replaceAll('example_tool', projectId)
      .replaceAll('bifang_template_cli_package', packageName)
      .replaceAll('bifang_template_cli_binary', packageName)
      .replace('target-platforms = []', 'target-platforms = ' + JSON.stringify(targetPlatforms))]);
  for (const [name, content] of files) {
    const destination = path.join(root, name);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content, { flag: 'wx' });
  }
  if (skillResource) {
    const ignore = new URL('assets/core-workspace/.gitignore', skillResource('rust.core', 'SKILL.md'));
    if (fs.lstatSync(ignore, { throwIfNoEntry: false })?.isFile()) {
      fs.copyFileSync(ignore, path.join(root, '.gitignore'), fs.constants.COPYFILE_EXCL);
    }
  }
  fs.writeFileSync(path.join(root, 'cli-smoke.json'), JSON.stringify({ args: ['scaffold', 'status', '--json'] }, null, 2) + '\n',
    { flag: 'wx' });
  return { member: '.', packageName, binary: packageName, platforms: identity.targetPlatforms };
}

export async function cliWorkspace({ root, skillResource, rustAdapterBinding }) {
  root = fs.realpathSync(root);
  if (rustAdapterBinding) {
    const { binary, data, manifestPath, member, targetPlatforms, workspaceRoot } = rustAdapterBinding;
    const entry = member.targets.find(target => target.name === binary && target.kind.includes('bin'))?.src_path;
    return { facts: { 'target-platforms': targetPlatforms }, member, binary, entry, manifestPath, data, workspaceRoot };
  }
  const shared = await sharedWorkspace(skillResource);
  const { facts, members, core, data, workspaceRoot } = shared.workspace(root);
  const projectId = facts['project-id'];
  const expected = crateName(projectId);
  const member = members.find(pkg => pkg.name === expected) ?? members.find(pkg => pkg.name === projectId + '_cli');
  const bins = member?.targets.filter(target => target.kind.includes('bin')) ?? [];
  const binary = bins.find(target => target.name === member?.name) ?? bins.find(target => target.name === expected);
  if (!facts.interfaces.includes('cli') || !member || !binary) {
    throw new Error('项目缺少 Rust CLI 二进制或接口元数据');
  }
  if (core) {
    if (!member.dependencies.some(dep => dep.name === core.name)) {
      throw new Error('项目缺少共享核心依赖：' + core.name);
    }
    if (member.version !== core.version) throw new Error('CLI 版本与共享核心不一致');
  }
  const manifestPath = path.relative(root, member.manifest_path).split(path.sep).join('/');
  if (manifestPath.startsWith('../') || path.isAbsolute(manifestPath)) throw new Error('CLI 清单必须位于项目目录内');
  return { facts, member, binary: binary.name, entry: binary.src_path, manifestPath, core, data, workspaceRoot, shared };
}

export async function check(context) {
  const { facts, member, binary, manifestPath, core } = await cliWorkspace(context);
  const manifest = ['--manifest-path', manifestPath, '-p', member.name];
  const rustCore = core ? path.relative(fs.realpathSync(context.root), path.dirname(core.manifest_path)).split(path.sep).join('/') : undefined;
  const coreTests = core ? ['-p', core.name] : [];
  const run = ['run', ...manifest, '--bin', binary, '--'];
  const memberDir = path.posix.dirname(manifestPath);
  return {
    status: 'structure-verified',
    member: memberDir,
    binary,
    ...(rustCore ? { rustCore } : {}),
    platforms: facts['target-platforms'],
    unit: { cwd: '.', command: 'cargo', args: ['test', ...manifest, ...coreTests], reporter: 'cargo',
      ...(rustCore ? { includeFrameworkCore: true } : {}) },
    workspace: { technologies: ['Rust'], development: [
      { id: 'cli', cwd: '.', command: 'cargo', args: [...run, '--help'], default: true },
      { id: 'cli-run', cwd: '.', command: 'cargo', args: run, forwardArgs: true },
    ] },
  };
}

export function detect({ directory, cargoFacts, files }) {
  const projectId = cargoFacts.projectId;
  if (!projectId || !cargoFacts.interfaces.includes('cli')) return null;
  if (directory === projectId + '_cli' && files.mark(path.posix.join(directory, 'Cargo.toml'))) {
    files.mark('Cargo.toml');
    return { selection: ['cli.adapter'], targets: cargoFacts.platforms };
  }
  if (directory === '.' && !files.mark(path.posix.join(projectId + '_cli', 'Cargo.toml')) &&
      files.mark('Cargo.toml')) {
    return { selection: ['cli.adapter'], targets: cargoFacts.platforms };
  }
  return null;
}

export async function version(context) {
  if (context.rustAdapterBinding) return context.rustAdapterBinding.member.version;
  const { shared } = await cliWorkspace(context);
  return shared.version({ root: fs.realpathSync(context.root) });
}

export async function renderVersion(context) {
  const { shared } = await cliWorkspace(context);
  return shared.renderVersion({ ...context, root: fs.realpathSync(context.root) });
}
