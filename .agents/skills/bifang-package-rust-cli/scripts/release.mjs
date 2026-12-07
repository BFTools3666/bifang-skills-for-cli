import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cliWorkspace, hostPlatform } from '../../desktop-add-cli-adapter/scripts/workspace.mjs';

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 30_000, windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(command + ' 执行失败：' + (result.error?.message ?? result.stderr.trim()));
  }
  return result.stdout;
}

export async function packageTargets(context) {
  const { facts } = await cliWorkspace(context);
  return hostPlatform && facts['target-platforms'].includes(hostPlatform) ? ['cli-' + hostPlatform] : [];
}

export async function ship({ root, target, skillResource }) {
  const { facts, member, binary, manifestPath, workspaceRoot } = await cliWorkspace({ root, skillResource });
  if (!hostPlatform || target !== 'cli-' + hostPlatform || !facts['target-platforms'].includes(hostPlatform)) {
    throw new Error('Rust CLI 打包要求项目已启用当前原生宿主：' + target);
  }
  const triple = /^host: (\S+)$/mu.exec(run('rustc', ['-vV'], root))?.[1];
  const architecture = { arm64: 'aarch64', x64: 'x86_64', ia32: 'i686' }[process.arch];
  const system = hostPlatform === 'macos' ? 'darwin' : hostPlatform;
  if (!triple || !architecture || !triple.startsWith(architecture + '-') || !triple.split('-').includes(system)) {
    throw new Error('Rust CLI 打包要求 Rust 工具链与本机架构一致');
  }
  const { resolveCargoDeviceTarget } = await import(skillResource('rust.core', 'scripts/cargo_device_config.mjs').href);
  const { assertDependencyLocks } = await import(skillResource('rust.dependency-review', 'scripts/project_lock_policy.mjs').href);
  const { policy } = assertDependencyLocks(root, { rustTestManifests: [manifestPath] });
  const args = ['build', '--manifest-path', manifestPath, '-p', member.name, '--bin', binary, '--release',
    '--target', triple, '--message-format=json-render-diagnostics'];
  if (policy === 'tracked') args.push('--locked');
  const artifactRoot = resolveCargoDeviceTarget({
    projectRoot: workspaceRoot,
    manifestPath: path.join(root, manifestPath),
    buildDirectory: root,
    args,
  });
  const executable = binary + (hostPlatform === 'windows' ? '.exe' : '');
  return {
    cwd: root, command: 'cargo', args, target, artifactRoot, triple, executable,
    packageId: member.id, expectedVersion: member.version,
    cargo: { manifestPath, buildDirectory: '.' },
  };
}

export function collectArtifacts({ route, stdout }) {
  const messages = stdout.split(/\r?\n/u).filter(line => line.startsWith('{')).map(line => JSON.parse(line));
  const reported = messages.findLast(message => message.reason === 'compiler-artifact' &&
    message.package_id === route.packageId && message.target.kind.includes('bin') && message.executable);
  const expected = path.join(fs.realpathSync(route.artifactRoot), route.triple, 'release', route.executable);
  const file = fs.lstatSync(expected, { throwIfNoEntry: false });
  if (!reported || !file?.isFile() || !file.size || fs.realpathSync(reported.executable) !== expected) {
    throw new Error('Cargo 未报告本次原生构建的 CLI 可执行文件');
  }
  return [expected];
}

export function verifyArtifacts({ route, identity, artifacts }) {
  if (artifacts.length !== 1 || path.basename(artifacts[0]) !== route.executable) {
    throw new Error('CLI 归档缺少唯一可执行文件');
  }
  const binary = route.executable.replace(/\.exe$/u, '');
  const version = (identity.version ?? route.expectedVersion).replace(/^v/u, '');
  if (run(artifacts[0], ['--version'], route.cwd).trim() !== binary + ' v' + version) {
    throw new Error('CLI 归档二进制与源码版本不一致');
  }
  return { platform: hostPlatform, triple: route.triple, executable: route.executable, version };
}
