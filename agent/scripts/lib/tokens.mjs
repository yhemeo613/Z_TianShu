/** Token 估算：确定性启发式，用于上下文预算与用量度量，不替代模型 tokenizer。 */

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/

/**
 * 按字符类型粗略估算 token：CJK 约 0.75 token/字，其他约 4 字符/token。
 * 只用于相对比较与预算告警，不应作为计费依据。
 */
export function estimateTokens(text) {
  const value = String(text ?? '')
  let cjk = 0
  let other = 0
  for (const ch of value) {
    if (CJK_RE.test(ch)) cjk++
    else other++
  }
  return Math.ceil(cjk * 0.75 + other / 4)
}

export function formatTokens(tokens) {
  const value = Number(tokens) || 0
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
}