import { defineStore } from 'pinia'
import type { MenuNode } from '@tianshu/contracts'

const STORAGE_KEY = 'tianshu.session'

interface StoredSession {
  accessToken: string
  refreshToken: string
  account: string
}

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1'
}

/** 会话状态：纯客户端状态放 Pinia，不放服务端数据（docs/01 §3.5）。 */
export const useSessionStore = defineStore('session', {
  state: () => ({
    accessToken: '',
    refreshToken: '',
    account: '',
    menus: [] as MenuNode[],
  }),
  getters: {
    isLoggedIn: (state) => state.accessToken !== '',
  },
  actions: {
    /** 从 localStorage 恢复（刷新页面后保持登录）。 */
    restore(): void {
      if (this.accessToken) return
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return
        const stored = JSON.parse(raw) as StoredSession
        this.accessToken = stored.accessToken
        this.refreshToken = stored.refreshToken
        this.account = stored.account
      } catch {
        this.$reset()
        localStorage.removeItem(STORAGE_KEY)
      }
    },
    persist(): void {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ accessToken: this.accessToken, refreshToken: this.refreshToken, account: this.account }),
      )
    },
    clear(): void {
      this.$reset()
      localStorage.removeItem(STORAGE_KEY)
    },
    async login(account: string, password: string): Promise<void> {
      const res = await fetch(`${apiBase()}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ account, password }),
      })
      if (!res.ok) {
        throw new Error(res.status === 401 ? '账号或密码错误' : `登录失败（${res.status}）`)
      }
      const tokens = (await res.json()) as { accessToken: string; refreshToken: string }
      this.accessToken = tokens.accessToken
      this.refreshToken = tokens.refreshToken
      this.account = account
      await this.loadMenus()
      this.persist()
    },
    async loadMenus(): Promise<void> {
      const res = await fetch(`${apiBase()}/auth/menus`, {
        headers: { authorization: `Bearer ${this.accessToken}` },
      })
      if (res.ok) {
        const data = (await res.json()) as { list: MenuNode[] }
        this.menus = data.list
      }
    },
    async logout(): Promise<void> {
      try {
        await fetch(`${apiBase()}/auth/logout`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken: this.refreshToken }),
        })
      } finally {
        this.clear()
      }
    },
  },
})
