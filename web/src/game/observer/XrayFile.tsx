import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Stamp } from '../../components/Stamp'
import { suspectName } from '../suspects'
import type { PrivateLine, Xray, XraySeat } from './xray'

/** How many deck cards the file lists; the rest is a count. */
const DECK_SHOWN = 8

/** Names of suspects, comma-separated in the reader's language. */
function Names({ ids }: { ids: readonly number[] }) {
  const { i18n } = useTranslation()
  return <>{ids.map((id) => suspectName(id, i18n.language)).join(', ')}</>
}

/**
 * Everything the players can't see, for an observer: who each one is hiding as and what they hold, the
 * hidden list, the deck from the top, and every line of the case log that was told in private. Seen through
 * one player's eyes ([only]), just what that player knows: who they are, their cards and what they were told.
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
      <ul className="xray__seats">
        {(only ? [only] : xray.seats).map((s) => (
          <li key={s.seat} className="xray__seat">
            <p className="xray__who">
              {s.role && <Stamp tone={s.tone}>{s.role}</Stamp>}
              <span className="xray__name">{s.name}</span>
            </p>
            <dl className="xray__facts">
              <dt>{t('observer.hiding')}</dt>
              <dd>
                {s.identity === undefined ? (
                  <span className="hint">{t('observer.noIdentity')}</span>
                ) : (
                  <Names ids={[s.identity]} />
                )}
              </dd>
              {s.hand && (
                <>
                  <dt>{t('observer.hand')}</dt>
                  <dd>
                    {s.hand.length === 0 ? (
                      <span className="hint">{t('observer.noHand')}</span>
                    ) : (
                      <Names ids={s.hand} />
                    )}
                  </dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>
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
