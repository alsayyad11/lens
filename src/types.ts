export type AccountType = 'company' | 'individual'
export type Sentiment = 'positive' | 'neutral' | 'negative'
export type Lens = 'name' | 'field' | 'peer'
export type Source = 'X' | 'Facebook' | 'Instagram' | 'LinkedIn' | 'News' | 'Blogs' | 'Reddit' | 'Mastodon' | 'Web'
export const SOURCES: Source[] = ['X', 'Facebook', 'Instagram', 'LinkedIn', 'News', 'Blogs', 'Reddit', 'Mastodon', 'Web']

export type Plan = 'basic' | 'pro' | 'business'
/** What the workspace wants most from the daily plan. Set by the owner or an admin, for everyone. */
export type Goal = 'balanced' | 'reputation' | 'growth' | 'rivals'
export interface Profile {
  plan?: Plan
  goal?: Goal
  /** Kinds of action someone answered "not relevant" to. The plan values them less. */
  lessOf?: ('reply' | 'content' | 'amplify' | 'boost' | 'watch')[]
  industry?: string // B2B: the market the company is in. B2C: the creator's niche
  accountType: AccountType
  fullName: string
  orgName: string // company name, or the person's public name
  role: string
  handles: string[] // brand/person names and handles to listen for
  topics: string[] // field lens: keywords and hashtags
  /** A topic can be limited to one source. Missing means every source. */
  topicSources?: Record<string, Source>
  setupDone: boolean
  lang: 'en' | 'ar'
  /** Words or authors to hide everywhere: namesakes, spam, noise. */
  muted?: string[]
  /** Saved Name Lens searches. */
  searches?: string[]
  /** Set when the workspace was filled with the ready-made demo. */
  sampleVersion?: string
}
export interface Post {
  id: string
  lens: Lens
  author: string
  source: Source
  text: string
  sentiment: Sentiment
  reach: number
  reactions: number
  ts: number
  peerId?: string
  urgent?: boolean
  url?: string
  externalId?: string
  handled?: boolean
  topics?: string[]
  summary?: string
  /** What kind of item this is. A page that changed is not a mention. */
  kind?: PostKind
  /** Where the row came from, so demo and pasted rows are never mistaken for collected ones. */
  origin?: PostOrigin
  /** When LENS stored it. `ts` stays the time it was published. */
  recordedAt?: number
  starred?: boolean
  /** Set when an AI provider has read the tone, so it is not sent again. */
  aiTone?: boolean
  note?: string
  /** When someone on the team first opened the mention, and when it was last marked handled. 0 = open again. */
  openedAt?: number
  handledAt?: number
  /** What LENS had read, kept when a person corrects the tone or the urgency. Once it is set, AI leaves the mention alone. */
  read?: { sentiment: Sentiment; urgent: boolean }
}
export type PostKind = 'mention' | 'post' | 'review' | 'comment' | 'news' | 'page_change'
export type PostOrigin = 'manual' | 'import' | 'demo' | 'collector'
export type Role = 'owner' | 'admin' | 'analyst' | 'viewer'
export const ROLES: Role[] = ['owner', 'admin', 'analyst', 'viewer']
export interface Member { id: string; email: string; name: string; role: Role; status: 'active' | 'invited' }
export interface OwnPage { id: string; platform: Source; name: string; url: string }
export interface SourceStatus { state: 'ok' | 'failed' | 'idle'; /** last try */ last?: number; /** last time it answered */ lastOk?: number; message?: string; count?: number }
export interface SourcesConfig {
  news: { enabled: boolean }
  bing: { enabled: boolean }
  reddit: { enabled: boolean }
  mastodon: { enabled: boolean }
  /** When the server collector last ran. Set only where one is deployed. */
  server?: number
  /** App Store apps whose reviews the server reads, as "country/id". */
  reviews?: { enabled: boolean; apps: string[] }
  gdelt: { enabled: boolean }
  hackernews: { enabled: boolean }
  blogs: { enabled: boolean; feeds: string[] }
  x: { enabled: boolean; bearer: string }
  facebook: { enabled: boolean; pageId: string; token: string }
  instagram: { enabled: boolean; userId: string; token: string }
  status: Record<string, SourceStatus>
}
export const EMPTY_SOURCES: SourcesConfig = {
  news: { enabled: true }, bing: { enabled: true }, reddit: { enabled: true }, mastodon: { enabled: true }, gdelt: { enabled: false }, hackernews: { enabled: false }, blogs: { enabled: false, feeds: [] }, x: { enabled: false, bearer: '' },
  facebook: { enabled: false, pageId: '', token: '' }, instagram: { enabled: false, userId: '', token: '' }, status: {},
}
export interface Peer { id: string; name: string; links: Partial<Record<Source, string>> }
export type AlertType = 'negative_spike' | 'keyword' | 'volume'
export interface AlertRule { id: string; name: string; type: AlertType; threshold: number; keyword: string; active: boolean; /** false = still collecting and evaluating, but not shown to the team until someone reviews it */ shown?: boolean }

export type AiProvider = 'none' | 'gemini' | 'groq' | 'openrouter' | 'anthropic' | 'keyless'
export interface AiSettings { provider: AiProvider; key: string; model: string }
export const EMPTY_AI: AiSettings = { provider: 'none', key: '', model: '' }
