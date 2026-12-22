import { useParams } from "react-router";

/** The numeric id in a record page's URL, or null when it isn't one. */
export function useRecordId(): number | null {
  const { id } = useParams();
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}
