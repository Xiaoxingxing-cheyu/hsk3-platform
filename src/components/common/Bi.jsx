/**
 * <Bi /> - the bilingual text primitive.
 *
 * Product rule: every platform instruction is shown as two lines — the
 * learner's language first, Chinese directly below.
 *   RU track: Russian / Chinese
 *   EN track: English / Chinese
 *
 * Russian strings double as dictionary keys, so existing call sites need no
 * change. Pass `en` explicitly when the Russian text is interpolated
 * (`Привет, ${name}!`), because such strings cannot be keyed.
 */
import { translate, useLocale } from '../../i18n/index.jsx'

export function Bi({ ru, zh, en, className = '', inline = false, onColor = false }) {
  const locale = useLocale()
  const top = translate(ru, locale, en)
  const classes = ['bi', inline ? 'bi--inline' : '', onColor ? 'bi--on-color' : '', className]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes}>
      <span className="bi__ru">{top}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
    </span>
  )
}

/** Heading variant that keeps the same two-line rhythm. */
export function BiHeading({ ru, zh, en, as: Tag = 'h1', className = '' }) {
  const locale = useLocale()
  return (
    <Tag className={`bi-heading ${className}`.trim()}>
      <span className="bi__ru">{translate(ru, locale, en)}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
    </Tag>
  )
}

/**
 * Button label that never breaks the two-line rule.
 * Usage: <button className="btn"><BtnLabel ru="Продолжить" zh="继续" /></button>
 */
export function BtnLabel({ ru, zh, en }) {
  const locale = useLocale()
  return (
    <span className="btn__inner">
      <span>{translate(ru, locale, en)}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
    </span>
  )
}

/** Label + hint block used by forms. */
export function FieldLabel({ ru, zh, hint, hintEn }) {
  const locale = useLocale()
  return (
    <span className="field__label">
      <span>{translate(ru, locale)}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
      {hint ? <span className="field__hint">{translate(hint, locale, hintEn)}</span> : null}
    </span>
  )
}
