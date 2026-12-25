import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConnectionNotice, Masthead } from '../components/Chrome'
import { Lineup } from '../components/Lineup'
import { playingIds } from '../components/seats'
import { catOf } from '../game/catBurglar/cat'
import { CatTv } from '../game/catBurglar/CatTv'
import { catLogLine } from '../game/catBurglar/text'
import { hitOf } from '../game/hitList/hit'
import { HitTv } from '../game/hitList/HitTv'
import { hitLogLine } from '../game/hitList/text'
import { SeatNote, XrayFile } from '../game/observer/XrayFile'
import { LeadsKey, ViewSheet } from '../game/observer/Leads'
import { ObserverFolder } from '../game/observer/ObserverFolder'
import type { SideSlot } from '../game/TvSide'
import {
  catXray,
  duelXray,
  hitXray,
  huntDots,
  hunts,
  identityTags,
  privateLines,
  spyXray,
  type Xray,
} from '../game/observer/xray'
import { DuelTv } from '../game/shadowDuel/DuelTv'
import { duelOf } from '../game/shadowDuel/moves'
import { logLine } from '../game/shadowDuel/text'
import { spyNoteColor } from '../game/spyRing/colors'
import { seatColor } from '../game/seatColors'
import { spyOf } from '../game/spyRing/spy'
import { SpyTv } from '../game/spyRing/SpyTv'
import { spyLogLine } from '../game/spyRing/text'
import type { ObserverMarks } from '../game/Board'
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
import type {
  CatBurglarEvent,
  HitListEvent,
  RoomView,
  ShadowDuelEvent,
  SpyRingEvent,
} from '../protocol/generated'
import type { RoomState } from '../net/roomSocket'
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

/** The game as the player in [seat] gets it, from the projections the server sends observers. */
function through(state: RoomState, seat: number | undefined): RoomState {
  const game = state.game
  const perspective =
    seat === undefined ? undefined : game?.perspectives?.find((p) => p.seat === seat)
  return game && perspective
    ? { ...state, game: { ...game, view: perspective.view, legal: [] } }
    : state
}

function ObserverRoom({ code, credentials }: { code: string; credentials: Credentials }) {
  const { t, i18n } = useTranslation()
  const { state } = useRoom(code, 'observer', credentials)
  const modes = useModes()
  /** Whose eyes the board is seen through; undefined for the whole truth. */
  const [chosen, setLens] = useState<number>()
  const [leadsOn, setLeadsOn] = useState(false)

  useEffect(() => {
    if (state.ending) forgetCredentials(code, 'observer')
  }, [code, state.ending])

  const room = state.room
  const duel = room && duelOf(state, room)
  const spy = room && spyOf(state, room)
  const hit = room && hitOf(state, room)
  const cat = room && catOf(state, room)
  const xray: Xray | undefined = room
    ? duel
      ? duelXray(t, room, duel.view)
      : spy
        ? spyXray(t, room, spy.view)
        : hit
          ? hitXray(t, room, hit.view)
          : cat
            ? catXray(t, room, cat.view)
            : undefined
    : undefined
  // Eyes chosen for a player who is no longer in the game (a new round with fewer) fall back to the truth.
  const own = chosen === undefined ? undefined : xray?.seats.find((s) => s.seat === chosen)
  const lens = own?.seat
  const seen = through(state, lens)
  // Every mark of a player (note, tag, dots, key) wears the colour of their note.
  const color = (seat: number) => (spy ? spyNoteColor(spy.view, seat) : seatColor(seat))
  const huntList = xray ? hunts(xray, lens, color) : []
  const marks = ((): ObserverMarks | undefined => {
    if (!xray) return undefined
    // Through one player's eyes, only their own tag shows.
    return {
      tags: identityTags(xray, color, own),
      mine: own?.identity,
      evidence: own?.hand && new Set(own.hand),
      dots: leadsOn ? huntDots(huntList) : undefined,
      // Each player's secrets on their note; through one player's eyes, only that player's.
      notes: (seat) => {
        const s = xray.seats.find((x) => x.seat === seat)
        return s && (!own || own.seat === seat) ? <SeatNote seat={s} /> : undefined
      },
    }
  })()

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
  const team = state.game?.perspectives?.find((p) => p.seat === lens)?.team
  const secrets = !xray
    ? []
    : privateLines(
        t,
        room,
        state.events,
        (event) =>
          duel
            ? logLine(t, language, room, event as ShadowDuelEvent)
            : spy
              ? spyLogLine(t, language, room, event as SpyRingEvent)
              : hit
                ? hitLogLine(t, language, room, event as HitListEvent)
                : catLogLine(t, language, room, event as CatBurglarEvent),
        lens === undefined ? undefined : { seat: lens, team },
      )
  const seenDuel = duel && duelOf(seen, room)
  const seenSpy = spy && spyOf(seen, room)
  const seenHit = hit && hitOf(seen, room)
  const seenCat = cat && catOf(seen, room)
  // The TV's side panel goes in the folder, under its first tab, beside the view controls and the file;
  // the players' notes stay on its edge, and the hints' key goes on the View sheet with the switch.
  const folder: SideSlot | undefined = xray
    ? (game, seats) => (
        <ObserverFolder
          game={game}
          viewLabel={
            own ? t('observer.folder.viewOf', { name: own.name }) : t('observer.folder.view')
          }
          view={
            <ViewSheet
              seats={xray.seats}
              lens={lens}
              onLens={setLens}
              on={leadsOn}
              onToggle={setLeadsOn}
            >
              {leadsOn && <LeadsKey hunts={huntList} />}
            </ViewSheet>
          }
          file={<XrayFile xray={xray} secrets={secrets} only={own} />}
          stickers={seats}
        />
      )
    : undefined
  const board = seenDuel ? (
    <DuelTv room={room} duel={seenDuel} marks={marks} side={folder} />
  ) : seenSpy ? (
    <SpyTv room={room} spy={seenSpy} marks={marks} side={folder} />
  ) : seenHit ? (
    <HitTv room={room} hit={seenHit} marks={marks} side={folder} />
  ) : seenCat ? (
    <CatTv room={room} cat={seenCat} marks={marks} side={folder} />
  ) : undefined

  return (
    <div className="screen screen--tv screen--observer">
      <Masthead code={code} tilt={Boolean(board && xray)} watching={room.watching} />
      <ConnectionNotice connection={state.connection} />
      {board && xray ? (
        board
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
