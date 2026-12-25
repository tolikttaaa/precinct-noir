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

/**
 * What a player's note says for an observer: who they're hiding as and the cards they hold. The notes sit
 * on the folder's edge beside the board, so the secrets stay next to whom they belong to.
 */
export function SeatNote({ seat }: { seat: XraySeat }) {
  const { t } = useTranslation()
  return (
    <dl className="seat-note">
      <dt>{t('observer.hiding')}</dt>
      <dd>
        {seat.identity === undefined ? t('observer.noIdentity') : <Names ids={[seat.identity]} />}
      </dd>
      {seat.hand && (
        <>
          <dt>{t('observer.hand')}</dt>
          <dd>{seat.hand.length === 0 ? t('observer.noHand') : <Names ids={seat.hand} />}</dd>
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
