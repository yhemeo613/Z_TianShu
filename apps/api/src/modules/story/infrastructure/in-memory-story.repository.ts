import type {
  StoryListFilter,
  StoryRepositoryPort,
  StoryVersionRepositoryPort,
} from '../domain/story.repository'
import type { Story, StoryVersion } from '../domain/story.entity'

/** 内存实现：骨架期用（工单 deny prisma/migrations），接口不变替换 Prisma 仓储。 */

export class InMemoryStoryRepository implements StoryRepositoryPort {
  private readonly stories = new Map<number, Story>()
  private readonly seqByProduct = new Map<number, number>()
  private nextId = 1

  async create(story: Omit<Story, 'id'>): Promise<Story> {
    const created = { ...story, id: this.nextId++ }
    this.stories.set(created.id, created)
    return created
  }

  async findById(id: number): Promise<Story | null> {
    return this.stories.get(id) ?? null
  }

  async update(story: Story): Promise<void> {
    this.stories.set(story.id, story)
  }

  async remove(id: number): Promise<void> {
    this.stories.delete(id)
  }

  async listByProduct(productId: number, filter: StoryListFilter): Promise<Story[]> {
    let list = [...this.stories.values()].filter((s) => s.productId === productId)
    if (filter.status) list = list.filter((s) => s.status === filter.status)
    if (filter.pri) list = list.filter((s) => s.pri === filter.pri)
    if (filter.assignedTo) list = list.filter((s) => s.assignedTo === filter.assignedTo)
    if (filter.moduleId) list = list.filter((s) => s.moduleId === filter.moduleId)
    return list.sort((a, b) => a.id - b.id)
  }

  async nextSeq(productId: number): Promise<number> {
    const next = (this.seqByProduct.get(productId) ?? 0) + 1
    this.seqByProduct.set(productId, next)
    return next
  }
}

export class InMemoryStoryVersionRepository implements StoryVersionRepositoryPort {
  private readonly versions: StoryVersion[] = []

  async create(version: StoryVersion): Promise<StoryVersion> {
    this.versions.push(version)
    return version
  }

  async listByStory(storyId: number): Promise<StoryVersion[]> {
    return this.versions.filter((v) => v.storyId === storyId).sort((a, b) => a.version - b.version)
  }

  async findByVersion(storyId: number, version: number): Promise<StoryVersion | null> {
    return this.versions.find((v) => v.storyId === storyId && v.version === version) ?? null
  }
}
