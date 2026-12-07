import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { detect } from '../.agents/skills/desktop-add-cli-adapter/scripts/workspace.mjs';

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
  assert.deepEqual(report.unit.args, ['test', '--manifest-path', 'workspace_tool_cli/Cargo.toml', '-p', 'workspace_tool_cli']);

  const cargo = path.join(root, 'Cargo.toml');
  const original = fs.readFileSync(cargo, 'utf8');
  assert.match(original, /^interfaces = \["cli"\]$/mu);
  assert.equal(run('create', root, 'workspace_tool').status, 1);
  assert.equal(fs.readFileSync(cargo, 'utf8'), original);
  assert.deepEqual(JSON.parse(run('check', root).stdout), report);
});

test('adoption identifies the declared CLI member and its targets', () => {
  const base = {
    directory: '.',
    cargoFacts: { interfaces: ['cli'], projectId: 'workspace_tool', platforms: ['macos'] },
  };
  const files = { mark: file => ['Cargo.toml', 'workspace_tool_cli/Cargo.toml'].includes(file) };
  assert.deepEqual(detect({ ...base, files }), { selection: ['cli.adapter'], targets: ['macos'] });
  assert.match(detect({ ...base, files: { mark: () => false } }).reason, /缺少/u);
  assert.equal(detect({ ...base, files, cargoFacts: { interfaces: ['mcp'] } }), null);
});
