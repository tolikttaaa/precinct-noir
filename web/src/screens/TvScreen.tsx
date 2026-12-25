import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConnectionNotice, Masthead } from '../components/Chrome'
import { CodeStamp } from '../components/CodeStamp'
import { Lineup } from '../components/Lineup'
import { playingIds } from '../components/seats'
import { Link } from '../components/Link'
import { QrCode } from '../components/QrCode'
import { Version } from '../components/Version'
import { GuideBoard } from '../game/Guide'
import { hasGuide } from '../game/guides'
import { DuelTv } from '../game/shadowDuel/DuelTv'
import { duelOf } from '../game/shadowDuel/moves'
import { catOf } from '../game/catBurglar/cat'
import { CatTv } from '../game/catBurglar/CatTv'
import { hitOf } from '../game/hitList/hit'
import { HitTv } from '../game/hitList/HitTv'
import { spyOf } from '../game/spyRing/spy'
import { SpyTv } from '../game/spyRing/SpyTv'
import { cuesFor } from '../game/sounds'
import { useModes } from '../hooks/useModes'
import { useRoom } from '../hooks/useRoom'
import { modeName, modeSummary } from '../i18n/text'
import { forgetCredentials, loadCredentials, type Credentials } from '../net/credentials'
import { navigate } from '../routing'
import { useEventSounds } from '../sound/useEventSounds'
import { Connecting, Ended, GameUnderway, RoundOver, StoppedEarly } from './RoomParts'

/** The board screen at `/tv/CODE`. Only the screen that opened the room has its host token. */
export function TvScreen({ code }: { code: string }) {
  const [credentials] = useState(() => loadCredentials(code, 'host'))
  return credentials ? <TvRoom code={code} credentials={credentials} /> : <NotHost code={code} />
}

function NotHost({ code }: { code: string }) {
  const { t } = useTranslation()
  return (
    <div className="screen screen--plain">
      <Masthead code={code} />
      <main className="plain">
        <h1 className="plain__title">{t('tv.notHost', { code })}</h1>
        <p>{t('tv.notHostHint')}</p>
        <Link to={`/${code}`} className="button">
          {t('tv.joinAsPlayer')}
        </Link>
      </main>
    </div>
  )
}

function TvRoom({ code, credentials }: { code: string; credentials: Credentials }) {
  const { t } = useTranslation()
  const { state } = useRoom(code, 'host', credentials)
  const modes = useModes()
  // The board is where the room hears the game: one speaker, in step with what it shows.
  useEventSounds(state.events, state.replayedTo, cuesFor(state.game?.mode), true)

  useEffect(() => {
    if (state.ending) forgetCredentials(code, 'host')
  }, [code, state.ending])

  if (state.ending) {
    return (
      <Ended
        code={code}
        ending={state.ending}
        action={{ label: t('endings.openRoom'), run: () => navigate('/') }}
      />
    )
  }
  const room = state.room
  if (!room) return <Connecting code={code} />

  const mode = modes?.find((m) => m.id === room.mode)
  const max = mode?.maxPlayers ?? room.members.length
  const vipName = room.members.find((m) => m.id === room.vip)?.name
  const duel = duelOf(state, room)
  const rematch = vipName === undefined ? '' : t('game.waitingForRematch', { name: vipName })

  if (duel) {
    return (
      <div className="screen screen--tv">
        <Masthead music tilt watching={room.watching} />
        <ConnectionNotice connection={state.connection} />
        <DuelTv room={room} duel={duel} status={room.status === 'finished' ? rematch : undefined} />
      </div>
    )
  }
  const spy = spyOf(state, room)
  if (spy) {
    return (
      <div className="screen screen--tv">
        <Masthead music tilt watching={room.watching} />
        <ConnectionNotice connection={state.connection} />
        <SpyTv room={room} spy={spy} status={room.status === 'finished' ? rematch : undefined} />
      </div>
    )
  }
  const hit = hitOf(state, room)
  if (hit) {
    return (
      <div className="screen screen--tv">
        <Masthead music tilt watching={room.watching} />
        <ConnectionNotice connection={state.connection} />
        <HitTv room={room} hit={hit} status={room.status === 'finished' ? rematch : undefined} />
      </div>
    )
  }
  const cat = catOf(state, room)
  if (cat) {
    return (
      <div className="screen screen--tv">
        <Masthead music tilt watching={room.watching} />
        <ConnectionNotice connection={state.connection} />
        <CatTv room={room} cat={cat} status={room.status === 'finished' ? rematch : undefined} />
      </div>
    )
  }

  const players = playingIds(room.members, room.seats, max)
  // The typed sheet: the round's result, the players as notes, what the room waits for, the game.
  const sheet = (
    <>
      {room.status === 'finished' && <RoundOver room={room} />}
      <StoppedEarly room={room} />
      <Lineup
        members={room.members}
        playing={players}
        vip={room.vip}
        mode={{ name: modeName(t, room.mode), players: max }}
        // The free seats and "every seat is taken" only once the game's size is known.
        openSeats={room.status === 'lobby' && mode ? Math.max(0, max - players.size) : undefined}
      />
      <p className="tv__status" role="status">
        {room.status === 'in_game'
          ? ''
          : vipName === undefined
            ? t('lobby.waitingForPlayers')
            : room.status === 'lobby'
              ? `${mode && players.size >= max ? `${t('lobby.allSeats')} ` : ''}${t('lobby.waitingForVip', { name: vipName })}`
              : rematch}
      </p>
      {room.status === 'lobby' && (
        <div className="tv__mode">
          <h2 className="section-title">{modeName(t, room.mode)}</h2>
          <p>{modeSummary(t, room.mode)}</p>
        </div>
      )}
      {room.status === 'lobby' && <Version />}
    </>
  )
  const folderLabel = t('game.folder.tv', { code })

  // A walkthrough page or a game the TV can't draw keeps the left; the sheet stands beside it.
  if (
    room.status === 'in_game' ||
    (room.status === 'lobby' && room.guide !== undefined && hasGuide(room.mode))
  ) {
    return (
      <div className="screen screen--tv">
        <Masthead music watching={room.watching} />
        <ConnectionNotice connection={state.connection} />
        <main className="tv">
          {room.status === 'in_game' ? (
            <GameUnderway room={room} />
          ) : (
            <GuideBoard mode={room.mode} page={room.guide as number} code={code} />
          )}
          <aside className="case-folder tv__side" aria-label={folderLabel}>
            <div className="case-folder__tabs" aria-hidden="true">
              <span className="case-folder__tab case-folder__tab--label">{folderLabel}</span>
            </div>
            <div className="case-folder__sheet">{sheet}</div>
          </aside>
        </main>
      </div>
    )
  }

  // The room's case folder, open like a book: the code stamped on the left with the way in, and on
  // the right a typed sheet clipped in, with the players stuck on it as notes in their colours.
  return (
    <div className="screen screen--tv">
      <Masthead music watching={room.watching} />
      <ConnectionNotice connection={state.connection} />
      <main className="tv tv--spread">
        <section className="room-spread" aria-labelledby="case-code">
          <span
            className="case-folder__tab case-folder__tab--label room-spread__tab"
            aria-hidden="true"
          >
            {folderLabel}
          </span>
          <div className="room-spread__cover">
            <h1 id="case-code" className="visually-hidden">
              {t('lobby.codeLabel')}
            </h1>
            <CodeStamp code={code} label={t('lobby.codeLabel')} />
            <div className="tv__join room-spread__join">
              <QrCode value={`${window.location.origin}/${code}`} label={t('lobby.scan')} />
              <div>
                <p className="tv__address room-spread__address">
                  <span>{t('lobby.joinAt', { address: '' }).trim()}</span>{' '}
                  <span className="room-spread__host">{window.location.host}/</span>
                  <span className="room-spread__code">{code}</span>
                </p>
                <p className="hint">{t('lobby.scan')}</p>
              </div>
            </div>
          </div>
          <div className="room-spread__spine" aria-hidden="true" />
          <div className="case-folder__sheet room-spread__sheet">{sheet}</div>
        </section>
      </main>
    </div>
  )
}
