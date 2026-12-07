import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { check, detect, version } from '../.agents/skills/desktop-add-cli-adapter/scripts/workspace.mjs';

const entry = fileURLToPath(new URL('../scaffold.mjs', import.meta.url));

test('creates a Cargo workspace, exposes the CLI test route, and guards existing projects', t => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'bifang-cli-scaffold-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const root = path.join(parent, 'workspace_tool');
  const run = (...args) => spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', timeout: 45_000 });
  const created = run('create', root, 'workspace_tool');
  assert.equal(created.status, 0, created.error?.message ?? created.stderr);
  const report = JSON.parse(created.stdout);
  assert.equal(report.member, 'workspace_tool_cli');
  assert.equal(report.rustCore, 'workspace_tool_core');
  assert.equal(report.unit.includeFrameworkCore, true);
  assert.deepEqual(report.unit.args, ['test', '--manifest-path', 'workspace_tool_cli/Cargo.toml', '-p', 'workspace_tool_cli',
    '-p', 'workspace_tool_core']);
  const [help, runCommand] = report.workspace.development;
  assert.equal(help.default, true);
  assert.deepEqual(help.args, [...runCommand.args, '--help']);
  assert.equal(runCommand.id, 'cli-run');
  assert.equal(runCommand.forwardArgs, true);
  assert.deepEqual(runCommand.args.slice(-3), ['--bin', 'workspace_tool_cli', '--']);

  const cargo = path.join(root, 'Cargo.toml');
  const original = fs.readFileSync(cargo, 'utf8');
  assert.match(original, /^interfaces = \["cli"\]$/mu);
  assert.equal(run('create', root, 'workspace_tool').status, 1);
  assert.equal(fs.readFileSync(cargo, 'utf8'), original);
  assert.deepEqual(JSON.parse(run('check', root).stdout), report);

  fs.renameSync(path.join(root, 'workspace_tool_cli'), path.join(root, 'command'));
  fs.writeFileSync(cargo, original.replace('"workspace_tool_cli"', '"command"'));
  const moved = run('check', root);
  assert.equal(moved.status, 0, moved.error?.message ?? moved.stderr);
  assert.equal(JSON.parse(moved.stdout).member, 'command');
});

test('adoption identifies the declared CLI crate directory once', () => {
  const base = {
    directory: 'workspace_tool_cli',
    cargoFacts: { interfaces: ['cli'], projectId: 'workspace_tool', platforms: ['macos'] },
  };
  const files = { mark: file => ['Cargo.toml', 'workspace_tool_cli/Cargo.toml'].includes(file) };
  assert.deepEqual(detect({ ...base, files }), { selection: ['cli.adapter'], targets: ['macos'] });
  assert.equal(detect({ ...base, directory: '.', files }), null);
  assert.equal(detect({ ...base, directory: 'workspace_tool_core', files }), null);
  assert.equal(detect({ ...base, files: { mark: () => false } }), null);
  assert.equal(detect({ ...base, files, cargoFacts: { interfaces: ['mcp'] } }), null);
});

test('a new member with a CLI suffix uses that suffix once in its public binary', t => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'bifang-cli-naming-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const root = path.join(parent, 'tool_cli');
  const created = spawnSync(process.execPath, [entry, 'create', root, 'tool_cli'], { encoding: 'utf8', timeout: 45_000 });
  assert.equal(created.status, 0, created.error?.message ?? created.stderr);
  const { member, workspace } = JSON.parse(created.stdout);
  assert.equal(member, 'tool_cli_cli');
  assert.equal(workspace.development.find(route => route.id === 'cli-run').args.at(-2), 'tool_cli');
});

test('an adopted package uses its bound version, manifest and published binary name', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bifang-cli-adopted-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const context = { root, rustAdapterBinding: {
    binary: 'tool', manifestPath: 'command/Cargo.toml', workspaceRoot: root, targetPlatforms: ['macos'],
    member: { name: 'legacy-package', version: '2.1.0', targets: [{ name: 'tool', kind: ['bin'] }] },
  } };
  const report = await check(context);
  assert.equal(report.member, 'command');
  assert.equal(report.binary, 'tool');
  assert.equal(report.rustCore, undefined);
  assert.deepEqual(report.unit.args, ['test', '--manifest-path', 'command/Cargo.toml', '-p', 'legacy-package']);
  assert.deepEqual(report.workspace.development.find(item => item.id === 'cli-run').args.slice(-3), ['--bin', 'tool', '--']);
  assert.equal(await version(context), '2.1.0');
});
