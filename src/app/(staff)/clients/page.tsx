import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchBox } from "@/components/accounts/account-ui";
import { RegisterClientForm } from "@/components/accounts/register-client-form";
import { TableSkeleton } from "@/components/trips/trip-table";
import { ButtonLink, Card, PageHeader, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import { clientNames, listClients } from "@/data/accounts";
import { cn } from "@/lib/format";

export const metadata: Metadata = { title: "Clients" };

// Clients: every client company, a search box, and the "Register client" panel (?register=1).
export default function ClientsPage({ searchParams }: PageProps<"/clients">) {
  return (
    <Suspense fallback={<ClientsSkeleton />}>
      <ClientsContent searchParams={searchParams} />
    </Suspense>
  );
}

// Reads the search and panel state from the address, then loads the clients.
async function ClientsContent({ searchParams }: { searchParams: PageProps<"/clients">["searchParams"] }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const registering = params.register === "1";
  const [rows, names] = await Promise.all([listClients(q), registering ? clientNames() : Promise.resolve([])]);

  return (
    <>
      <PageHeader title="Clients" sub="Select a client to manage their personnel." actions={registering ? null : <ButtonLink href="/clients?register=1" variant="primary">Register client</ButtonLink>} />
      <div className="flex flex-wrap items-start gap-5">
        <Card className="flex min-w-0 flex-[999_1_600px] flex-col">
          <div className="border-b border-line px-4 py-3">
            <SearchBox action="/clients" label="Search clients or coordinators" placeholder="Search clients or coordinators" q={q} hidden={registering ? { register: "1" } : undefined} />
          </div>
          {rows.length ? (
            <TableWrap label="Clients">
              <thead>
                <tr>
                  <th scope="col" className={cn(th, "w-[28%]")}>Client</th>
                  <th scope="col" className={cn(th, "w-[26%]")}>Coordinator</th>
                  <th scope="col" className={cn(th, "w-[14%] text-right")}>Personnel</th>
                  <th scope="col" className={cn(th, "w-[14%] text-right")}>Travelling within 14 days</th>
                  <th scope="col" className={cn(th, "w-[18%] text-right")}>Document issues</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="group">
                    <th scope="row" className={rowTh}>
                      <Link href={`/clients/${c.id}`} className="text-ink no-underline hover:text-action hover:underline">
                        {c.name}
                      </Link>
                    </th>
                    <td className={td}>
                      <div className="flex flex-col">
                        <span className={cn(!c.coordinator && "text-muted")}>{c.coordinator ?? "Not given"}</span>
                        {c.phone ? <span className="text-xs text-muted">{c.phone}</span> : null}
                      </div>
                    </td>
                    <td className={cn(td, "text-right")}>{c.passengers}</td>
                    <td className={cn(td, "text-right")}>{c.travellingSoon}</td>
                    {/* Four or more issues stand out in bold red, as in the design. */}
                    <td className={cn(td, "text-right", c.documentIssues >= 4 && "font-bold text-bad")}>{c.documentIssues}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <p className="p-7 text-center text-muted">
              {q ? `No clients match “${q}”. Search by client or coordinator name.` : "No clients registered yet. Use Register client to add the first one."}
            </p>
          )}
        </Card>
        {registering ? <RegisterClientForm existing={names} /> : null}
      </div>
    </>
  );
}

// Placeholder while clients load.
function ClientsSkeleton() {
  return (
    <>
      <PageHeader title="Clients" />
      <Card>
        <TableSkeleton rows={6} label="Loading clients" />
      </Card>
    </>
  );
}
