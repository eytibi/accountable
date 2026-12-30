import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { vi } from "vitest";
import { routes } from "./app/routes";
import { ToastProvider } from "./components/Toast";
import type { Activity } from "./features/activities/api";
import type { Contact } from "./features/contacts/api";
import type { Deal } from "./features/deals/api";
import type { OrganizationRow } from "./features/organizations/api";

const TIMESTAMPS = { created_at: "2026-12-01T09:00:00", updated_at: "2026-12-01T09:00:00" };

export function makeOrganization(fields: Partial<OrganizationRow> = {}): OrganizationRow {
  return {
    id: 1,
    name: "Acme",
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
    ...TIMESTAMPS,
    ...fields,
  };
}

export function makeContact(fields: Partial<Contact> = {}): Contact {
  return {
    id: 10,
    first_name: "Ada",
    last_name: "Lovelace",
    name: "Ada Lovelace",
    email: null,
    phone: null,
    job_title: null,
    status: "lead",
    organization: null,
    ...TIMESTAMPS,
    ...fields,
  };
}

export function makeDeal(fields: Partial<Deal> = {}): Deal {
  return {
    id: 100,
    name: "Renewal",
    organization: null,
    main_contact: null,
    stage: "new",
    value: 1000,
    probability: 5,
    expected_revenue: 50,
    close_date: "2099-01-20",
    late: false,
    open: true,
    furthest_stage: "new",
    position: 1000,
    ...TIMESTAMPS,
    ...fields,
  };
}

export function makeActivity(fields: Partial<Activity> = {}): Activity {
  return {
    id: 1000,
    type: "call",
    system: false,
    description: "Intro call",
    occurred_at: "2026-12-10T09:00:00",
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    from_stage: null,
    to_stage: null,
    contact: null,
    deal: null,
    ...TIMESTAMPS,
    ...fields,
  };
}

export interface ApiRequest {
  method: string;
  path: string;
  body: unknown;
}

/** A JSON body, or a function that makes the response from the request. */
export type ApiReply = object | ((request: ApiRequest) => Response);

/**
 * Stands in for the backend. `replies` is keyed by method and path, such as
 * "GET /deals"; anything else is a 404. Returns the requests made, in order.
 */
export function stubApi(replies: Record<string, ApiReply>): ApiRequest[] {
  const requests: ApiRequest[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const request: ApiRequest = {
      method: init.method ?? "GET",
      path: url.replace(/^\/api/, ""),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    requests.push(request);
    const reply = replies[`${request.method} ${request.path}`];
    if (reply === undefined) return Response.json({ detail: "Not found" }, { status: 404 });
    return typeof reply === "function" ? reply(request) : Response.json(reply);
  });
  return requests;
}

/** The whole app, opened at `path`, talking to whatever `stubApi` set up. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router };
}
