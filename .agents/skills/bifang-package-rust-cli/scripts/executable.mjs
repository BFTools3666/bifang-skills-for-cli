import fs from 'node:fs';

const machines = {
  'Mach-O': { 7: 'ia32', 0x01000007: 'x64', 0x0100000c: 'arm64' },
  ELF: { 3: 'ia32', 62: 'x64', 183: 'arm64' },
  PE: { 0x014c: 'ia32', 0x8664: 'x64', 0xaa64: 'arm64' },
};

// Cargo emits thin, little-endian executables for the supported native targets.
export function executableArchitecture(file, platform) {
  const fd = fs.openSync(file, 'r');
  const header = Buffer.alloc(64);
  let format;
  let machine;
  try {
    if (fs.readSync(fd, header) === header.length) {
      const magic = header.readUInt32LE(0);
      if (platform === 'macos' && (magic === 0xfeedface || magic === 0xfeedfacf)) {
        format = 'Mach-O';
        machine = header.readUInt32LE(4);
      } else if (platform === 'linux' && magic === 0x464c457f && header[5] === 1) {
        format = 'ELF';
        machine = header.readUInt16LE(18);
      } else if (platform === 'windows' && header.readUInt16LE(0) === 0x5a4d) {
        const offset = header.readUInt32LE(0x3c);
        const pe = Buffer.alloc(6);
        if (offset >= header.length && fs.readSync(fd, pe, 0, pe.length, offset) === pe.length && pe.readUInt32LE(0) === 0x4550) {
          format = 'PE';
          machine = pe.readUInt16LE(4);
        }
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  const architecture = machines[format]?.[machine];
  if (!architecture) throw new Error('CLI 归档缺少当前宿主支持的原生可执行格式或架构');
  return { format, architecture };
}
