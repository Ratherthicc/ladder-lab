/**
 * The ladder editor for one Controller's Program. Every change goes through `change`, so it lands
 * in the Workspace document like any other edit: autosaved and undoable, but not yet Downloaded.
 */
import type {
  ContactKind,
  DownloadResult,
  Program,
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
  addRung,
  asSeries,
  type Contact,
  type ElementPath,
  emptyProgram,
  insertContact,
  removeElement,
  removeRung,
  type Series,
  setCoilAddress,
  setContact,
} from "@/lib/workspace/program";

type Change = (change: (program: Program) => Program) => void;

const inputAddresses = Array.from({ length: 8 }, (_, i) => `%I0.${i}`);
const outputAddresses = Array.from({ length: 4 }, (_, i) => `%Q0.${i}`);
const memoryAddresses = Array.from({ length: 8 }, (_, i) => `%M${i}`);

const smallButton =
  "nodrag inline-grid size-6 cursor-pointer place-items-center rounded-[6px] border border-card-edge bg-card-top text-ink-muted hover:text-graphite focus-visible:outline-2 focus-visible:outline-focus [&_svg]:size-3.5";

const noteTone: Record<DownloadNote["tone"], string> = {
  error: "border-stop-red/40 bg-stop-red/8 text-stop-red",
  warning: "border-amber-lo bg-chip-amber text-amber-ink",
};

/** A typed Address with the usual ones suggested; it changes the Program on Enter or leaving the field, not on every key. */
function AddressField({
  label,
  value,
  addresses,
  onChange,
}: {
  label: string;
  value: string;
  addresses: readonly string[];
  onChange: (address: string) => void;
}) {
  const listId = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    const address = draft.trim();
    if (address !== "" && address !== value) onChange(address);
    else setDraft(value);
  };
  return (
    <>
      <input
        aria-label={label}
        list={listId}
        value={draft}
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") setDraft(value);
        }}
        className="nodrag w-20 rounded-lcd border border-card-edge bg-chip-green px-1.5 py-0.5 font-mono text-[12px] [&::-webkit-calendar-picker-indicator]:hidden"
      />
      <datalist id={listId}>
        {addresses.map((address) => (
          <option key={address} value={address} />
        ))}
      </datalist>
    </>
  );
}

function ContactCell({
  contact,
  rung,
  path,
  change,
  flagged,
}: {
  contact: Contact;
  rung: number;
  path: ElementPath;
  change: Change;
  flagged: boolean;
}) {
  const name = `Rung ${rung + 1} Contact ${contact.address}`;
  const kind: ContactKind =
    contact.contact === "normally-closed" ? "normally-open" : "normally-closed";
  return (
    <div
      className={`flex flex-none items-center gap-1 rounded-[8px] border bg-card-top px-1.5 py-1 ${flagged ? "border-stop-red" : "border-card-edge"}`}
    >
      <button
        type="button"
        aria-label={`${name}: ${contact.contact === "normally-closed" ? "normally closed" : "normally open"}, switch kind`}
        title="Switch between normally open and normally closed"
        className="cursor-pointer font-mono text-[13px] text-graphite"
        onClick={() =>
          change((p) => setContact(p, rung, path, { contact: kind }))
        }
      >
        {contact.contact === "normally-closed" ? "-|/|-" : "-| |-"}
      </button>
      <AddressField
        label={`${name} Address`}
        value={contact.address}
        addresses={[...inputAddresses, ...outputAddresses, ...memoryAddresses]}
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
  notes,
}: {
  series: Series;
  rung: number;
  path: ElementPath;
  change: Change;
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

const noNotes: DownloadNotes = { byRung: new Map(), general: [] };

/** Edits the selected Controller's Program and Downloads it; Download notes sit beside their Rung. */
export function ProgramEditor({
  controllerId,
  program = emptyProgram(),
  changed,
  result,
  onChange,
  onDownload,
}: {
  controllerId: string;
  program: Program | undefined;
  changed: boolean;
  result: DownloadResult | undefined;
  onChange: Change;
  onDownload: () => void;
}): React.ReactNode {
  const notes = result ? notesOf(result) : noNotes;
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
                    notes={rungNotes}
                  />
                )}
                <span className="h-px min-w-4 flex-1 bg-graphite/40" />
                <span
                  className={`flex flex-none items-center gap-1 rounded-[8px] border bg-card-top px-1.5 py-1 ${coilFlagged ? "border-stop-red" : "border-card-edge"}`}
                >
                  <span className="font-mono text-[13px]">-( )-</span>
                  <AddressField
                    label={`Rung ${index + 1} Coil Address`}
                    value={rung.coil.address}
                    addresses={[...outputAddresses, ...memoryAddresses]}
                    onChange={(address) =>
                      onChange((p) => setCoilAddress(p, index, address))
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
    </section>
  );
}
