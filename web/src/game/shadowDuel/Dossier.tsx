import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SuspectCard } from '../SuspectCard'
import { suspectName } from '../suspects'

const HOLD_KEYS = new Set([' ', 'Enter'])

/** A partner in the file: their name, and their identity when the agency shares identities. */
export interface FilePartner {
  readonly name: string
  readonly identity?: number
}

interface Props {
  /** What the closed file says about the player, like "You are the killer". */
  readonly role: string
  readonly identity?: number
  /** Evidence cards in hand. */
  readonly hand?: readonly number[]
  /** Partners in the same agency. */
  readonly partners?: readonly FilePartner[]
  /** The Hit List's face-down cards, in order, when the Hitman may see them. */
  readonly list?: readonly number[]
  /** The city with the player's own tile marked, shown inside the open file. */
  readonly city?: ReactNode
  /** What the identity is called, when not "You are" (Cat Burglar's Chief: "Your plainclothes officer"). */
  readonly identityLabel?: string
  /** What the hand is called, when not evidence (Cat Burglar's Thief: "Your other disguises"). */
  readonly handLabel?: string
}

/**
 * The player's file: a slim strip above the board, face down. While the player presses and holds it,
 * it opens over the whole screen with their identity, their evidence and where they stand in the city,
 * and it closes on release, so a glance at the phone gives nothing away. The open file is part of the
 * strip, so the finger that holds it never leaves it.
 */
export function Dossier({
  role,
  identity,
  hand = [],
  partners = [],
  list = [],
  city,
  identityLabel,
  handLabel,
}: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const keyDown = (e: KeyboardEvent) => {
    if (HOLD_KEYS.has(e.key) && !e.repeat) {
      e.preventDefault()
      setOpen(true)
    }
  }
  const keyUp = (e: KeyboardEvent) => {
    if (HOLD_KEYS.has(e.key)) setOpen(false)
  }
  const name = (id: number) => suspectName(id, i18n.language)
  const spoken =
    identity === undefined
      ? t('duel.file.none')
      : [
          identityLabel
            ? `${identityLabel}: ${name(identity)}.`
            : t('duel.log.yourIdentity', { name: name(identity) }),
          hand.length > 0 && `${handLabel ?? t('duel.file.hand')}: ${hand.map(name).join(', ')}.`,
          list.length > 0 && `${t('duel.file.list')}: ${list.map(name).join(', ')}.`,
          ...partners.map((p) =>
            p.identity === undefined
              ? t('duel.file.partner', { player: p.name })
              : t('duel.file.partnerIs', { player: p.name, name: name(p.identity) }),
          ),
        ]
          .filter(Boolean)
          .join(' ')
  return (
    <section className="dossier" data-open={open || undefined}>
      <div
        role="button"
        tabIndex={0}
        className="dossier__folder"
        aria-pressed={open}
        aria-label={`${t('duel.file.title')}: ${t('duel.file.hold')}`}
        onPointerDown={() => setOpen(true)}
        onPointerUp={() => setOpen(false)}
        onPointerLeave={() => setOpen(false)}
        onPointerCancel={() => setOpen(false)}
        onKeyDown={keyDown}
        onKeyUp={keyUp}
        onBlur={() => setOpen(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="dossier__tab" aria-hidden="true">
          {t('duel.file.title')}
        </span>
        <span className="dossier__closed" aria-hidden="true">
          <span className="dossier__role">{role}</span>
          <span className="dossier__hold">{t('duel.file.hold')}</span>
        </span>
        {open && (
          <div className="dossier__open" aria-hidden="true">
            <span className="dossier__title">{t('duel.file.title')}</span>
            <div className="dossier__people">
              <div className="dossier__group">
                <span className="dossier__label dossier__label--you">
                  {identityLabel ?? t('duel.file.identity')}
                </span>
                {identity === undefined ? (
                  <span className="dossier__none">{t('duel.file.none')}</span>
                ) : (
                  <span className="dossier__identity">
                    <SuspectCard id={identity} mine />
                  </span>
                )}
              </div>
              {partners.length > 0 && (
                <div className="dossier__group">
                  <span className="dossier__label dossier__label--evidence">
                    {t('duel.file.partners')}
                  </span>
                  <ul className="dossier__partners">
                    {partners.map((p) => (
                      <li key={p.name} className="dossier__partner">
                        <span className="dossier__partner-name">{p.name}</span>
                        {p.identity === undefined ? (
                          <span className="dossier__none">{t('duel.file.partnerHidden')}</span>
                        ) : (
                          <SuspectCard id={p.identity} />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {hand.length > 0 && (
                <div className="dossier__group">
                  <span className="dossier__label dossier__label--evidence">
                    {handLabel ?? t('duel.file.hand')}
                  </span>
                  <span
                    className="dossier__hand"
                    style={{ '--per-row': Math.min(hand.length, 4) } as CSSProperties}
                  >
                    {hand.map((id) => (
                      <SuspectCard key={id} id={id} />
                    ))}
                  </span>
                </div>
              )}
              {list.length > 0 && (
                <div className="dossier__group">
                  <span className="dossier__label dossier__label--evidence">
                    {t('duel.file.list')}
                  </span>
                  <span
                    className="dossier__hand"
                    style={{ '--per-row': Math.min(list.length, 4) } as CSSProperties}
                  >
                    {list.map((id) => (
                      <SuspectCard key={id} id={id} />
                    ))}
                  </span>
                </div>
              )}
            </div>
            {city && <div className="dossier__city">{city}</div>}
            <span className="dossier__hint">{t('duel.file.hint')}</span>
          </div>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {open ? spoken : ''}
      </p>
    </section>
  )
}
