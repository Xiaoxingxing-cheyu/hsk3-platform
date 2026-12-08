/**
 * <Bi /> - the bilingual text primitive.
 *
 * Product rule (non-negotiable): every platform instruction is shown in
 * Russian first, Chinese directly below. Chinese learning material uses
 * dedicated components instead.
 */

export function Bi({ ru, zh, className = '', inline = false, onColor = false }) {
  const classes = ['bi', inline ? 'bi--inline' : '', onColor ? 'bi--on-color' : '', className]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes}>
      <span className="bi__ru">{ru}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
    </span>
  )
}

/** Heading variant that keeps the same Russian-over-Chinese rhythm. */
export function BiHeading({ ru, zh, as: Tag = 'h1', className = '' }) {
  return (
    <Tag className={`bi-heading ${className}`.trim()}>
      <span className="bi__ru">{ru}</span>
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
export function BtnLabel({ ru, zh }) {
  return (
    <span className="btn__inner">
      <span>{ru}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
    </span>
  )
}

/** Label + hint block used by forms. */
export function FieldLabel({ ru, zh, hint }) {
  return (
    <span className="field__label">
      <span>{ru}</span>
      {zh ? (
        <span className="bi__zh" lang="zh">
          {zh}
        </span>
      ) : null}
      {hint ? <span className="field__hint">{hint}</span> : null}
    </span>
  )
}
