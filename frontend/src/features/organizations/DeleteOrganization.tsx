import { errorMessage, type Ref } from "../../api/client";
import { DeleteDialog } from "../../components/DeleteDialog";
import { useToast } from "../../components/Toast";
import { useDeleteOrganization, useOrganizationDeleteImpact } from "./api";

/** The delete dialog for an organization, with its counts (R-DEL-1, R-DEL-2). */
export function DeleteOrganization({
  target,
  onClose,
  onDeleted,
}: {
  target: Ref | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteOrganization();
  const toast = useToast();
  // Stop asking for the counts once Delete is pressed: the record is about to go.
  const impact = useOrganizationDeleteImpact(target?.id ?? null, !remove.isPending && !remove.isSuccess);
  return (
    <DeleteDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      name={target?.name ?? ""}
      impact={impact.data && { kind: "organization", ...impact.data }}
      deleting={remove.isPending}
      onConfirm={() =>
        target &&
        remove.mutate(target.id, {
          onSuccess: () => {
            remove.reset();
            toast.success("Organization deleted");
            onClose();
            onDeleted?.();
          },
          onError: (error) => toast.error(errorMessage(error)),
        })
      }
    />
  );
}
