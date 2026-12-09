import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConnectionNotice, Masthead } from '../components/Chrome'
import { Lineup } from '../components/Lineup'
import { playingIds } from '../components/seats'
import { hitOf } from '../game/hitList/hit'
import { HitTv } from '../game/hitList/HitTv'
import { hitLogLine } from '../game/hitList/text'
import { XrayFile } from '../game/observer/XrayFile'
import {
  duelXray,
  hitXray,
  identityTags,
  privateLines,
  spyXray,
  type Xray,
} from '../game/observer/xray'
import { DuelTv } from '../game/shadowDuel/DuelTv'
import { duelOf } from '../game/shadowDuel/moves'
import { logLine } from '../game/shadowDuel/text'
import { spyOf } from '../game/spyRing/spy'
import { SpyTv } from '../game/spyRing/SpyTv'
import { spyLogLine } from '../game/spyRing/text'
import { useModes } from '../hooks/useModes'
import { useRoom } from '../hooks/useRoom'
import { errorText, modeName } from '../i18n/text'
import { api } from '../net/api'
import {
  forgetCredentials,
  loadCredentials,
  saveCredentials,
  type Credentials,
} from '../net/credentials'
import type { HitListEvent, RoomView, ShadowDuelEvent, SpyRingEvent } from '../protocol/generated'
import { navigate } from '../routing'
import { Connecting, Ended, RoundOver, StoppedEarly } from './RoomParts'

/** An observer at `/watch/CODE`: asks to watch, then shows the board with every secret beside it. */
export function ObserverScreen({ code }: { code: string }) {
  const [credentials, setCredentials] = useState(() => loadCredentials(code, 'observer'))
  if (!credentials) return <WatchGate code={code} onIn={setCredentials} />
  return <ObserverRoom code={code} credentials={credentials} />
}

function WatchGate({ code, onIn }: { code: string; onIn: (credentials: Credentials) => void }) {
  const { t } = useTranslation()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string>()

  async function watch() {
    setWorking(true)
    setError(undefined)
    try {
      const { observerToken } = await api.observe(code)
      const credentials = { token: observerToken, clientSeq: 0 }
      saveCredentials(code, 'observer', credentials)
      onIn(credentials)
    } catch (failure) {
      setError(errorText(t, failure, code))
      setWorking(false)
    }
  }

  return (
    <div className="screen screen--plain">
      <Masthead code={code} />
      <main className="plain">
        <h1 className="plain__title">{t('observer.title', { code })}</h1>
        <p>{t('observer.intro')}</p>
        <button type="button" className="button" disabled={working} onClick={() => void watch()}>
          {working ? t('observer.working') : t('observer.action')}
        </button>
        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}
      </main>
    </div>
  )
}

function ObserverRoom({ code, credentials }: { code: string; credentials: Credentials }) {
  const { t, i18n } = useTranslation()
  const { state } = useRoom(code, 'observer', credentials)
  const modes = useModes()

  useEffect(() => {
    if (state.ending) forgetCredentials(code, 'observer')
  }, [code, state.ending])

  const room = state.room
  const duel = room && duelOf(state, room)
  const spy = room && spyOf(state, room)
  const hit = room && hitOf(state, room)
  const xray: Xray | undefined = room
    ? duel
      ? duelXray(t, room, duel.view)
      : spy
        ? spyXray(t, room, spy.view)
        : hit
          ? hitXray(t, room, hit.view)
          : undefined
    : undefined
  const tags = useMemo(() => xray && identityTags(xray), [xray])

  if (state.ending) {
    return (
      <Ended
        code={code}
        ending={state.ending}
        action={{ label: t('endings.home'), run: () => navigate('/') }}
      />
    )
  }
  if (!room) return <Connecting code={code} />

  const language = i18n.language
  const secrets = !xray
    ? []
    : privateLines(t, room, state.events, (event) =>
        duel
          ? logLine(t, language, room, event as ShadowDuelEvent)
          : spy
            ? spyLogLine(t, language, room, event as SpyRingEvent)
            : hitLogLine(t, language, room, event as HitListEvent),
      )
  const board = duel ? (
    <DuelTv room={room} duel={duel} tags={tags} />
  ) : spy ? (
    <SpyTv room={room} spy={spy} tags={tags} />
  ) : hit ? (
    <HitTv room={room} hit={hit} tags={tags} />
  ) : undefined

  return (
    <div className="screen screen--tv screen--observer">
      <Masthead code={code} watching={room.watching} />
      <ConnectionNotice connection={state.connection} />
      {board && xray ? (
        <>
          {board}
          <XrayFile xray={xray} secrets={secrets} />
        </>
      ) : (
        <Waiting room={room} max={modes?.find((m) => m.id === room.mode)?.maxPlayers} />
      )}
    </div>
  )
}

/** Between games: who's in the room, and how the last game ended. */
function Waiting({ room, max }: { room: RoomView; max?: number }) {
  const { t } = useTranslation()
  const players = max ?? room.members.length
  return (
    <main className="plain">
      <h1 className="plain__title">{modeName(t, room.mode)}</h1>
      {room.status === 'finished' && <RoundOver room={room} />}
      <StoppedEarly room={room} />
      <p role="status">{t('observer.waiting')}</p>
      <Lineup
        members={room.members}
        playing={playingIds(room.members, room.seats, players)}
        vip={room.vip}
        mode={{ name: modeName(t, room.mode), players }}
      />
    </main>
  )
}
