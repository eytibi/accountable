import { useEffect } from "react";
import type { FieldValues, Path, UseFormReturn, UseFormSetError } from "react-hook-form";
import { ApiError, errorMessage } from "../api/client";

/** Show a 422's errors under their fields; anything else as a toast (R-GEN-3). */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  toastError: (message: string) => void,
  fields: readonly string[],
) {
  if (error instanceof ApiError && error.status === 422) {
    let shown = false;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (fields.includes(field)) {
        setError(field as Path<T>, { type: "server", message });
        shown = true;
      }
    }
    if (shown) return;
  }
  toastError(errorMessage(error));
}

/** Empty text becomes null for the API. */
export function orNull(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

export function idOrNull(value: string | undefined | null): number | null {
  return value ? Number(value) : null;
}

/**
 * A <select> can't show a value before its option exists. When a form opens
 * before its option list has loaded, set the value again once it arrives.
 */
export function useReapplyWhenLoaded<T extends FieldValues>(form: UseFormReturn<T>, names: Path<T>[], loaded: unknown) {
  const { getValues, setValue } = form;
  const key = names.join(",");
  useEffect(() => {
    if (!loaded) return;
    for (const name of key.split(",") as Path<T>[]) setValue(name, getValues(name));
  }, [loaded, key, getValues, setValue]);
}
