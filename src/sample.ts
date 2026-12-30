// Demo posts are stored next to collected ones, but never shown with them: a made-up complaint must not change a real number.
import type { Post, Profile } from './types'

/** The account behind "Open the demo workspace". Everything in it is a demo, so nothing there is split. */
export const DEMO_EMAIL = 'demo@lens.app'

/** The ready-made demo workspace. Its posts were stored without an origin, so there a post with no origin is a demo one. */
export const isSampleWorkspace = (p: Pick<Profile, 'handles' | 'sampleVersion'> | null | undefined) => !!p?.sampleVersion || !!p?.handles?.includes('ahmdalsayyad')
export const isDemoPost = (p: Pick<Post, 'origin'>, sampleWorkspace: boolean) => p.origin === 'demo' || (sampleWorkspace && !p.origin)

/** The names being tracked, to leave out when words are counted. The ready-made demo also writes its name in Arabic. */
export const trackedNames = (p: Profile | null | undefined) => [p?.orgName || '', ...(p?.handles || []), ...(isSampleWorkspace(p) ? ['أحمد الصياد'] : [])].filter(Boolean)

export type View = 'mine' | 'demo'
/** Which posts to show. A choice wins. Without one, the person's own posts come first, except in the ready-made demo workspace. */
export const viewOf = (demo: number, mine: number, sampleWorkspace: boolean, chosen: View | null): View => (!demo ? 'mine' : chosen || (mine && !sampleWorkspace ? 'mine' : 'demo'))
