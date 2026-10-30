/** 错误码分段（docs/06 §10.1）。 */
export const ERROR_RANGES = {
  AUTH: [1000, 1099],
  PERM: [1100, 1199],
  VALID: [1200, 1299],
  BIZ: [2000, 2999],
  SYS: [5000, 5999],
} as const

/** 错误码格式：DOMAIN_REASON，如 STORY_STATUS_INVALID。 */
export type ErrorCode = string

export interface AppErrorPayload {
  code: ErrorCode
  message: string
  httpStatus: number
}

export function appError(code: ErrorCode, message: string, httpStatus: number): AppErrorPayload {
  return { code, message, httpStatus }
}
