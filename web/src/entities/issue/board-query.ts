import { queryOptions } from '@tanstack/react-query'
import { api, dataOrThrow, type IssueType } from '@/shared/api/client'
import { isIssueType } from './labels'

/** The board URL (D18): quick filters, the column shown at 375px, and the issue open over it (IA §6). */
export type BoardSearch = {
  assignee?: number[]
  unassigned?: boolean
  type?: IssueType[]
  label?: string[]
  epic?: string
  q?: string
  recently_updated?: boolean
  column?: number
  issue?: number
  /** The backlog's side panel (D10). */
  panel?: 'epics'
}

/** The quick filters as the board, backlog and search endpoints take them (D3). */
export type BoardFilters = {
  assignee?: number[]
  unassigned?: boolean
  type?: IssueType[]
  label?: string[]
  parent?: string[]
  q?: string
  recently_updated?: boolean
}

const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

// `none`, or a project key (2 to 10 letters or digits) and an issue number.
const EPIC = /^(?:none|[A-Z][A-Z0-9]{1,9}-[1-9][0-9]*)$/

const listOf = <Value>(
  value: unknown,
  keep: (each: unknown) => each is Value
) => {
  const kept = (Array.isArray(value) ? value : [value]).filter(keep)
  return kept.length > 0 ? kept : undefined
}

export const parseBoardSearch = (
  search: Record<string, unknown>
): BoardSearch => ({
  assignee: listOf(search.assignee, isId),
  unassigned: search.unassigned === true || undefined,
  type: listOf(
    search.type,
    (each): each is IssueType => typeof each === 'string' && isIssueType(each)
  ),
  label: listOf(search.label, isText),
  epic:
    typeof search.epic === 'string' && EPIC.test(search.epic)
      ? search.epic
      : undefined,
  // A number-like `?q=42` arrives parsed as a number; Postgres refuses NUL in text.
  q:
    search.q === undefined
      ? undefined
      : String(search.q).replaceAll('\0', '').trim() || undefined,
  recently_updated: search.recently_updated === true || undefined,
  column: isId(search.column) ? search.column : undefined,
  issue: isId(search.issue) ? search.issue : undefined,
  panel: search.panel === 'epics' ? 'epics' : undefined,
})

export const boardFilters = ({
  assignee,
  unassigned,
  type,
  label,
  epic,
  q,
  recently_updated,
}: BoardSearch): BoardFilters => ({
  assignee,
  unassigned,
  type,
  label,
  parent: epic === undefined ? undefined : [epic],
  q,
  recently_updated,
})

export const countFilters = (search: BoardSearch) =>
  [
    search.assignee,
    search.unassigned,
    search.type,
    search.label,
    search.epic,
    search.q,
    search.recently_updated,
  ].filter((each) => each !== undefined).length

export const labelsQuery = (projectKey: string) =>
  queryOptions({
    queryKey: ['projects', projectKey, 'labels'],
    queryFn: async () =>
      dataOrThrow(
        await api.GET('/api/projects/{key}/labels', {
          params: { path: { key: projectKey } },
        })
      ),
  })

export const epicsQuery = (projectKey: string) =>
  queryOptions({
    queryKey: ['projects', projectKey, 'epics'],
    queryFn: async () =>
      dataOrThrow(
        await api.GET('/api/projects/{key}/issues', {
          // ponytail: the first 100 epics; page through them if a project outgrows that.
          params: {
            path: { key: projectKey },
            query: { type: ['epic'], limit: 100 },
          },
        })
      ).items,
  })

/** Open stories, tasks and bugs: what a new subtask can hang under. */
export const parentsQuery = (projectKey: string) =>
  queryOptions({
    queryKey: ['projects', projectKey, 'parents'],
    queryFn: async () =>
      dataOrThrow(
        await api.GET('/api/projects/{key}/issues', {
          // ponytail: the first 200 open ones; a search box when a project outgrows that.
          params: {
            path: { key: projectKey },
            query: {
              type: ['story', 'task', 'bug'],
              status: ['todo', 'in_progress'],
              limit: 200,
            },
          },
        })
      ).items,
  })

/** Every board cache of a project, whatever its filters: what writes patch and refresh. */
export const boardsKey = (projectKey: string) =>
  ['projects', projectKey, 'board'] as const

export const boardQuery = (projectKey: string, filters: BoardFilters) =>
  queryOptions({
    queryKey: [...boardsKey(projectKey), filters],
    // Covers the gap between the route loader's prefetch and the page mounting.
    staleTime: 1_000,
    queryFn: async () =>
      dataOrThrow(
        await api.GET('/api/projects/{key}/board', {
          params: { path: { key: projectKey }, query: filters },
        })
      ),
  })

export const boardSettingsQuery = (projectKey: string) =>
  queryOptions({
    queryKey: ['projects', projectKey, 'board-settings'],
    queryFn: async () =>
      dataOrThrow(
        await api.GET('/api/projects/{key}/board/settings', {
          params: { path: { key: projectKey } },
        })
      ),
  })

export const issueNumber = (issueKey: string) =>
  Number(issueKey.slice(issueKey.lastIndexOf('-') + 1))
