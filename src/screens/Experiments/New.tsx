import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { IntentionCard } from '@/components/intention/IntentionCard'
import { IntentionPicker } from '@/components/intention/IntentionPicker'
import { TextTypeIcon } from '@/components/TextTypeIcon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { PageHeader } from '@/components/ui/PageHeader'
import { Stepper } from '@/components/ui/Stepper'
import { db } from '@/db/schema'
import type { IntentionRow, TextItem } from '@/db/types'
import { clampDays, EXPERIMENT_DAYS, needsRequestStep, presetsFor } from '@/domain/experiment/rules'
import { INTENTION_BODY_MAX } from '@/domain/intention/rules'
import type { NovenaEntry } from '@/domain/novena/types'
import { clockLabel } from '@/domain/session/ownWordsTimer'
import { isListedText } from '@/domain/text/visibility'
import { addDays, dayKeyFor, dayKeyToLocalDate } from '@/domain/time/dayKey'
import { useNovenaIndex } from '@/screens/Novenas/useNovenas'
import { TextPicker } from '@/screens/SessionBuilder/TextPicker'
import { createExperiment } from '@/services/experiments'
import { protectionChanged } from '@/hooks/useProtection'
import { useAppSettings } from '@/stores/settings'

/** New experiment (`/experiments/new?text=<id>`, `?novena=<id>`, `?intention=<id>`): the prayer, the number of days, the intention. */
export default function NewExperiment() {
  const [params] = useSearchParams()
  const { uiLang } = useAppSettings()
  const novenaId = params.get('novena')
  const { data: novenas } = useNovenaIndex(uiLang, novenaId !== null)
  const data = useLiveQuery(async () => {
    const [texts, segments] = await Promise.all([db.texts.toArray(), db.segments.toArray()])
    const sentences = new Map<string, string[]>()
    for (const segment of segments) if (!segment.archived) sentences.set(segment.textId, [...(sentences.get(segment.textId) ?? []), segment.content])
    return { texts: texts.filter((text) => isListedText(text, uiLang) && !text.archived), sentences, intentions: await db.intentions.toArray() }
  }, [uiLang])

  if (data === undefined || (novenaId !== null && novenas === undefined)) return null
  const novena = novenaId !== null ? (novenas?.find(({ id }) => id === novenaId) ?? null) : null
  return <Form key={novena?.id ?? 'text'} texts={data.texts} sentences={data.sentences} intentions={data.intentions} novena={novena} initialTextId={params.get('text')} initialIntentionId={params.get('intention')} />
}

function Form({
  texts,
  sentences,
  intentions,
  novena,
  initialTextId,
  initialIntentionId,
}: {
  texts: TextItem[]
  sentences: Map<string, string[]>
  intentions: IntentionRow[]
  novena: NovenaEntry | null
  initialTextId: string | null
  initialIntentionId: string | null
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { dayStartHour, ownWordsMax } = useAppSettings()
  const presets = presetsFor(novena?.days)
  const [textId, setTextId] = useState(initialTextId)
  const [days, setDays] = useState(presets.includes(30) ? 30 : (presets[0] ?? 30))
  const [intention, setIntention] = useState('')
  const [intentionId, setIntentionId] = useState(initialIntentionId)
  const [choosing, setChoosing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)

  const text = !novena && textId ? texts.find((item) => item.id === textId) : undefined
  const ready = !!novena || !!text
  // One that was deleted meanwhile is not chosen any more.
  const chosen = intentionId ? intentions.find((item) => item.id === intentionId) : undefined
  // Already answered: nothing to ask for.
  const open = intentions.filter((item) => item.answeredAt === undefined)
  const [today] = useState(() => dayKeyFor(Date.now(), dayStartHour))
  const until = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(dayKeyToLocalDate(addDays(today, days - 1)))
  const segmentCounts = new Map([...sentences].map(([id, list]) => [id, list.length]))

  const begin = async () => {
    if (!ready) return
    setSaving(true)
    try {
      const row = await createExperiment({
        prayer: novena ? { kind: 'novena', novenaId: novena.id } : { kind: 'text', textId: text!.id },
        title: novena ? novena.title : text!.title,
        days,
        intention: chosen ? '' : intention,
        intentionId: chosen?.id,
      })
      protectionChanged()
      navigate(`/experiments/${row.id}`, { replace: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader backTo="/experiments" rubric={t('experiment.titleNew')} title={novena?.title ?? text?.title ?? t('experiment.titleNew')} />
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void begin()
        }}
      >
        <Card>
          <p className="mb-2 font-medium">{t('experiment.fieldPrayer')}</p>
          {novena ? (
            <p className="font-serif text-lg font-semibold">
              <span className="mr-2 text-sm font-sans font-medium text-ink-soft">{t('experiment.novenaChosen')}</span>
              {novena.title}
            </p>
          ) : text ? (
            <div className="flex items-center gap-3">
              <TextTypeIcon type={text.type} size={22} className="text-gold-ink" />
              <span className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{text.title}</span>
              <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
                {t('experiment.changePrayer')}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setPicking(true)} icon="plus">
              {t('experiment.pickPrayer')}
            </Button>
          )}
          {text && (
            <p className="mt-3 text-sm text-ink-soft">
              {needsRequestStep({ kind: 'text', textId: text.id }, sentences.get(text.id) ?? []) ? t('experiment.ownMoment', { time: clockLabel(ownWordsMax) }) : t('experiment.hasMoment')}
            </p>
          )}
          {!novena && (
            <Link to="/novenas" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">
              {t('experiment.orNovena')}
            </Link>
          )}
        </Card>

        <Card>
          <p className="mb-3 font-medium">{t('experiment.fieldDays')}</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <Chip key={preset} pressed={days === preset} onClick={() => setDays(preset)}>
                {t('counts.days', { count: preset })}
              </Chip>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-soft">{t('experiment.customDays')}</span>
            <Stepper label={t('experiment.customDays')} value={days} min={EXPERIMENT_DAYS.min} max={EXPERIMENT_DAYS.max} onChange={(value) => setDays(clampDays(value))} format={(value) => t('counts.days', { count: value })} />
          </div>
          <p className="mt-3 text-sm text-ink-soft">{t('experiment.untilDate', { date: until })}</p>
        </Card>

        <Card>
          <p className="mb-1 font-medium">{t('experiment.fieldIntention')}</p>
          <p className="mb-3 text-sm text-ink-soft">{t('experiment.intentionHint')}</p>
          {chosen ? (
            <div data-testid="experiment-intention">
              <IntentionCard intention={chosen} row />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setChoosing(true)}>
                  {t('experiment.changeIntention')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIntentionId(null)}>
                  {t('experiment.writeIntention')}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <textarea
                value={intention}
                maxLength={INTENTION_BODY_MAX}
                rows={4}
                onChange={(event) => setIntention(event.target.value)}
                aria-label={t('experiment.fieldIntention')}
                placeholder={t('experiment.intentionPlaceholder')}
                className="block min-h-28 w-full resize-y rounded-2xl border border-line-strong bg-surface px-4 py-3 font-serif text-lg leading-relaxed [field-sizing:content]"
              />
              <p className="mt-2 text-sm text-ink-soft">{t('experiment.intentionKept')}</p>
              {open.length > 0 && (
                <Button className="mt-3" variant="secondary" icon="sparkle" onClick={() => setChoosing(true)}>
                  {t('experiment.fromGallery')}
                </Button>
              )}
            </>
          )}
        </Card>

        <Button type="submit" size="hero" block disabled={!ready || saving}>
          {t('experiment.begin')}
        </Button>
      </form>

      <IntentionPicker
        open={choosing}
        intentions={open}
        onClose={() => setChoosing(false)}
        onPick={(picked) => {
          setIntentionId(picked.id)
          setChoosing(false)
        }}
      />
      <TextPicker
        open={picking}
        texts={texts}
        segmentCounts={segmentCounts}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          setTextId(id)
          setPicking(false)
        }}
      />
    </>
  )
}
