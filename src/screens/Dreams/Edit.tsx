import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/schema'
import type { IntentionPhotoRow, IntentionRow } from '@/db/types'
import { INTENTION_BODY_MAX, INTENTION_PHOTOS_MAX, INTENTION_TITLE_MAX, isWorthKeeping } from '@/domain/intention/rules'
import { protectionChanged } from '@/hooks/useProtection'
import { newId } from '@/lib/id'
import { optimisePhoto } from '@/lib/photo'
import { setExperimentIntention } from '@/services/experiments'
import { createIntention, photosOf, saveIntention, type PhotoInput } from '@/services/intentions'
import { toast } from '@/stores/ui'

interface Draft {
  intention: IntentionRow | null
  photos: IntentionPhotoRow[]
  /** Words an experiment already carries (one begun before the gallery): the start of the new intention. */
  words: string
}

/**
 * Writing an intention (`/dreams/new`, `/dreams/:intentionId/edit`; DECISIONS #189). `?experiment=<id>` gives the new
 * intention to that experiment and returns there.
 */
export default function EditDream() {
  const { intentionId } = useParams()
  const [params] = useSearchParams()
  const experimentId = params.get('experiment')
  const draft = useLiveQuery(async (): Promise<Draft> => {
    const intention = intentionId ? ((await db.intentions.get(intentionId)) ?? null) : null
    const experiment = !intentionId && experimentId ? await db.experiments.get(experimentId) : undefined
    return { intention, photos: intention ? await photosOf(intention.id) : [], words: experiment && !experiment.intentionId ? experiment.intention : '' }
    // Read once: the form owns the words from here on.
  }, [])
  if (draft === undefined) return null
  return <Form draft={draft} experimentId={intentionId ? null : experimentId} />
}

interface FormPhoto {
  key: string
  thumb: string
  input: PhotoInput
}

function Form({ draft, experimentId }: { draft: Draft; experimentId: string | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { intention } = draft
  const back = experimentId ? `/experiments/${experimentId}` : intention ? `/dreams/${intention.id}` : '/dreams'
  const [title, setTitle] = useState(intention?.title ?? '')
  const [body, setBody] = useState(intention?.body ?? draft.words)
  const [photos, setPhotos] = useState<FormPhoto[]>(() => draft.photos.map((photo) => ({ key: photo.id, thumb: photo.thumb, input: { id: photo.id } })))
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const room = INTENTION_PHOTOS_MAX - photos.length
  const ready = isWorthKeeping(title, body, photos.length) && !adding && !saving

  const add = async (files: File[]) => {
    if (files.length === 0) return
    setAdding(true)
    let failed = 0
    // One at a time: a phone holds one decoded picture in memory, not six.
    for (const picked of files.slice(0, room)) {
      try {
        const photo = await optimisePhoto(picked)
        setPhotos((current) => (current.length < INTENTION_PHOTOS_MAX ? [...current, { key: newId(), thumb: photo.thumb, input: photo }] : current))
      } catch {
        failed++
      }
    }
    if (failed > 0) toast({ kind: 'error', title: t('dreams.photoError', { count: failed }) })
    if (files.length > room) toast({ kind: 'info', title: t('dreams.photoLimit', { count: INTENTION_PHOTOS_MAX }) })
    setAdding(false)
  }

  const save = async () => {
    if (!ready) return
    setSaving(true)
    try {
      const input = { title, body, photos: photos.map((photo) => photo.input) }
      const row = intention ? await saveIntention(intention.id, input) : await createIntention(input)
      if (experimentId) await setExperimentIntention(experimentId, row.id)
      protectionChanged()
      navigate(experimentId ? `/experiments/${experimentId}` : `/dreams/${row.id}`, { replace: true })
    } catch {
      toast({ kind: 'error', title: t('dreams.saveError') })
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader backTo={back} rubric={t('dreams.rubric')} title={intention ? t('dreams.titleEdit') : t('dreams.titleNew')} />
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Card>
          <label className="block">
            <span className="mb-1 block font-medium">{t('dreams.fieldTitle')}</span>
            <span className="mb-3 block text-sm text-ink-soft">{t('dreams.fieldTitleHint')}</span>
            <input
              value={title}
              maxLength={INTENTION_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t('dreams.titlePlaceholder')}
              className="h-12 w-full rounded-2xl border border-line-strong bg-surface px-4 font-serif text-lg"
            />
          </label>
        </Card>

        <Card>
          <label className="block">
            <span className="mb-1 block font-medium">{t('dreams.fieldBody')}</span>
            <span className="mb-3 block text-sm text-ink-soft">{t('dreams.fieldBodyHint')}</span>
            <textarea
              data-testid="dream-body"
              value={body}
              maxLength={INTENTION_BODY_MAX}
              rows={8}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('dreams.bodyPlaceholder')}
              className="block min-h-48 w-full resize-y rounded-2xl border border-line-strong bg-surface px-4 py-3 font-serif text-lg leading-relaxed [field-sizing:content]"
            />
          </label>
          {body.length > INTENTION_BODY_MAX * 0.9 && (
            <p className="tabular mt-2 text-right text-sm text-ink-soft">
              {body.length} / {INTENTION_BODY_MAX}
            </p>
          )}
        </Card>

        <Card>
          <p className="mb-1 font-medium">{t('dreams.fieldPhotos')}</p>
          <p className="mb-3 text-sm text-ink-soft">{t('dreams.fieldPhotosHint', { count: INTENTION_PHOTOS_MAX })}</p>
          {photos.length > 0 && (
            <ul data-testid="dream-photos" className="mb-4 grid grid-cols-3 gap-3">
              {photos.map((photo, index) => (
                <li key={photo.key} className="relative">
                  <img src={photo.thumb} alt={t('dreams.photoOf', { n: index + 1, total: photos.length })} className="aspect-square w-full rounded-2xl border border-line bg-sunk object-cover" />
                  {index === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{t('dreams.cover')}</span>}
                  <button
                    type="button"
                    onClick={() => setPhotos((current) => current.filter((item) => item.key !== photo.key))}
                    aria-label={t('dreams.removePhoto', { n: index + 1 })}
                    className="absolute -top-2 -right-2 inline-flex size-11 items-center justify-center"
                  >
                    <span className="inline-flex size-8 items-center justify-center rounded-full border border-line-strong bg-surface text-ink shadow-sm">
                      <Icon name="x" size={16} tone="plain" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={file}
            data-testid="dream-file"
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              // The same picture can be chosen again after it was removed.
              event.target.value = ''
              void add(files)
            }}
          />
          {room > 0 && (
            <Button variant="secondary" icon="image" disabled={adding} onClick={() => file.current?.click()}>
              {adding ? t('dreams.photoWorking') : t('dreams.addPhotos')}
            </Button>
          )}
          <p className="mt-3 text-sm text-ink-soft">{t('dreams.photosStay')}</p>
        </Card>

        <Button type="submit" size="hero" block disabled={!ready}>
          {t('dreams.save')}
        </Button>
      </form>
    </>
  )
}
