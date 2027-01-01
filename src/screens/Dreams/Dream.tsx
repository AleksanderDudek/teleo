import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { PhotoStrip } from '@/components/intention/PhotoStrip'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/schema'
import { intentionText, intentionTitle } from '@/domain/intention/rules'
import { useIntention } from '@/hooks/useIntentions'
import { protectionChanged } from '@/hooks/useProtection'
import { deleteIntention, setAnswered } from '@/services/intentions'

/** One intention of the dream gallery (DECISIONS #189): its photographs, its words, and the way into an experiment. */
export default function Dream() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { intentionId = '' } = useParams()
  const found = useIntention(intentionId)
  const experiments = useLiveQuery(async () => (await db.experiments.toArray()).filter((row) => row.intentionId === intentionId).sort((a, b) => b.createdAt - a.createdAt), [intentionId])
  const [asking, setAsking] = useState(false)

  if (found === undefined || experiments === undefined) return null
  if (found === null) {
    return (
      <>
        <PageHeader backTo="/dreams" title={t('dreams.notFound')} />
        <Link to="/dreams" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t('dreams.backToGallery')}
        </Link>
      </>
    )
  }

  const { intention, photos } = found
  const text = intentionText(intention)
  const answered = intention.answeredAt !== undefined
  const date = (at: number) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(at)
  const mark = async (value: boolean) => {
    await setAnswered(intention.id, value)
    protectionChanged()
  }

  return (
    <>
      <PageHeader backTo="/dreams" rubric={t('dreams.rubric')} title={intentionTitle(intention) || t('dreams.untitled')} subtitle={t('dreams.since', { date: date(intention.createdAt) })} />

      {answered && (
        <p data-testid="dream-answered" className="mt-4 flex items-center gap-2 rounded-2xl bg-ok-soft px-4 py-3 font-semibold text-ok">
          <Icon name="seal-check" size={20} tone="plain" />
          {t('dreams.answeredOn', { date: date(intention.answeredAt ?? 0) })}
        </p>
      )}

      <PhotoStrip photos={photos} large className="mt-5" />
      {text && <p className="mt-5 font-serif text-lg leading-relaxed break-words whitespace-pre-wrap">{text}</p>}

      <div className="mt-7 flex flex-col gap-3">
        {!answered && (
          <ButtonLink to={`/experiments/new?intention=${intention.id}`} size="hero" block icon="hourglass">
            {t('dreams.beginExperiment')}
          </ButtonLink>
        )}
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink to={`/dreams/${intention.id}/edit`} variant="secondary" icon="pencil-simple">
            {t('dreams.edit')}
          </ButtonLink>
          <Button variant="secondary" icon={answered ? 'arrow-counter-clockwise' : 'seal-check'} onClick={() => void mark(!answered)}>
            {answered ? t('dreams.markWaiting') : t('dreams.markAnswered')}
          </Button>
        </div>
      </div>

      {experiments.length > 0 && (
        <section className="mt-8" aria-labelledby="dream-experiments">
          <h2 id="dream-experiments" className="mb-3 text-2xl font-semibold">
            {t('dreams.experiments')}
          </h2>
          <ul className="space-y-2">
            {experiments.map((row) => (
              <li key={row.id}>
                <Link to={`/experiments/${row.id}`} className="card card-lift flex min-h-14 items-center gap-3 p-4">
                  <Icon name="hourglass" size={22} className="shrink-0 text-gold-ink" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-lg font-semibold">{row.title}</span>
                    <span className="text-sm text-ink-soft">{t('experiment.progress', { done: row.prayed.length, total: row.days })}</span>
                  </span>
                  <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8">
        <Button variant="ghost" icon="trash" onClick={() => setAsking(true)}>
          {t('dreams.delete')}
        </Button>
      </div>

      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={t('dreams.deleteTitle')}
        description={t('dreams.deleteBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                await deleteIntention(intention.id)
                protectionChanged()
                navigate('/dreams', { replace: true })
              }}
            >
              {t('dreams.delete')}
            </Button>
          </>
        }
      />
    </>
  )
}
