/** 设计令牌 TS 常量：与 src/styles/tokens.css 同源，供 JS 侧消费。 */
export const ztTokens = {
  colorPrimary: '#2b6de5',
  colorSuccess: '#16a34a',
  colorWarning: '#f59e0b',
  colorDanger: '#dc2626',
  radiusMd: '6px',
  spacingSm: '8px',
  spacingMd: '16px',
  spacingLg: '24px',
} as const

export type ZtTokenKey = keyof typeof ztTokens
