import { errorMessage, type Ref } from "../../api/client";
import { DeleteDialog } from "../../components/DeleteDialog";
import { useToast } from "../../components/Toast";
import { useDealDeleteImpact, useDeleteDeal } from "./api";

/** The delete dialog for a deal, with its counts (R-DEL-1, R-DEL-4). */
export function DeleteDeal({
  target,
  onClose,
  onDeleted,
}: {
  target: Ref | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteDeal();
  const toast = useToast();
  // Stop asking for the counts once Delete is pressed: the record is about to go.
  const impact = useDealDeleteImpact(target?.id ?? null, !remove.isPending && !remove.isSuccess);
  return (
    <DeleteDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      name={target?.name ?? ""}
      impact={impact.data && { kind: "deal", ...impact.data }}
      deleting={remove.isPending}
      onConfirm={() =>
        target &&
        remove.mutate(target.id, {
          onSuccess: () => {
            remove.reset();
            toast.success("Deal deleted");
            onClose();
            onDeleted?.();
          },
          onError: (error) => toast.error(errorMessage(error)),
        })
      }
    />
  );
}
