#!/usr/bin/env node
/** 独立密钥扫描入口：node agent/scripts/secret-scan.mjs */

import { scanRepository } from './lib/secrets.mjs'

const root = process.cwd()
const result = scanRepository(root)

for (const finding of result.findings) {
  console.error(`✖ ${finding.file}:${finding.line} [${finding.name}]`)
}
for (const error of result.errors) {
  console.error(`⚠ ${error}`)
}

if (result.findings.length > 0) {
  console.error(`\n发现 ${result.findings.length} 处疑似密钥：请移除并轮换，不要只删当前提交。`)
  process.exit(1)
}

console.log(`✓ 密钥扫描通过（${result.filesScanned} 个文件）`)