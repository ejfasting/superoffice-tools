import type { ReactElement } from "react";
import { Note } from "../components/Status";
import type { ExtraTable } from "../../shared/explorer/explorerData";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

/**
 * An extra table's fields with their types and descriptions.
 * @param props - The table.
 * @returns The details page.
 */
export function ExtraTableDetails({ table }: { readonly table: ExtraTable }): ReactElement {
  return (
    <main className="page">
      <PageHeader icon="database" kind="Extra table" title={table.name} />

      <section aria-labelledby="fields-heading">
        <h2 id="fields-heading">
          Fields <span className="badge">{table.fields.length}</span>
        </h2>
        {table.fields.length === 0 ? (
          <Note>This table has no fields.</Note>
        ) : (
          <DataTable
            rows={table.fields}
            rowKey={(field) => field.name}
            columns={[
              { header: "Name", className: "mono", cell: (field) => field.name },
              {
                header: "Type",
                title: (field) =>
                  field.type.code === undefined ? undefined : `Type code ${field.type.code}`,
                cell: (field) => field.type.name,
              },
              { header: "Description", cell: (field) => field.description },
            ]}
          />
        )}
      </section>
    </main>
  );
}
