import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "./Button";
import { useReturnFocus } from "./returnFocus";

export type DeleteImpact =
  | { kind: "organization"; name: string; contacts: number; deals: number }
  | { kind: "contact"; name: string; deals: number; activities_deleted: number; activities_kept: number }
  | { kind: "deal"; name: string; activities_deleted: number; activities_kept: number }
  | { kind: "activity"; name: string };

function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function list(parts: string[]) {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** What happens to the linked records, in plain words (R-DEL-1). */
export function deleteMessage(impact: DeleteImpact): string[] {
  switch (impact.kind) {
    case "organization": {
      const linked = [
        impact.contacts && count(impact.contacts, "contact"),
        impact.deals && count(impact.deals, "deal"),
      ].filter(Boolean) as string[];
      if (!linked.length) return ["It has no contacts or deals."];
      return [`Its ${list(linked)} will be kept, with no organization.`];
    }
    case "contact": {
      const lines = [];
      if (impact.deals) lines.push(`Their ${count(impact.deals, "deal")} will be kept, with no main contact.`);
      if (impact.activities_deleted)
        lines.push(
          `${count(impact.activities_deleted, "activity", "activities")} linked only to them will be deleted.`,
        );
      if (impact.activities_kept)
        lines.push(
          `${count(impact.activities_kept, "activity", "activities")} also linked to a deal will stay on that deal.`,
        );
      return lines.length ? lines : ["Nothing else is linked to them."];
    }
    case "deal": {
      const lines = [];
      if (impact.activities_deleted)
        lines.push(
          `${count(impact.activities_deleted, "activity", "activities")} linked only to this deal, stage changes included, will be deleted.`,
        );
      if (impact.activities_kept)
        lines.push(
          `${count(impact.activities_kept, "activity", "activities")} also linked to a contact will stay on that contact.`,
        );
      return lines.length ? lines : ["Nothing else is linked to it."];
    }
    case "activity":
      return ["This can't be undone."];
  }
}

/** A centred, modal confirmation with Cancel and a Raspberry Delete button. */
export function DeleteDialog({
  open,
  onOpenChange,
  impact,
  name,
  onConfirm,
  deleting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Undefined while the counts load. */
  impact: DeleteImpact | undefined;
  name: string;
  onConfirm: () => void;
  deleting?: boolean;
}) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content onCloseAutoFocus={returnFocus} className="dialog" role="alertdialog">
          <Dialog.Title>Delete {name}?</Dialog.Title>
          <Dialog.Description asChild>
            <div>
              {impact ? (
                deleteMessage(impact).map((line) => <p key={line}>{line}</p>)
              ) : (
                <p className="note">Checking linked records…</p>
              )}
            </div>
          </Dialog.Description>
          <div className="dialog-actions">
            <Dialog.Close asChild>
              <Button>Cancel</Button>
            </Dialog.Close>
            <Button variant="danger" onClick={onConfirm} disabled={!impact || deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
