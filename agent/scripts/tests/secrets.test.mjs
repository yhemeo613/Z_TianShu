import test from 'node:test'
import assert from 'node:assert/strict'
import { scanText } from '../lib/secrets.mjs'

test('secrets: 识别常见密钥类型', () => {
  const cases = [
    ['aws', 'key = "AK' + 'IA' + 'IOSFODNN7EXAMPLE"', 'aws-access-key'],
    ['github', 'token = "ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"', 'github-token'],
    ['telegram', 'bot = "123456789:' + 'Ab3xY9'.repeat(6).slice(0, 35) + '"', 'telegram-bot-token'],
    ['private-key', '-----BEGIN ' + 'RSA PRIVATE KEY-----', 'private-key'],
    ['jwt', 'auth = "eyJ' + 'hbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"', 'jwt'],
  ]
  for (const [, text, name] of cases) {
    const findings = scanText(text, 'fixture')
    assert.equal(findings.length, 1, `${name} 未命中`)
    assert.equal(findings[0].name, name)
  }
})

test('secrets: 高熵 generic secret 命中', () => {
  const value = 'aB3xK9mQ2pL7vN4rT8wY6zC1'
  const findings = scanText(`api_key = "${value}"`, 'fixture')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].name, 'generic-secret')
})

test('secrets: 占位符与低熵值不误报', () => {
  assert.deepEqual(scanText('api_key = "your_api_key_here_1234567890"', 'fixture'), [])
  assert.deepEqual(scanText('password = "aaaaaaaaaaaaaaaaaaaaaaaa"', 'fixture'), [])
  assert.deepEqual(scanText('token = "${TOKEN}"', 'fixture'), [])
})

test('secrets: 报告行号但不返回密钥内容', () => {
  const findings = scanText('ok\nbot = "123456789:' + 'Ab3xY9'.repeat(6).slice(0, 35) + '"', 'fixture')
  assert.equal(findings[0].line, 2)
  assert.equal(JSON.stringify(findings).includes('123456789:'), false)
})