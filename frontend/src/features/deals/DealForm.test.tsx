import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ToastProvider } from "../../components/Toast";
import { DealForm } from "./DealForm";

const organizations = [
  { id: 1, name: "Acme", website: null, industry: null, notes: null, contact_count: 1, open_deal_count: 0, open_value: 0 },
  { id: 2, name: "Globex", website: null, industry: null, notes: null, contact_count: 1, open_deal_count: 0, open_value: 0 },
];
const contacts = [
  { id: 10, first_name: "Ada", last_name: "Acme", name: "Ada Acme", status: "lead", organization: { id: 1, name: "Acme" } },
  { id: 20, first_name: "Gus", last_name: "Globex", name: "Gus Globex", status: "lead", organization: { id: 2, name: "Globex" } },
];

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = url.endsWith("/organizations") ? organizations : url.endsWith("/contacts") ? contacts : {};
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <DealForm open onOpenChange={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

test("choosing a stage fills in its probability, which can still be changed", async () => {
  const user = userEvent.setup();
  renderForm();
  const stage = screen.getByLabelText("Stage");
  const probability = screen.getByLabelText("Probability (%)");
  expect(probability).toHaveValue("5");
  await user.selectOptions(stage, "negotiation");
  expect(probability).toHaveValue("70");
  await user.clear(probability);
  await user.type(probability, "65");
  expect(probability).toHaveValue("65");
  await user.selectOptions(stage, "won");
  expect(probability).toHaveValue("100");
});

test("the main contact picker lists the organization's people, and changing the organization clears one from the old", async () => {
  const user = userEvent.setup();
  renderForm();
  const org = screen.getByLabelText("Organization");
  const contact = screen.getByLabelText(/Main contact/);
  await waitFor(() => expect(screen.getByRole("option", { name: "Acme" })).toBeInTheDocument());
  await user.selectOptions(org, "1");
  expect(screen.queryByRole("option", { name: "Gus Globex" })).not.toBeInTheDocument();
  await user.selectOptions(contact, "10");
  expect(contact).toHaveValue("10");
  await user.selectOptions(org, "2");
  expect(contact).toHaveValue("");
  expect(screen.getByText("Ada Acme isn't at that organization, so the main contact was cleared.")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Gus Globex" })).toBeInTheDocument();
});

test("errors show under their fields", async () => {
  const user = userEvent.setup();
  renderForm();
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Enter a name")).toBeInTheDocument();
  expect(screen.getByText("Choose an organization", { selector: ".field-error" })).toBeInTheDocument();
  expect(screen.getByText("Enter a close date")).toBeInTheDocument();
  expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
});
