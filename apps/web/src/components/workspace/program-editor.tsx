/**
 * The ladder editor for one Controller's Program. Every change goes through `change`, so it lands
 * in the Workspace document like any other edit: autosaved and undoable, but not yet Downloaded.
 */
import type {
  CoilKind,
  ComponentSnapshot,
  ContactKind,
  DownloadResult,
  Program,
  TimerType,
} from "@ladderlab/sim-engine";
import { Plus, Trash2, X } from "lucide-react";
import type * as React from "react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type DownloadNote,
  type DownloadNotes,
  notesOf,
  pointsAt,
} from "@/lib/workspace/download";
import {
  addBranch,
  addCounter,
  addRung,
  addTimer,
  asSeries,
  type Contact,
  type ElementPath,
  emptyProgram,
  insertContact,
  removeCounter,
  removeElement,
  removeRung,
  removeTimer,
  type Series,
  setCoil,
  setContact,
  setCounter,
  setTimer,
} from "@/lib/workspace/program";

type Change = (change: (program: Program) => Program) => void;

/** What the running Controller reports about its Timers and Counters, by Address. */
export interface LiveBlocks {
  timers: Readonly<Record<string, { elapsedMs: number }>>;
  counters: Readonly<Record<string, { count: number }>>;
}

export function liveBlocksOf(
  snapshot: ComponentSnapshot | undefined,
): LiveBlocks | undefined {
  return snapshot?.model === "controller" ? snapshot : undefined;
}

const inputAddresses = Array.from({ length: 8 }, (_, i) => `%I0.${i}`);
const outputAddresses = Array.from({ length: 4 }, (_, i) => `%Q0.${i}`);
const memoryAddresses = Array.from({ length: 8 }, (_, i) => `%M${i}`);

const contactKinds: { kind: ContactKind; symbol: string; name: string }[] = [
  { kind: "normally-open", symbol: "-| |-", name: "normally open" },
  { kind: "normally-closed", symbol: "-|/|-", name: "normally closed" },
  { kind: "rising-edge", symbol: "-|P|-", name: "rising edge" },
];

const coilKinds: {
  kind: CoilKind | undefined;
  symbol: string;
  name: string;
}[] = [
  { kind: undefined, symbol: "-( )-", name: "Coil" },
  { kind: "set", symbol: "-(S)-", name: "Set Coil" },
  { kind: "reset", symbol: "-(R)-", name: "Reset Coil" },
];

const timerTypes: { type: TimerType; label: string }[] = [
  { type: "on-delay", label: "on-delay" },
  { type: "off-delay", label: "off-delay" },
];

const smallButton =
  "nodrag inline-grid size-6 cursor-pointer place-items-center rounded-[6px] border border-card-edge bg-card-top text-ink-muted hover:text-graphite focus-visible:outline-2 focus-visible:outline-focus [&_svg]:size-3.5";

const select =
  "nodrag cursor-pointer rounded-[6px] border border-card-edge bg-card-top px-1 py-0.5 font-mono text-[12px] text-graphite";

const cell = (flagged: boolean) =>
  `flex flex-none items-center gap-1 rounded-[8px] border bg-card-top px-1.5 py-1 ${flagged ? "border-stop-red" : "border-card-edge"}`;

const noteTone: Record<DownloadNote["tone"], string> = {
  error: "border-stop-red/40 bg-stop-red/8 text-stop-red",
  warning: "border-amber-lo bg-chip-amber text-amber-ink",
};

const hasError = (notes: readonly DownloadNote[]) =>
  notes.some((n) => n.tone === "error");

/** A field that changes the Program on Enter or leaving it, not on every key; `parse` returning undefined puts the old value back. */
function CommitField<T extends string | number>({
  label,
  value,
  parse,
  suggestions,
  className,
  onChange,
}: {
  label: string;
  value: T;
  parse: (text: string) => T | undefined;
  suggestions?: readonly string[];
  className: string;
  onChange: (value: T) => void;
}) {
  const listId = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = parse(draft);
    if (parsed !== undefined && parsed !== value) onChange(parsed);
    else setDraft(String(value));
  };
  return (
    <>
      <input
        aria-label={label}
        list={suggestions && listId}
        value={draft}
        spellCheck={false}
        inputMode={typeof value === "number" ? "numeric" : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") setDraft(String(value));
        }}
        className={`nodrag rounded-lcd border border-card-edge bg-chip-green px-1.5 py-0.5 font-mono text-[12px] [&::-webkit-calendar-picker-indicator]:hidden ${className}`}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
    </>
  );
}

function parseAddress(text: string): string | undefined {
  const address = text.trim();
  return address === "" ? undefined : address;
}

function parsePositiveInteger(text: string): number | undefined {
  const value = Number(text.trim());
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function AddressField(props: {
  label: string;
  value: string;
  addresses: readonly string[];
  onChange: (address: string) => void;
}) {
  return (
    <CommitField
      label={props.label}
      value={props.value}
      parse={parseAddress}
      suggestions={props.addresses}
      className="w-20"
      onChange={props.onChange}
    />
  );
}

function ContactCell({
  contact,
  rung,
  path,
  change,
  addresses,
  flagged,
}: {
  contact: Contact;
  rung: number;
  path: ElementPath;
  change: Change;
  addresses: readonly string[];
  flagged: boolean;
}) {
  const name = `Rung ${rung + 1} Contact ${contact.address}`;
  return (
    <div className={cell(flagged)}>
      <select
        aria-label={`${name} kind`}
        title={`${contactKinds.find((k) => k.kind === contact.contact)?.name}: change the kind`}
        className={select}
        value={contact.contact}
        onChange={(event) =>
          change((p) =>
            setContact(p, rung, path, {
              contact: event.target.value as ContactKind,
            }),
          )
        }
      >
        {contactKinds.map(({ kind, symbol, name }) => (
          <option key={kind} value={kind} aria-label={name}>
            {symbol}
          </option>
        ))}
      </select>
      <AddressField
        label={`${name} Address`}
        value={contact.address}
        addresses={addresses}
        onChange={(address) =>
          change((p) => setContact(p, rung, path, { address }))
        }
      />
      <button
        type="button"
        aria-label={`${name}: add a Contact after it`}
        title="Add a Contact in series"
        className={smallButton}
        onClick={() => change((p) => insertContact(p, rung, path))}
      >
        <Plus aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`${name}: add a parallel branch`}
        title="Add a parallel branch"
        className={`${smallButton} font-mono text-[11px]`}
        onClick={() => change((p) => addBranch(p, rung, path))}
      >
        ||
      </button>
      <button
        type="button"
        aria-label={`${name}: remove`}
        title="Remove this Contact"
        className={smallButton}
        onClick={() => change((p) => removeElement(p, rung, path))}
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}

function SeriesView({
  series,
  rung,
  path,
  change,
  addresses,
  notes,
}: {
  series: Series;
  rung: number;
  path: ElementPath;
  change: Change;
  addresses: readonly string[];
  notes: readonly DownloadNote[];
}) {
  return (
    <div className="flex flex-none items-center gap-1.5">
      {series.conditions.map((element, i) => {
        const at = [...path, i];
        if (element.type === "contact") {
          return (
            <ContactCell
              key={at.join(".")}
              contact={element}
              rung={rung}
              path={at}
              change={change}
              addresses={addresses}
              flagged={notes.some(
                (n) => n.tone === "error" && pointsAt(n.path, rung, at),
              )}
            />
          );
        }
        return (
          <div
            key={at.join(".")}
            className="flex flex-none flex-col gap-1.5 border-graphite/50 border-x-2 px-1.5 py-1"
          >
            {element.conditions.map((branch, b) => (
              <SeriesView
                key={[...at, b].join(".")}
                series={branch}
                rung={rung}
                path={[...at, b]}
                change={change}
                addresses={addresses}
                notes={notes}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Notes({ notes }: { notes: readonly DownloadNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {notes.map((note) => (
        <li
          key={`${note.path.join(".")}:${note.message}`}
          className={`rounded-[6px] border px-2 py-1 text-[12px] ${noteTone[note.tone]}`}
        >
          {note.tone === "error" ? "Error: " : "Note: "}
          {note.message}
        </li>
      ))}
    </ul>
  );
}

function LiveValue({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <output
      aria-label={label}
      className="rounded-lcd border border-card-edge bg-chip-green px-1.5 py-0.5 font-mono text-[12px] tabular-nums"
    >
      {children}
    </output>
  );
}

function BlockSection({
  title,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  addLabel: string;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <h3 className="m-0 font-semibold text-[13px] text-graphite">{title}</h3>
        <span className="flex-1" />
        <Button className="min-h-8 px-3 text-[13px]" onClick={onAdd}>
          {addLabel}
        </Button>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">{children}</ul>
    </section>
  );
}

function Timers({
  program,
  change,
  notes,
  live,
}: {
  program: Program;
  change: Change;
  notes: DownloadNotes;
  live: LiveBlocks | undefined;
}) {
  return (
    <BlockSection
      title="Timers"
      addLabel="Add Timer"
      onAdd={() => change(addTimer)}
    >
      {program.timers?.map((timer, index) => {
        const timerNotes = notes.byTimer.get(index) ?? [];
        const name = `Timer ${timer.address}`;
        const elapsedMs = live?.timers[timer.address]?.elapsedMs;
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: declarations are edited by position, and their Address can change
            key={index}
            aria-label={name}
            className="flex flex-col gap-1"
          >
            <div className={`${cell(hasError(timerNotes))} flex-wrap`}>
              <AddressField
                label={`${name} Address`}
                value={timer.address}
                addresses={[]}
                onChange={(address) =>
                  change((p) => setTimer(p, index, { address }))
                }
              />
              <select
                aria-label={`${name} type`}
                className={select}
                value={timer.type}
                onChange={(event) =>
                  change((p) =>
                    setTimer(p, index, {
                      type: event.target.value as TimerType,
                    }),
                  )
                }
              >
                {timerTypes.map(({ type, label }) => (
                  <option key={type} value={type}>
                    {label}
                  </option>
                ))}
              </select>
              <CommitField
                label={`${name} preset in ms`}
                value={timer.presetMs}
                parse={parsePositiveInteger}
                className="w-16 text-right"
                onChange={(presetMs) =>
                  change((p) => setTimer(p, index, { presetMs }))
                }
              />
              <span className="text-[12px] text-ink-muted">ms</span>
              <span className="flex-1" />
              {elapsedMs !== undefined && (
                <>
                  <span className="text-[12px] text-ink-muted">elapsed</span>
                  <LiveValue label={`${name} elapsed`}>
                    {(elapsedMs / 1000).toFixed(2)} s
                  </LiveValue>
                </>
              )}
              <button
                type="button"
                aria-label={`Remove ${name}`}
                title="Remove this Timer"
                className={smallButton}
                onClick={() => change((p) => removeTimer(p, index))}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <Notes notes={timerNotes} />
          </li>
        );
      })}
    </BlockSection>
  );
}

function Counters({
  program,
  change,
  notes,
  live,
}: {
  program: Program;
  change: Change;
  notes: DownloadNotes;
  live: LiveBlocks | undefined;
}) {
  return (
    <BlockSection
      title="Counters"
      addLabel="Add Counter"
      onAdd={() => change(addCounter)}
    >
      {program.counters?.map((counter, index) => {
        const counterNotes = notes.byCounter.get(index) ?? [];
        const name = `Counter ${counter.address}`;
        const count = live?.counters[counter.address]?.count;
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: declarations are edited by position, and their Address can change
            key={index}
            aria-label={name}
            className="flex flex-col gap-1"
          >
            <div className={`${cell(hasError(counterNotes))} flex-wrap`}>
              <AddressField
                label={`${name} Address`}
                value={counter.address}
                addresses={[]}
                onChange={(address) =>
                  change((p) => setCounter(p, index, { address }))
                }
              />
              <span className="text-[12px] text-ink-muted">up, preset</span>
              <CommitField
                label={`${name} preset`}
                value={counter.presetCount}
                parse={parsePositiveInteger}
                className="w-12 text-right"
                onChange={(presetCount) =>
                  change((p) => setCounter(p, index, { presetCount }))
                }
              />
              <span className="flex-1" />
              {count !== undefined && (
                <>
                  <span className="text-[12px] text-ink-muted">count</span>
                  <LiveValue label={`${name} count`}>{count}</LiveValue>
                </>
              )}
              <button
                type="button"
                aria-label={`Remove ${name}`}
                title="Remove this Counter"
                className={smallButton}
                onClick={() => change((p) => removeCounter(p, index))}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <Notes notes={counterNotes} />
          </li>
        );
      })}
    </BlockSection>
  );
}

/** Declarations can be typed onto any Address, including one already suggested. */
const unique = (addresses: string[]) => [...new Set(addresses)];

const noNotes: DownloadNotes = {
  byRung: new Map(),
  byTimer: new Map(),
  byCounter: new Map(),
  general: [],
};

/** Edits the selected Controller's Program and Downloads it; Download notes sit beside what they point at. */
export function ProgramEditor({
  controllerId,
  program = emptyProgram(),
  changed,
  result,
  live,
  onChange,
  onDownload,
}: {
  controllerId: string;
  program: Program | undefined;
  changed: boolean;
  result: DownloadResult | undefined;
  live: LiveBlocks | undefined;
  onChange: Change;
  onDownload: () => void;
}): React.ReactNode {
  const notes = result ? notesOf(result) : noNotes;
  const timers = program.timers?.map((t) => t.address) ?? [];
  const counters = program.counters?.map((c) => c.address) ?? [];
  const contactAddresses = unique([
    ...inputAddresses,
    ...outputAddresses,
    ...memoryAddresses,
    ...timers.map((t) => `${t}.Q`),
    ...counters.map((c) => `${c}.Q`),
  ]);
  const coilAddresses = unique([
    ...outputAddresses,
    ...memoryAddresses,
    ...timers,
    ...counters.flatMap((c) => [c, `${c}.R`]),
  ]);
  return (
    <section
      aria-label={`${controllerId} Program`}
      className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-panel border border-panel-edge bg-linear-to-b from-panel-top to-panel-bottom p-4 shadow-panel"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 font-semibold text-[16px] text-graphite">
          {controllerId} Program
        </h2>
        {changed && (
          <span className="rounded-[6px] border border-amber-lo bg-chip-amber px-1.5 py-0.5 text-[11px] text-amber-ink">
            Changed, not Downloaded
          </span>
        )}
        <span className="flex-1" />
        <Button variant="attention" onClick={onDownload}>
          Download
        </Button>
      </div>
      {result && !result.ok && (
        <p className="m-0 text-[13px] text-stop-red">
          The Program was not Downloaded. The previous Program keeps running.
        </p>
      )}
      <Notes notes={notes.general} />
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {program.rungs.map((rung, index) => {
          const rungNotes = notes.byRung.get(index) ?? [];
          const series = asSeries(rung.condition);
          const coilFlagged = rungNotes.some(
            (n) => n.tone === "error" && pointsAt(n.path, index, "coil"),
          );
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: Rungs have no id; their position is their identity
              key={index}
              aria-label={`Rung ${index + 1}`}
              className="flex flex-col gap-1.5 rounded-[10px] border border-card-edge bg-card-bottom p-2"
            >
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="w-6 font-mono text-[11px] text-ink-label">
                  {index + 1}
                </span>
                {series.conditions.length === 0 ? (
                  <button
                    type="button"
                    className="cursor-pointer text-[12px] text-ink-muted underline"
                    onClick={() => onChange((p) => insertContact(p, index, []))}
                  >
                    Add a Contact
                  </button>
                ) : (
                  <SeriesView
                    series={series}
                    rung={index}
                    path={[]}
                    change={onChange}
                    addresses={contactAddresses}
                    notes={rungNotes}
                  />
                )}
                <span className="h-px min-w-4 flex-1 bg-graphite/40" />
                <span className={cell(coilFlagged)}>
                  <select
                    aria-label={`Rung ${index + 1} Coil kind`}
                    title={`${coilKinds.find((k) => k.kind === rung.coil.kind)?.name}: change the kind`}
                    className={select}
                    value={rung.coil.kind ?? ""}
                    onChange={(event) => {
                      const kind = event.target.value as CoilKind | "";
                      onChange((p) =>
                        setCoil(p, index, {
                          kind: kind === "" ? undefined : kind,
                        }),
                      );
                    }}
                  >
                    {coilKinds.map(({ kind, symbol, name }) => (
                      <option key={name} value={kind ?? ""} aria-label={name}>
                        {symbol}
                      </option>
                    ))}
                  </select>
                  <AddressField
                    label={`Rung ${index + 1} Coil Address`}
                    value={rung.coil.address}
                    addresses={coilAddresses}
                    onChange={(address) =>
                      onChange((p) => setCoil(p, index, { address }))
                    }
                  />
                </span>
                <button
                  type="button"
                  aria-label={`Remove Rung ${index + 1}`}
                  title="Remove this Rung"
                  className={smallButton}
                  onClick={() => onChange((p) => removeRung(p, index))}
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <Notes notes={rungNotes} />
            </li>
          );
        })}
      </ol>
      <Button onClick={() => onChange(addRung)}>Add Rung</Button>
      <Timers program={program} change={onChange} notes={notes} live={live} />
      <Counters program={program} change={onChange} notes={notes} live={live} />
    </section>
  );
}
