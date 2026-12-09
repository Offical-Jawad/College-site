const fs = require('fs');
const path = require('path');

/**
 * Inspects file header magic bytes to prevent spoofed Content-Type / extensions.
 */
function verifyFileMagicBytes(filePath, ext) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  const cleanExt = String(ext || '').toLowerCase();
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 4) return false;

    if (cleanExt === '.pdf') {
      return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
    }
    if (cleanExt === '.docx' || cleanExt === '.pptx') {
      return buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07); // PK zip
    }
    if (cleanExt === '.doc') {
      return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
    }
    if (cleanExt === '.png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (cleanExt === '.jpg' || cleanExt === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (cleanExt === '.webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (cleanExt === '.txt') {
      return !buf.subarray(0, bytesRead).includes(0x00);
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

function safeRemoveFile(filePath, allowedRootDir) {
  if (!filePath) return;
  const resolved = path.resolve(filePath);
  const root = path.resolve(allowedRootDir);
  if (resolved.startsWith(root) && fs.existsSync(resolved)) {
    fs.unlink(resolved, () => {});
  }
}

function cleanupUploadedFiles(filesObj) {
  if (!filesObj) return;
  for (const arr of Object.values(filesObj)) {
    for (const f of arr || []) {
      if (f?.path && fs.existsSync(f.path)) fs.unlink(f.path, () => {});
    }
  }
}

module.exports = {
  verifyFileMagicBytes,
  safeRemoveFile,
  cleanupUploadedFiles,
};
