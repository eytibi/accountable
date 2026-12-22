import { errorMessage } from "../../api/client";
import { DeleteDialog } from "../../components/DeleteDialog";
import { useToast } from "../../components/Toast";
import { activityLabel } from "./ActivityIcon";
import { useDeleteActivity, type Activity } from "./api";

/** Deleting an activity asks first too (R-DEL-5). */
export function DeleteActivity({ target, onClose }: { target: Activity | null; onClose: () => void }) {
  const remove = useDeleteActivity();
  const toast = useToast();
  const name = target ? `this ${activityLabel(target.type).toLowerCase()}` : "";
  return (
    <DeleteDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      name={name}
      impact={target ? { kind: "activity", name } : undefined}
      deleting={remove.isPending}
      onConfirm={() =>
        target &&
        remove.mutate(target.id, {
          onSuccess: () => {
            toast.success("Activity deleted");
            onClose();
          },
          onError: (error) => toast.error(errorMessage(error)),
        })
      }
    />
  );
}
