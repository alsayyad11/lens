/** Feed addresses are typed by users, so the server only reads public web hosts. */
export function publicFeed(url: string): boolean {
  try {
    const u = new URL(url), h = u.hostname
    return /^https?:$/.test(u.protocol) && h.includes('.') && !h.includes(':') && !/^[\d.]+$/.test(h) && !/(\.local|\.internal|\.localhost)$/.test(h)
  } catch { return false }
}
