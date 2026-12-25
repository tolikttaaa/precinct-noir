import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { suspectName } from '../suspects'
import type { PrivateLine, Xray, XraySeat } from './xray'

/** How many deck cards the file lists (the next draws); the rest is a count. */
const DECK_SHOWN = 3

/** Names of suspects, comma-separated in the reader's language. */
function Names({ ids }: { ids: readonly number[] }) {
  const { i18n } = useTranslation()
  return <>{ids.map((id) => suspectName(id, i18n.language)).join(', ')}</>
}

/** A spy in a fedora and dark glasses: who the player is hiding as. */
function SpyIcon() {
  return (
    <svg className="seat-note__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 9.5 8.6 4.2c.2-.7 1-1 1.6-.7l1.8.8 1.8-.8c.6-.3 1.4 0 1.6.7L17 9.5Z" />
      <path d="M2.5 10.2c2.6 1.3 5.8 1.9 9.5 1.9s6.9-.6 9.5-1.9c.4 1-.3 1.9-1.6 2.4-2.2.8-5 1.2-7.9 1.2s-5.7-.4-7.9-1.2c-1.3-.5-2-1.4-1.6-2.4Z" />
      <path d="M5.5 15.2h5.3l.6.7h1.2l.6-.7h5.3v1.3c0 1.7-1.3 3-3 3h-.5c-1.4 0-2.6-1-2.9-2.4h-.2c-.3 1.4-1.5 2.4-2.9 2.4h-.5c-1.7 0-3-1.3-3-3Z" />
    </svg>
  )
}

/** A fan of playing cards: the cards the player holds. */
function CardsIcon() {
  return (
    <svg className="seat-note__icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="6" width="9" height="13" rx="1.5" transform="rotate(-14 7.5 12.5)" />
      <rect x="11" y="5" width="9" height="13" rx="1.5" transform="rotate(10 15.5 11.5)" />
      <rect x="7.5" y="4" width="9" height="13" rx="1.5" />
    </svg>
  )
}

/**
 * What a player's note says for an observer: who they're hiding as, by a little spy, and the cards they
 * hold, by a fan of cards (the words stay for screen readers). The notes sit on the folder's edge beside
 * the board, so the secrets stay next to whom they belong to.
 */
export function SeatNote({ seat }: { seat: XraySeat }) {
  const { t } = useTranslation()
  return (
    <dl className="seat-note">
      <dt>
        <SpyIcon />
        <span className="visually-hidden">{t('observer.hiding')}</span>
      </dt>
      <dd>
        {seat.identity === undefined ? (
          <span className="seat-note__none">{t('observer.noIdentity')}</span>
        ) : (
          <Names ids={[seat.identity]} />
        )}
      </dd>
      {seat.hand && (
        <>
          <dt>
            <CardsIcon />
            <span className="visually-hidden">{t('observer.hand')}</span>
          </dt>
          <dd>
            {seat.hand.length === 0 ? (
              <span className="seat-note__none">{t('observer.noHand')}</span>
            ) : (
              <Names ids={seat.hand} />
            )}
          </dd>
        </>
      )}
    </dl>
  )
}

/**
 * The rest of what the players can't see, for an observer: the hidden list, the next cards in the deck, and
 * every line of the case log that was told in private (who hides as whom is on the players' notes). Seen
 * through one player's eyes ([only]), just what that player was told.
 */
export function XrayFile({
  xray,
  secrets,
  only,
}: {
  xray: Xray
  secrets: readonly PrivateLine[]
  only?: XraySeat
}) {
  const { t } = useTranslation()
  const titleId = useId()
  const privateId = useId()
  const rest = xray.deck.length - DECK_SHOWN
  return (
    <section className="xray slate" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title">
        {only ? t('observer.lens.knows', { name: only.name }) : t('observer.xray')}
      </h2>
      {!only && (
        <dl className="xray__facts">
          {xray.hitList && xray.hitList.length > 0 && (
            <>
              <dt>{t('observer.hitList')}</dt>
              <dd>
                <Names ids={xray.hitList} />
              </dd>
            </>
          )}
          <dt>{t('observer.deck')}</dt>
          <dd>
            {xray.deck.length === 0 ? (
              <span className="hint">{t('observer.deckEmpty')}</span>
            ) : (
              <>
                <Names ids={xray.deck.slice(0, DECK_SHOWN)} />
                {rest > 0 && ` … ${t('duel.deck', { count: rest })}`}
              </>
            )}
          </dd>
        </dl>
      )}
      <h3 id={privateId} className="section-title section-title--minor">
        {t('observer.private')}
      </h3>
      {secrets.length === 0 ? (
        <p className="hint">{t('observer.privateEmpty')}</p>
      ) : (
        <ol className="xray__private" aria-labelledby={privateId}>
          {secrets.map((line) => (
            <li key={line.seq}>
              <span className="xray__to">{t('observer.to', { name: line.to })}</span> {line.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
