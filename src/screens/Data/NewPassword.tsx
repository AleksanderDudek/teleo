import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { MIN_PASSWORD } from './password'

const inputClass =
  'mt-1.5 h-11 w-full rounded-2xl border border-line bg-surface px-4 text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none'

interface NewPasswordProps {
  password: string
  repeat: string
  disabled: boolean
  onPassword: (value: string) => void
  onRepeat: (value: string) => void
}

/** A backup's new password, typed twice, with the warning that nobody can recover it (DECISIONS #111). */
export function NewPassword({ password, repeat, disabled, onPassword, onRepeat }: NewPasswordProps) {
  const { t } = useTranslation()
  const ids = { password: useId(), repeat: useId(), hint: useId() }
  const tooShort = password.length > 0 && password.length < MIN_PASSWORD
  const mismatch = repeat.length > 0 && password !== repeat
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={ids.password} className="font-medium text-ink">
          {t('data.password')}
        </label>
        <input
          id={ids.password}
          type="password"
          autoComplete="new-password"
          value={password}
          disabled={disabled}
          onChange={(event) => onPassword(event.target.value)}
          aria-invalid={tooShort || undefined}
          aria-describedby={ids.hint}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={ids.repeat} className="font-medium text-ink">
          {t('data.passwordRepeat')}
        </label>
        <input
          id={ids.repeat}
          type="password"
          autoComplete="new-password"
          value={repeat}
          disabled={disabled}
          onChange={(event) => onRepeat(event.target.value)}
          aria-invalid={mismatch || undefined}
          className={inputClass}
        />
      </div>
      <p id={ids.hint} className="text-sm text-ink-soft" aria-live="polite">
        {mismatch ? (
          <span className="font-semibold text-bad">{t('data.passwordMismatch')}</span>
        ) : (
          <span className={tooShort ? 'font-semibold text-bad' : undefined}>{t('data.passwordTooShort', { count: MIN_PASSWORD })}</span>
        )}
      </p>
      <p className="flex gap-2 rounded-xl bg-near-soft px-3 py-2.5 text-sm text-near">
        <Icon name="warning" size={18} tone="plain" className="mt-0.5 shrink-0" />
        {t('data.passwordWarning')}
      </p>
    </div>
  )
}
