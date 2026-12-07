import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { executableArchitecture } from '../.agents/skills/bifang-package-rust-cli/scripts/executable.mjs';
import { cliJsonSmoke, jsonSmokeCommand } from '../.agents/skills/bifang-package-rust-cli/scripts/smoke.mjs';

function temporary(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bifang-cli-artifacts-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('reads native architecture from Mach-O, ELF and PE headers', t => {
  const file = path.join(temporary(t), 'tool');
  const macho = Buffer.alloc(64);
  macho.writeUInt32LE(0xfeedfacf);
  macho.writeUInt32LE(0x0100000c, 4);
  fs.writeFileSync(file, macho);
  assert.deepEqual(executableArchitecture(file, 'macos'), { format: 'Mach-O', architecture: 'arm64' });
  assert.throws(() => executableArchitecture(file, 'linux'), /原生可执行格式/u);

  const elf = Buffer.alloc(64);
  elf.writeUInt32LE(0x464c457f);
  elf[5] = 1;
  elf.writeUInt16LE(62, 18);
  fs.writeFileSync(file, elf);
  assert.deepEqual(executableArchitecture(file, 'linux'), { format: 'ELF', architecture: 'x64' });

  const windows = Buffer.alloc(70);
  windows.writeUInt16LE(0x5a4d);
  windows.writeUInt32LE(64, 0x3c);
  windows.writeUInt32LE(0x4550, 64);
  windows.writeUInt16LE(0xaa64, 68);
  fs.writeFileSync(file, windows);
  assert.deepEqual(executableArchitecture(file, 'windows'), { format: 'PE', architecture: 'arm64' });
  windows.writeUInt32LE(1024, 0x3c);
  fs.writeFileSync(file, windows);
  assert.throws(() => executableArchitecture(file, 'windows'), /原生可执行格式/u);
});

test('uses only an explicit probe for an existing product and verifies the CLI JSON contract', t => {
  const root = temporary(t);
  const context = { root, entry: path.join(root, 'main.rs') };
  assert.equal(cliJsonSmoke(context), undefined);
  const config = path.join(root, 'cli-smoke.json');
  const args = ['status', '--json'];
  fs.writeFileSync(config, JSON.stringify({ args }));
  assert.deepEqual(cliJsonSmoke(context), { source: 'project', args });
  fs.writeFileSync(config, JSON.stringify({ args: ['status'] }));
  assert.throws(() => cliJsonSmoke(context), /含 --json/u);

  const value = { ok: true, data: {}, error: null,
    meta: { schemaVersion: '1', command: 'status', timestamp: '2026-12-07T00:00:00Z' } };
  const stdout = JSON.stringify(value) + '\n';
  assert.equal(jsonSmokeCommand(Buffer.from(stdout)), 'status');
  assert.throws(() => jsonSmokeCommand(Buffer.from(stdout + stdout)), /成功 JSON 信封/u);
  assert.throws(() => jsonSmokeCommand(Buffer.from('\ufeff' + stdout)), /成功 JSON 信封/u);
  assert.throws(() => jsonSmokeCommand(Buffer.from(JSON.stringify({ ...value, ok: false }) + '\n')), /成功 JSON 信封/u);
});
