import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { DeleteDialog, deleteMessage, type DeleteImpact } from "./DeleteDialog";

test("organization: counts of contacts and deals kept", () => {
  expect(deleteMessage({ kind: "organization", name: "Northwind Traders", contacts: 4, deals: 3 })).toEqual([
    "Its 4 contacts and 3 deals will be kept, with no organization.",
  ]);
  expect(deleteMessage({ kind: "organization", name: "X", contacts: 1, deals: 0 })).toEqual([
    "Its 1 contact will be kept, with no organization.",
  ]);
  expect(deleteMessage({ kind: "organization", name: "X", contacts: 0, deals: 0 })).toEqual([
    "It has no contacts or deals.",
  ]);
});

test("contact: deals kept, contact-only activities deleted, shared ones kept", () => {
  expect(
    deleteMessage({ kind: "contact", name: "Priya Raman", deals: 2, activities_deleted: 3, activities_kept: 1 }),
  ).toEqual([
    "Their 2 deals will be kept, with no main contact.",
    "3 activities linked only to them will be deleted.",
    "1 activity also linked to a deal will stay on that deal.",
  ]);
});

test("deal: deal-only activities deleted with stage changes, shared ones kept", () => {
  expect(deleteMessage({ kind: "deal", name: "POS upgrade", activities_deleted: 1, activities_kept: 2 })).toEqual([
    "1 activity linked only to this deal, stage changes included, will be deleted.",
    "2 activities also linked to a contact will stay on that contact.",
  ]);
});

test("the dialog names the record, shows the counts and keeps focus inside", async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  const impact: DeleteImpact = { kind: "organization", name: "Northwind Traders", contacts: 4, deals: 3 };
  render(
    <>
      <button>Outside</button>
      <DeleteDialog open onOpenChange={() => {}} impact={impact} name="Northwind Traders" onConfirm={onConfirm} />
    </>,
  );
  const dialog = screen.getByRole("alertdialog", { name: "Delete Northwind Traders?" });
  expect(dialog).toHaveTextContent("Its 4 contacts and 3 deals will be kept, with no organization.");
  const cancel = screen.getByRole("button", { name: "Cancel" });
  const del = screen.getByRole("button", { name: "Delete" });
  for (let i = 0; i < 5; i++) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  expect([cancel, del]).toContain(document.activeElement);
  await user.click(del);
  expect(onConfirm).toHaveBeenCalledOnce();
});

test("Delete waits for the counts", () => {
  render(<DeleteDialog open onOpenChange={() => {}} impact={undefined} name="Acme" onConfirm={() => {}} />);
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});
