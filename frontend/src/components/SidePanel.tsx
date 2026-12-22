import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { FormEventHandler, ReactNode } from "react";
import { Button } from "./Button";
import { useReturnFocus } from "./returnFocus";

/** A form that slides in from the right, with a sticky Cancel and Save footer (spec 2.4). */
export function SidePanel({
  open,
  onOpenChange,
  title,
  description,
  children,
  onSubmit,
  saving,
  saveLabel = "Save",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  saving?: boolean;
  saveLabel?: string;
}) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content onCloseAutoFocus={returnFocus} className="sheet" asChild>
          <form onSubmit={onSubmit} noValidate>
            <div className="sheet-head">
              <div>
                <Dialog.Title asChild>
                  <h2>{title}</h2>
                </Dialog.Title>
                <Dialog.Description>{description}</Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="btn btn-ghost" aria-label="Close">
                  <X size={18} aria-hidden />
                </button>
              </Dialog.Close>
            </div>
            <div className="sheet-body">{children}</div>
            <div className="sheet-foot">
              <Dialog.Close asChild>
                <Button>Cancel</Button>
              </Dialog.Close>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : saveLabel}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
