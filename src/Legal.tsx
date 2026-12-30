import { Link } from 'react-router-dom'
import { useApp } from './store'

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const { t } = useApp()
  return <div style={{ maxWidth: 720, margin: '0 auto', padding: '40px 20px' }}>
    <p><Link className="backlink" to="/">{t('Back to LENS')}</Link></p><h1 style={{ margin: '12px 0 6px' }}>{t(title)}</h1>
    <p className="muted" style={{ marginBottom: 20 }}>{t('Pilot version. This page describes what the pilot does today.')}</p>
    <div style={{ display: 'grid', gap: 14, lineHeight: 1.65 }}>{children}</div></div>
}
const P = ({ children }: { children: string }) => { const { t } = useApp(); return <p>{t(children)}</p> }

/** The one address people can write to, also used by the contact form on the landing page. */
export const CONTACT = 'lens.listen4u@gmail.com'
export const ContactLink = () => <a className="inlinelink" href={'mailto:' + CONTACT} dir="ltr">{CONTACT}</a>
const PrivacyContact = () => { const { t } = useApp(); return <p>{t('You can delete your mentions, all your data or your whole account at any time, from Settings, Account, Your data. To ask us anything, write from the email you signed up with to')} <ContactLink />.</p> }

export function Privacy() {
  return <Shell title="Privacy">
    <P>LENS reads only public information: news, public posts and the posts you paste in yourself. It does not read private messages or private accounts.</P>
    <P>To collect mentions, your browser sends the names, topics and peers you follow to public sources: GDELT, Hacker News, Mastodon and Reddit. Where server collection is on, our server also sends them to Google News, Bing News, YouTube and the App Store. If you set up Telegram, Slack, a webhook or an API key, the mentions are sent to the place you chose or can be read with that key. Nothing else about you is sent with them.</P>
    <P>Collected mentions are kept for 90 days, then removed.</P>
    <P>Your workspace is private to you and the teammates you invite. We do not sell data and we do not show your data to other users.</P>
    <P>If you turn on an AI provider, the text of the mentions being analysed is sent to that provider with your own key. If you leave AI off, nothing is sent to one.</P>
    <P>Ask LENS answers on your device by default. Only if you allow the free online model, your question and a summary of your workspace, including recent posts, are sent to llm7.io or pollinations.ai. You can turn this off in the chat settings.</P>
    <PrivacyContact />
  </Shell>
}
export function Terms() {
  return <Shell title="Terms">
    <P>LENS is in a free pilot. It is provided as it is, may change or pause without notice, and carries no guarantee of accuracy.</P>
    <P>Sentiment and urgency are automatic estimates, and Arabic dialects can be misread. Check a mention before you act on it.</P>
    <P>Use LENS only for public information and for your own name, your field and the peers you choose. Do not use it to follow private individuals.</P>
    <P>You are responsible for what you post or send because of what LENS shows you.</P>
  </Shell>
}
