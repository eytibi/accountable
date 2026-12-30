import { errorMessage, type Ref } from "../../api/client";
import { DeleteDialog } from "../../components/DeleteDialog";
import { useToast } from "../../components/Toast";
import { useContactDeleteImpact, useDeleteContact } from "./api";

/** The delete dialog for a contact, with its counts (R-DEL-1, R-DEL-3). */
export function DeleteContact({
  target,
  onClose,
  onDeleted,
}: {
  target: Ref | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteContact();
  const toast = useToast();
  // Stop asking for the counts once Delete is pressed: the record is about to go.
  const impact = useContactDeleteImpact(target?.id ?? null, !remove.isPending && !remove.isSuccess);
  return (
    <DeleteDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      name={target?.name ?? ""}
      impact={impact.data && { kind: "contact", ...impact.data }}
      deleting={remove.isPending}
      onConfirm={() =>
        target &&
        remove.mutate(target.id, {
          onSuccess: () => {
            remove.reset();
            toast.success("Contact deleted");
            onClose();
            onDeleted?.();
          },
          onError: (error) => toast.error(errorMessage(error)),
        })
      }
    />
  );
}
