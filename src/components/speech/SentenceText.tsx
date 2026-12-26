import { Icon } from '@/components/icons/Icon'
import { ownWordsPrompt } from '@/domain/text/ownWords'
import { sentenceCase } from '@/lib/sentenceCase'

/** A sentence in a list of a text's words; a moment for one's own words is shown as what it is (DECISIONS #181). */
export function SentenceText({ content }: { content: string }) {
  const prompt = ownWordsPrompt(content)
  if (prompt === null) return content
  return (
    <span className="inline-flex items-start gap-1.5 text-gold-ink italic">
      <Icon name="hourglass" size={18} className="mt-1 shrink-0" />
      {sentenceCase(prompt)}
    </span>
  )
}
