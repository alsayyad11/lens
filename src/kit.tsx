import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Command } from 'cmdk'
import NumberFlow from '@number-flow/react'
import { Toaster } from 'sonner'

/** Animated number. Falls back to plain text when the user prefers reduced motion (NumberFlow respects it). */
export function Num({ value, compact, suffix, prefix }: { value: number; compact?: boolean; suffix?: string; prefix?: string }) {
  return <NumberFlow value={value} suffix={suffix} prefix={prefix} locales="en-US" format={compact ? { notation: 'compact', maximumFractionDigits: 1 } : undefined} />
}

export function Toasts({ dark }: { dark: boolean }) {
  return <Toaster position="bottom-right" theme={dark ? 'dark' : 'light'} closeButton={false} toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 14 } }} />
}

export type Dest = { to: string; label: string; group: string }

/** Command menu: Ctrl/Cmd+K, jumps to any page. */
export function CommandMenu({ dests, placeholder, empty }: { dests: Dest[]; placeholder: string; empty: string }) {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) } }
    const o = () => setOpen(true)
    addEventListener('keydown', h); addEventListener('lens:cmdk', o)
    return () => { removeEventListener('keydown', h); removeEventListener('lens:cmdk', o) }
  }, [])
  const groups = [...new Set(dests.map((d) => d.group))]
  return (
    <Command.Dialog open={open} onOpenChange={setOpen} label={placeholder} className="cmdk" overlayClassName="cmdk-ov" contentClassName="cmdk-box">
      <Command.Input placeholder={placeholder} autoFocus />
      <Command.List>
        <Command.Empty>{empty}</Command.Empty>
        {groups.map((g) => <Command.Group key={g} heading={g}>{dests.filter((d) => d.group === g).map((d) => <Command.Item key={d.to} value={d.label} onSelect={() => { setOpen(false); nav(d.to) }}>{d.label}</Command.Item>)}</Command.Group>)}
      </Command.List>
    </Command.Dialog>
  )
}
