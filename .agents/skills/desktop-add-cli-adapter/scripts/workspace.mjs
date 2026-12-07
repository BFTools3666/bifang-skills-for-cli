import fs from 'node:fs';
import path from 'node:path';

const platforms = ['macos', 'windows', 'linux'];
const template = new URL('../assets/', import.meta.url);
export const hostPlatform = { darwin: 'macos', win32: 'windows', linux: 'linux' }[process.platform];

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
  const { projectId } = identity;
  const member = projectId + '_cli';
  const files = ['Cargo.toml', 'src/adapter.rs', 'src/main.rs', 'tests/cli.rs']
    .map(file => [file, fs.readFileSync(new URL('example_tool_cli/' + file, template), 'utf8').replaceAll('example_tool', projectId)]);
  const dependencies = fs.readFileSync(new URL('workspace-dependencies.toml', template), 'utf8')
    .replace(/^\[workspace\.dependencies\]\r?\n/u, '').trimEnd();
  const shared = await sharedWorkspace(skillResource);
  const { member: core } = shared.initialize({ root, identity });
  const cargo = path.join(root, 'Cargo.toml');
  const manifest = fs.readFileSync(cargo, 'utf8');
  if (!/^members = .*$/mu.test(manifest) || !/^interfaces = \[\]$/mu.test(manifest) ||
      !/^\[workspace\.dependencies\]$/mu.test(manifest)) {
    throw new Error('共享 Rust 初始化模板缺少预期的工作区声明');
  }
  for (const [name, content] of files) {
    const destination = path.join(root, member, name);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content, { flag: 'wx' });
  }
  const next = manifest
    .replace(/^members = .*$/mu, 'members = ' + JSON.stringify([core, member]))
    .replace(/^interfaces = \[\]$/mu, 'interfaces = ["cli"]')
    .replace(/^\[workspace\.dependencies\]$/mu, '$&\n' + dependencies);
  fs.writeFileSync(cargo, next);
  return { member, platforms: identity.targetPlatforms };
}

export async function cliWorkspace({ root, skillResource }) {
  root = fs.realpathSync(root);
  const shared = await sharedWorkspace(skillResource);
  const { facts, members, core, data, workspaceRoot } = shared.workspace(root);
  const name = facts['project-id'] + '_cli';
  const member = members.find(pkg => pkg.name === name);
  const binary = member?.targets.find(target => target.name === name && target.kind.includes('bin'));
  if (!facts.interfaces.includes('cli') || !member || !binary || !member.dependencies.some(dep => dep.name === core.name)) {
    throw new Error('项目缺少 Rust CLI 二进制、接口元数据或共享核心依赖');
  }
  if (member.version !== core.version) throw new Error('CLI 版本与共享核心不一致');
  const manifestPath = path.relative(root, member.manifest_path).split(path.sep).join('/');
  if (manifestPath.startsWith('../') || path.isAbsolute(manifestPath)) throw new Error('CLI 清单必须位于项目目录内');
  return { facts, member, binary: binary.name, manifestPath, data, workspaceRoot, shared };
}

export async function check(context) {
  const { facts, member, binary, manifestPath } = await cliWorkspace(context);
  const manifest = ['--manifest-path', manifestPath, '-p', member.name];
  return {
    status: 'structure-verified',
    member: member.name,
    platforms: facts['target-platforms'],
    unit: { cwd: '.', command: 'cargo', args: ['test', ...manifest], reporter: 'cargo' },
    workspace: { technologies: ['Rust'], development: [
      { id: 'cli', cwd: '.', command: 'cargo', args: ['run', ...manifest, '--bin', binary, '--', '--help'] },
    ] },
  };
}

export function detect({ directory, cargoFacts, files }) {
  if (!cargoFacts.interfaces.includes('cli')) return null;
  const name = cargoFacts.projectId && cargoFacts.projectId + '_cli';
  files.mark('Cargo.toml');
  const found = name && files.mark(path.posix.join(directory, name, 'Cargo.toml'));
  return {
    selection: ['cli.adapter'],
    targets: cargoFacts.platforms,
    ...(found ? {} : { reason: 'CLI 接口声明缺少对应的 Cargo 二进制成员' }),
  };
}

export async function version(context) {
  const { shared } = await cliWorkspace(context);
  return shared.version({ root: fs.realpathSync(context.root) });
}

export async function renderVersion(context) {
  const { shared } = await cliWorkspace(context);
  return shared.renderVersion({ ...context, root: fs.realpathSync(context.root) });
}
