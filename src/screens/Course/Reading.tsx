import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { inlineMarks } from '@/domain/course/markup'
import type { CourseBlock } from '@/domain/course/types'

function Marked({ text }: { text: string }) {
  return inlineMarks(text).map((run, index) =>
    run.bold ? (
      <strong key={index} className="font-semibold text-ink">
        {run.text}
      </strong>
    ) : run.italic ? (
      <em key={index}>{run.text}</em>
    ) : (
      <Fragment key={index}>{run.text}</Fragment>
    ),
  )
}

/** Lesson titles by id, for the links of a need block. */
type Titles = ReadonlyMap<string, string>

function Block({ block, titles }: { block: CourseBlock; titles: Titles }) {
  const { t } = useTranslation()
  if (typeof block === 'string') {
    return (
      <p>
        <Marked text={block} />
      </p>
    )
  }
  if ('heading' in block) return <h3 className="pt-2 font-serif text-xl font-semibold text-ink">{block.heading}</h3>
  if ('verse' in block) {
    return (
      <figure className="border-l-2 border-gold py-1 pl-4">
        <blockquote className="font-serif text-lg leading-snug text-ink italic">
          <Marked text={block.verse} />
        </blockquote>
        <figcaption className="mt-1 text-sm font-semibold text-gold-ink">{block.ref}</figcaption>
      </figure>
    )
  }
  if ('list' in block) {
    const List = block.ordered ? 'ol' : 'ul'
    return (
      <List className={block.ordered ? 'list-decimal space-y-2 pl-6 marker:font-semibold marker:text-gold-ink' : 'list-disc space-y-2 pl-6 marker:text-gold'}>
        {block.list.map((item, index) => (
          <li key={index} className="pl-1">
            <Marked text={item} />
          </li>
        ))}
      </List>
    )
  }
  if ('swap' in block) {
    const [took, gave] = block.swap
    return (
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 text-center">
        <div className="rounded-2xl bg-sunk px-3 py-3">
          <span className="block text-xs font-semibold tracking-wide text-ink-soft uppercase">{t('course.swapTook')}</span>
          <span className="mt-1 block font-serif text-lg font-semibold text-ink">{took}</span>
        </div>
        <Icon name="arrow-right" size={20} className="self-center text-gold-ink" />
        <div className="rounded-2xl bg-gold-soft px-3 py-3">
          <span className="block text-xs font-semibold tracking-wide text-gold-ink uppercase">{t('course.swapGave')}</span>
          <span className="mt-1 block font-serif text-lg font-semibold text-ink">{gave}</span>
        </div>
      </div>
    )
  }
  if ('need' in block) {
    return (
      <div className="rounded-2xl border border-line px-4 py-3">
        <p className="font-serif font-semibold italic">{block.need}</p>
        <ul className="mt-1">
          {block.lessons.map((id) => (
            <li key={id}>
              <Link to={`/course/${id}`} className="flex min-h-11 items-center gap-2 text-base font-semibold text-primary underline-offset-4 hover:underline">
                <Icon name="caret-right" size={16} className="shrink-0 text-gold-ink" />
                {titles.get(id) ?? id}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <aside className="flex gap-3 rounded-2xl bg-sunk px-4 py-3 text-base">
      <Icon name="book-open-text" size={20} className="mt-0.5 shrink-0 text-gold-ink" />
      <p>
        <span className="font-semibold text-ink">{t('course.check')} </span>
        <Marked text={block.check} />
      </p>
    </aside>
  )
}

/** A lesson's reading: paragraphs, verses, lists, the exchanges at the cross. Read, never spoken. */
export function Reading({ blocks, titles }: { blocks: readonly CourseBlock[]; titles: Titles }) {
  return (
    <div className="space-y-4 text-lg leading-relaxed text-ink">
      {blocks.map((block, index) => (
        <Block key={index} block={block} titles={titles} />
      ))}
    </div>
  )
}
