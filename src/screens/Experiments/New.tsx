import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { TextTypeIcon } from '@/components/TextTypeIcon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { PageHeader } from '@/components/ui/PageHeader'
import { Stepper } from '@/components/ui/Stepper'
import { db } from '@/db/schema'
import type { TextItem } from '@/db/types'
import { clampDays, EXPERIMENT_DAYS, INTENTION_MAX, needsRequestStep, presetsFor } from '@/domain/experiment/rules'
import type { NovenaEntry } from '@/domain/novena/types'
import { clockLabel } from '@/domain/session/ownWordsTimer'
import { isListedText } from '@/domain/text/visibility'
import { addDays, dayKeyFor, dayKeyToLocalDate } from '@/domain/time/dayKey'
import { useNovenaIndex } from '@/screens/Novenas/useNovenas'
import { TextPicker } from '@/screens/SessionBuilder/TextPicker'
import { createExperiment } from '@/services/experiments'
import { protectionChanged } from '@/hooks/useProtection'
import { useAppSettings } from '@/stores/settings'

/** New experiment (`/experiments/new?text=<id>` or `?novena=<id>`): the prayer, the number of days, the intention. */
export default function NewExperiment() {
  const [params] = useSearchParams()
  const { uiLang } = useAppSettings()
  const novenaId = params.get('novena')
  const { data: novenas } = useNovenaIndex(uiLang, novenaId !== null)
  const data = useLiveQuery(async () => {
    const [texts, segments] = await Promise.all([db.texts.toArray(), db.segments.toArray()])
    const sentences = new Map<string, string[]>()
    for (const segment of segments) if (!segment.archived) sentences.set(segment.textId, [...(sentences.get(segment.textId) ?? []), segment.content])
    return { texts: texts.filter((text) => isListedText(text, uiLang) && !text.archived), sentences }
  }, [uiLang])

  if (data === undefined || (novenaId !== null && novenas === undefined)) return null
  const novena = novenaId !== null ? (novenas?.find(({ id }) => id === novenaId) ?? null) : null
  return <Form key={novena?.id ?? 'text'} texts={data.texts} sentences={data.sentences} novena={novena} initialTextId={params.get('text')} />
}

function Form({ texts, sentences, novena, initialTextId }: { texts: TextItem[]; sentences: Map<string, string[]>; novena: NovenaEntry | null; initialTextId: string | null }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { dayStartHour, ownWordsMax } = useAppSettings()
  const presets = presetsFor(novena?.days)
  const [textId, setTextId] = useState(initialTextId)
  const [days, setDays] = useState(presets.includes(30) ? 30 : (presets[0] ?? 30))
  const [intention, setIntention] = useState('')
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)

  const text = !novena && textId ? texts.find((item) => item.id === textId) : undefined
  const ready = !!novena || !!text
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
        intention,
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
          <label className="block">
            <span className="mb-1 block font-medium">{t('experiment.fieldIntention')}</span>
            <span className="mb-3 block text-sm text-ink-soft">{t('experiment.intentionHint')}</span>
            <input
              value={intention}
              maxLength={INTENTION_MAX}
              onChange={(event) => setIntention(event.target.value)}
              placeholder={t('experiment.intentionPlaceholder')}
              className="h-12 w-full rounded-full border border-line-strong bg-surface px-4"
            />
          </label>
        </Card>

        <Button type="submit" size="hero" block disabled={!ready || saving}>
          {t('experiment.begin')}
        </Button>
      </form>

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
