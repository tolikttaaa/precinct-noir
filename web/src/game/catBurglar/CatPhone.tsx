import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Command } from '../../net/roomSocket'
import type { Choice, Line, PickOpt, RoomView } from '../../protocol/generated'
import { Board, type ShiftControls } from '../Board'
import { GuideSheet } from '../Guide'
import { PlayerFolder } from '../PlayerFolder'
import { hasGuide } from '../guides'
import { direction } from '../motion'
import { Dossier } from '../shadowDuel/Dossier'
import { canShift, choice } from '../shadowDuel/moves'
import { SuspectCard } from '../SuspectCard'
import { suspectName } from '../suspects'
import { catChoice, readCatMoves, type CatGame, type CatMoves } from './cat'
import { CatCaseLog, CatHaul, CatOutcome, CatSeats } from './parts'
import { catPromptText, catYourPromptText } from './text'

/** The actions a side has, in the order its tabs show them. */
type Tab = 'steal' | 'disguise' | 'accuse' | 'swear_in' | 'shift' | 'grab'

const ROLE_TABS = {
  thief: ['steal', 'disguise', 'shift'],
  chief: ['accuse', 'swear_in', 'shift'],
} as const satisfies Record<string, readonly Tab[]>

type PickAction = 'choose_identity' | 'choose_officer' | 'dismiss'

/** What the player is doing on this decision. */
type Mode =
  | {
      readonly t: 'act'
      readonly tab: Tab
      readonly target?: number
      readonly shift?: { readonly line: Line; readonly by: number }
    }
  | { readonly t: 'pick'; readonly opt: PickOpt; readonly id?: number }
  | { readonly t: 'sent' }

function available(moves: CatMoves, tab: Tab): boolean {
  switch (tab) {
    case 'steal':
    case 'accuse':
    case 'grab':
      return moves.target?.action === tab
    case 'disguise':
      return moves.disguise !== undefined
    case 'swear_in':
      return moves.simple.includes(tab)
    case 'shift':
      return moves.shifts.length > 0
  }
}

/**
 * Where a new decision starts: the cards to pick from, the free grab, or else Shift, whose arrows give nothing
 * away. Steal and Accuse light the suspects around you, which would show anyone glancing at the phone roughly
 * where you stand.
 */
function firstMode(moves: CatMoves, tabs: readonly Tab[]): Mode {
  if (moves.pick) return { t: 'pick', opt: moves.pick }
  return { t: 'act', tab: tabs.includes('shift') ? 'shift' : tabs[0] }
}

interface Props {
  readonly room: RoomView
  readonly cat: CatGame
  readonly send: (command: Command) => void
  /** Changes with every refused command, so the controls come back after a refusal. */
  readonly refusalId: number
  /** The room's own buttons (end game, play again, leave), under the game's. */
  readonly footer: ReactNode
}

/**
 * A phone during Cat Burglar. On their turn players choose an action from tabs, see on their board what it
 * would touch, and confirm. The Thief's identity and disguises, and the Chief's plainclothes officer, appear
 * only in the held-open file.
 */
export function CatPhone({ room, cat, send, refusalId, footer }: Props) {
  const { t, i18n } = useTranslation()
  const { view, events } = cat
  const me = view.me
  const pending = view.pending
  const decisionId =
    me !== undefined && pending?.actor === me.seat && view.outcome === undefined
      ? pending.id
      : undefined
  const myTurn = decisionId !== undefined
  const moves = readCatMoves(myTurn ? cat.legal : [])
  // The free grab is a decision of its own: no tabs, just the treasure to take.
  const tabs: readonly Tab[] =
    moves.target?.action === 'grab' ? ['grab'] : me ? ROLE_TABS[me.role] : []
  const key = `${pending?.id ?? '-'}:${refusalId}`
  const [intent, setIntent] = useState<{ key: string; mode: Mode }>({
    key,
    mode: firstMode(moves, tabs),
  })
  const [guide, setGuide] = useState(false)
  const [pickView, setPickView] = useState<'cards' | 'city'>('cards')
  const over = view.outcome !== undefined
  const mode = intent.key === key ? intent.mode : firstMode(moves, tabs)
  const setMode = (next: Mode) => setIntent({ key, mode: next })
  const name = (id: number) => suspectName(id, i18n.language)

  // Controls exist only on this player's own decision, so [decisionId] is set whenever this runs.
  const act = (c: Choice) => {
    send({ t: 'act', decisionId: decisionId as number, choice: c })
    setMode({ t: 'sent' })
  }

  if (guide) {
    return (
      <main className="room">
        <GuideSheet
          mode={room.mode}
          onClose={() => setGuide(false)}
          closeLabel={t('duel.backToGame')}
        />
      </main>
    )
  }

  const acting = myTurn && mode.t === 'act' ? mode : undefined
  const open = acting !== undefined && available(moves, acting.tab)
  const picking = myTurn && mode.t === 'pick' ? mode : undefined
  // A quick disguise picks from the Thief's own cards, like a decision of its own.
  const disguising =
    acting && open && acting.tab === 'disguise' && moves.disguise ? moves.disguise : undefined

  // What the board offers for the chosen action.
  let lit: ReadonlySet<number> | undefined
  let chosen: ReadonlySet<number> | undefined
  let onTile: ((id: number) => void) | undefined
  let shift: ShiftControls | undefined
  if (acting && open) {
    const tab = acting.tab
    if ((tab === 'steal' || tab === 'accuse' || tab === 'grab') && moves.target) {
      lit = moves.target.ids
      chosen = acting.target === undefined ? undefined : new Set([acting.target])
      onTile = (id) => setMode({ ...acting, target: id })
    } else if (tab === 'shift') {
      shift = {
        can: (line, by) => canShift(moves, line, by),
        onShift: (line, by) => setMode({ ...acting, shift: { line, by } }),
        chosen: acting.shift,
      }
    } else if (disguising) {
      lit = new Set(disguising.cards)
      chosen = acting.target === undefined ? undefined : new Set([acting.target])
      onTile = (id) => setMode({ ...acting, target: id })
    }
  } else if (picking) {
    lit = new Set(picking.opt.cards)
    chosen = picking.id === undefined ? undefined : new Set([picking.id])
    onTile = (id) => setMode({ ...picking, id })
  }

  function controls(): ReactNode {
    if (mode.t === 'sent') {
      return (
        <p className="action-bar__status" role="status">
          {t('duel.sent')}
        </p>
      )
    }
    if (mode.t === 'pick') {
      const { opt: pick, id } = mode
      if (id === undefined) return <p className="action-bar__status">{t('duel.pickHint')}</p>
      const action = pick.action as PickAction
      return (
        <button type="button" className="button" onClick={() => act(choice.pick(action, id))}>
          {t(`cat.pick.${action}`, { name: name(id) })}
        </button>
      )
    }
    if (!open) return <p className="action-bar__status">{t('duel.chooseAction')}</p>
    const { tab } = mode
    switch (tab) {
      case 'steal':
      case 'accuse':
      case 'grab':
        return mode.target === undefined ? (
          <p className="action-bar__status">{t(`cat.pickTarget.${tab}`)}</p>
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => act(catChoice.target(tab, mode.target as number))}
          >
            {t(`cat.confirmTarget.${tab}`, { name: name(mode.target) })}
          </button>
        )
      case 'disguise': {
        if (mode.target === undefined) {
          return <p className="action-bar__status">{t('cat.pickTarget.disguise')}</p>
        }
        const same = mode.target === me?.identity
        return (
          <button
            type="button"
            className="button"
            onClick={() => act(choice.pick('disguise', mode.target as number))}
          >
            {t(same ? 'cat.confirmTarget.stay' : 'cat.confirmTarget.disguise', {
              name: name(mode.target),
            })}
          </button>
        )
      }
      case 'swear_in':
        return (
          <button type="button" className="button" onClick={() => act(choice.simple(tab))}>
            {t('cat.action.swear_in')}
          </button>
        )
      case 'shift': {
        if (!mode.shift) return <p className="action-bar__status">{t('duel.shiftHint')}</p>
        const { line, by } = mode.shift
        return (
          <button type="button" className="button" onClick={() => act(choice.shift(line, by))}>
            {t(`duel.shiftLine.${line.axis}`, {
              n: line.index + 1,
              dir: t(`duel.dir.${direction(line, by)}`),
            })}
          </button>
        )
      }
    }
  }

  const board = (
    <Board
      size="phone"
      rows={view.board.rows}
      cols={view.board.cols}
      tiles={view.board.tiles}
      lit={lit}
      chosen={chosen}
      onTile={onTile}
      shift={shift}
    />
  )

  /** Cards to choose from: a decision's own, or the Thief's for a quick disguise. */
  function pickCards(cards: readonly number[], selected: number | undefined): ReactNode {
    return (
      <div className="pick" role="group" aria-label={t('duel.pickHint')}>
        {cards.map((id) => (
          <SuspectCard
            key={id}
            id={id}
            lit
            mine={disguising !== undefined && id === me?.identity}
            chosen={selected === id}
            onPick={() =>
              picking ? setMode({ ...picking, id }) : acting && setMode({ ...acting, target: id })
            }
          />
        ))}
      </div>
    )
  }

  /** The switch between the cards to choose from and where they are in the city. */
  function pickSwitch(): ReactNode {
    return (
      <fieldset className="segmented pick-view">
        <legend className="visually-hidden">{t('duel.pickOnBoard')}</legend>
        {(['cards', 'city'] as const).map((v) => (
          <label key={v} className="segmented__option">
            <input
              type="radio"
              name="pick-view"
              checked={pickView === v}
              onChange={() => setPickView(v)}
            />
            <span>{t(`duel.pickView.${v}`)}</span>
          </label>
        ))}
      </fieldset>
    )
  }

  const cards = picking
    ? pickCards(picking.opt.cards, picking.id)
    : disguising && acting
      ? pickCards(disguising.cards, acting.target)
      : undefined

  return (
    <>
      <PlayerFolder
        reset={decisionId}
        over={over}
        turn={
          <>
            {view.outcome ? (
              <CatOutcome room={room} view={view} outcome={view.outcome} events={events} />
            ) : (
              <div className="duel-phone__status">
                <p className="duel-phone__prompt" role="status">
                  {myTurn ? catYourPromptText(t, view) : catPromptText(t, room, view)}
                </p>
                {!me && <p className="hint">{t('duel.watching')}</p>}
              </div>
            )}
            {/* The actions come before the file, so a phone shows them on the first screen. */}
            {acting && (
              <section className="actions">
                {tabs.length > 1 && (
                  <div className="actions__tabs" role="tablist" aria-label={t('duel.actions')}>
                    {tabs.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        id={`action-${tab}`}
                        className="actions__tab"
                        aria-selected={tab === acting.tab}
                        aria-controls="action-panel"
                        data-off={!available(moves, tab) || undefined}
                        onClick={() => setMode({ t: 'act', tab })}
                      >
                        {t(`cat.action.${tab}`)}
                      </button>
                    ))}
                  </div>
                )}
                <div
                  className="actions__panel"
                  id="action-panel"
                  // With one action there are no tabs: a plain panel, not a tab's.
                  role={tabs.length > 1 ? 'tabpanel' : undefined}
                  aria-labelledby={tabs.length > 1 ? `action-${acting.tab}` : undefined}
                  data-off={!open || undefined}
                >
                  <p>
                    {open ? t(`cat.explain.${acting.tab}`) : t(`cat.unavailable.${acting.tab}`)}
                  </p>
                </div>
              </section>
            )}
            {me && view.outcome === undefined && (
              <Dossier
                role={t(`cat.youAre.${me.role}`)}
                identity={me.identity}
                hand={me.hand}
                identityLabel={me.role === 'chief' ? t('cat.file.officer') : undefined}
                handLabel={t(me.role === 'thief' ? 'cat.file.disguises' : 'cat.file.drawn')}
                city={
                  <Board
                    size="phone"
                    rows={view.board.rows}
                    cols={view.board.cols}
                    tiles={view.board.tiles}
                    mine={me.identity}
                    evidence={new Set(me.hand)}
                  />
                }
              />
            )}
            {cards && pickSwitch()}
          </>
        }
        field={<>{cards && pickView === 'cards' ? cards : board}</>}
        game={
          <>
            {/* The players as notes in their colours: the key to the names highlighted in the log. */}
            <CatSeats room={room} view={view} />
            <CatHaul room={room} view={view} />
            <CatCaseLog room={room} events={events} limit={4} publicOnly />
          </>
        }
        more={
          <>
            {me && (
              <details className="help-now">
                <summary>{t('duel.helpNow')}</summary>
                <dl>
                  {ROLE_TABS[me.role].map((action) => (
                    <div key={action}>
                      <dt>{t(`cat.action.${action}`)}</dt>
                      <dd>{t(`cat.explain.${action}`)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
            {hasGuide(room.mode) && (
              <button type="button" className="button button--quiet" onClick={() => setGuide(true)}>
                {t('duel.howToPlay')}
              </button>
            )}
            {view.outcome === undefined && <div className="duel-phone__room">{footer}</div>}
          </>
        }
      />
      <footer className="action-bar">
        {myTurn && <div className="duel-controls">{controls()}</div>}
        {view.outcome !== undefined && footer}
      </footer>
    </>
  )
}
