import type { Story, StoryVersion } from './story.entity'
import type { StoryStatus } from '@tianshu/contracts'

export interface StoryRepositoryPort {
  create(story: Omit<Story, 'id'>): Promise<Story>
  findById(id: number): Promise<Story | null>
  update(story: Story): Promise<void>
  remove(id: number): Promise<void>
  listByProduct(productId: number, filter: StoryListFilter): Promise<Story[]>
  /** 编号序列（docs/03 §6：Prisma 化后为 sequence 表原子自增）。 */
  nextSeq(productId: number): Promise<number>
}

export interface StoryVersionRepositoryPort {
  create(version: Omit<StoryVersion, never> & { storyId: number }): Promise<StoryVersion>
  listByStory(storyId: number): Promise<StoryVersion[]>
  findByVersion(storyId: number, version: number): Promise<StoryVersion | null>
}

export interface StoryListFilter {
  status?: StoryStatus
  pri?: number
  assignedTo?: number
  moduleId?: number
}
