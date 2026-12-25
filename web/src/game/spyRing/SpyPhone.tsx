import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Command } from '../../net/roomSocket'
import type { Choice, CollapseOption, Line, RoomView } from '../../protocol/generated'
import { Board, type ShiftControls } from '../Board'
import { GuideSheet } from '../Guide'
import { PlayerFolder } from '../PlayerFolder'
import { hasGuide } from '../guides'
import { direction } from '../motion'
import { Dossier } from '../shadowDuel/Dossier'
import { canShift, choice, collapsePicks, seatName } from '../shadowDuel/moves'
import { suspectName } from '../suspects'
import { SpyCaseLog, SpyOutcome, SpySides } from './parts'
import { readSpyMoves, spyChoice, type SpyGame, type SpyMoves } from './spy'
import { agencyName, spyPromptText, spyYourPromptText } from './text'

type Tab = 'catch' | 'interrogate' | 'shift' | 'collapse'

const TABS: readonly Tab[] = ['catch', 'interrogate', 'shift', 'collapse']

interface Acting {
  readonly t: 'act'
  readonly tab: Tab
  readonly target?: number
  readonly shift?: { readonly line: Line; readonly by: number }
  readonly option?: CollapseOption
  readonly chosen: ReadonlyMap<number, number>
}

type Mode = Acting | { readonly t: 'sent' }

function available(moves: SpyMoves, tab: Tab): boolean {
  switch (tab) {
    case 'catch':
    case 'interrogate':
      return moves.targets[tab] !== undefined
    case 'shift':
      return moves.shifts.length > 0
    case 'collapse':
      return moves.collapse !== undefined
  }
}

function startTab(tab: Tab, moves: SpyMoves): Acting {
  const options = tab === 'collapse' ? moves.collapse : undefined
  return {
    t: 'act',
    tab,
    option: options?.length === 1 ? options[0] : undefined,
    chosen: new Map(),
  }
}

/**
 * A new decision opens on Shift: Catch and Interrogate light the suspects around you, which would show
 * anyone glancing at the phone roughly where you stand. (Collapsing again has only the one tab.)
 */
function firstMode(moves: SpyMoves, tabs: readonly Tab[]): Mode {
  return startTab(tabs.includes('shift') ? 'shift' : tabs[0], moves)
}

interface Props {
  readonly room: RoomView
  readonly spy: SpyGame
  readonly send: (command: Command) => void
  /** Changes with every refused command, so the controls come back after a refusal. */
  readonly refusalId: number
  /** The room's own buttons (end game, play again, leave), under the game's. */
  readonly footer: ReactNode
}

/**
 * A phone during Spy Ring. On their turn players choose an action from tabs, see on their board what it
 * would touch, and confirm. Their identity, and their partners', appear only in the held-open file.
 */
export function SpyPhone({ room, spy, send, refusalId, footer }: Props) {
  const { t, i18n } = useTranslation()
  const { view, events } = spy
  const me = view.me
  const pending = view.pending
  const decisionId =
    me !== undefined && pending?.actor === me.seat && view.outcome === undefined
      ? pending.id
      : undefined
  const myTurn = decisionId !== undefined
  const moves = readSpyMoves(myTurn ? spy.legal : [])
  const tabs: readonly Tab[] = moves.stop ? ['collapse'] : TABS
  const key = `${pending?.id ?? '-'}:${refusalId}`
  const [intent, setIntent] = useState<{ key: string; mode: Mode }>({
    key,
    mode: firstMode(moves, tabs),
  })
  const [guide, setGuide] = useState(false)
  const over = view.outcome !== undefined
  const mode = intent.key === key ? intent.mode : firstMode(moves, tabs)
  const setMode = (next: Mode) => setIntent({ key, mode: next })
  const name = (id: number) => suspectName(id, i18n.language)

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

  let lit: ReadonlySet<number> | undefined
  let chosen: ReadonlySet<number> | undefined
  let onTile: ((id: number) => void) | undefined
  let shift: ShiftControls | undefined
  if (acting && open) {
    const tab = acting.tab
    if (tab === 'catch' || tab === 'interrogate') {
      lit = moves.targets[tab]
      chosen = acting.target === undefined ? undefined : new Set([acting.target])
      onTile = (id) => setMode({ ...acting, target: id })
    } else if (tab === 'shift') {
      shift = {
        can: (line, by) => canShift(moves, line, by),
        onShift: (line, by) => setMode({ ...acting, shift: { line, by } }),
        chosen: acting.shift,
      }
    } else if (acting.option) {
      const option = acting.option
      lit = new Set(option.lines.filter((line) => line.length > 1).flat())
      chosen = new Set(collapsePicks(option, acting.chosen).filter((id) => id !== undefined))
      onTile = (id) => {
        const line = option.lines.findIndex((l) => l.includes(id))
        setMode({ ...acting, chosen: new Map(acting.chosen).set(line, id) })
      }
    }
  }

  function controls(): ReactNode {
    if (mode.t === 'sent') {
      return (
        <p className="action-bar__status" role="status">
          {t('duel.sent')}
        </p>
      )
    }
    if (!open) return <p className="action-bar__status">{t('duel.chooseAction')}</p>
    const { tab } = mode
    switch (tab) {
      case 'catch':
      case 'interrogate':
        return mode.target === undefined ? (
          <p className="action-bar__status">{t(`spy.pickTarget.${tab}`)}</p>
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => act(spyChoice.target(tab, mode.target as number))}
          >
            {t(`spy.confirmTarget.${tab}`, { name: name(mode.target) })}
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
      case 'collapse': {
        const stop = moves.stop && (
          <button
            type="button"
            className="button button--quiet"
            onClick={() => act(choice.simple('stop_collapsing'))}
          >
            {t('duel.action.stop_collapsing')}
          </button>
        )
        const option = mode.option
        if (!option) {
          return (
            <>
              <p className="action-bar__status">{t('duel.collapseWayHint')}</p>
              {stop}
            </>
          )
        }
        const picks = collapsePicks(option, mode.chosen)
        const missing = picks.filter((id) => id === undefined).length
        return (
          <>
            <p className="action-bar__status">
              {missing > 0 ? t('duel.collapsePick', { count: missing }) : t('duel.collapseReady')}
            </p>
            <button
              type="button"
              className="button"
              disabled={missing > 0}
              onClick={() => act(choice.collapse(option, picks as number[]))}
            >
              {t(moves.stop ? 'duel.action.collapseAgain' : 'duel.action.collapse')}
            </button>
            {stop}
          </>
        )
      }
    }
  }

  const partners =
    me?.partners.map((p) => ({ name: seatName(room, p.seat), identity: p.identity })) ?? []

  return (
    <>
      <PlayerFolder
        className="spy-phone"
        reset={decisionId}
        over={over}
        turn={
          <>
            {view.outcome ? (
              <SpyOutcome room={room} view={view} />
            ) : (
              <div className="duel-phone__status">
                <p className="duel-phone__prompt" role="status">
                  {myTurn ? spyYourPromptText(t, view) : spyPromptText(t, room, view)}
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
                        onClick={() => setMode(startTab(tab, moves))}
                      >
                        {t(`spy.action.${tab}`)}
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
                    {open ? t(`spy.explain.${acting.tab}`) : t(`spy.unavailable.${acting.tab}`)}
                  </p>
                  {open && acting.tab === 'collapse' && !acting.option && (
                    <div className="actions__ways">
                      {(moves.collapse ?? []).map((o) => (
                        <button
                          key={o.direction}
                          type="button"
                          className="button button--quiet"
                          onClick={() => setMode({ ...acting, option: o })}
                        >
                          {t(`duel.collapseWay.${o.direction}`)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
            {me && view.outcome === undefined && (
              <Dossier
                role={
                  view.teamPlay
                    ? t('spy.youAreAgent', { agency: agencyName(t, me.side) })
                    : t('spy.youAreSpy')
                }
                identity={me.identity}
                partners={partners}
                city={
                  <Board
                    size="phone"
                    rows={view.board.rows}
                    cols={view.board.cols}
                    tiles={view.board.tiles}
                    mine={me.identity}
                  />
                }
              />
            )}
          </>
        }
        field={
          <>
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
          </>
        }
        game={
          <>
            <SpySides room={room} view={view} you={me?.seat} />
            <SpyCaseLog room={room} view={view} events={events} limit={4} publicOnly />
          </>
        }
        more={
          <>
            {me && (
              <details className="help-now">
                <summary>{t('duel.helpNow')}</summary>
                <dl>
                  {TABS.map((action) => (
                    <div key={action}>
                      <dt>{t(`spy.action.${action}`)}</dt>
                      <dd>{t(`spy.explain.${action}`)}</dd>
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
