/** The interface is English and light only for now. Set one to true to bring that option back in Settings and on the sign-in pages.
 *  This is about the interface: Arabic posts are still collected, read and sorted. */
export const ARABIC_UI: boolean = false
export const DARK_MODE: boolean = false
/** Where the logo leads. The one-file LENS.html has no landing page, so it leads to its own first page. */
export const HOME = typeof location !== 'undefined' && location.protocol === 'file:' ? '#/' : '/'
