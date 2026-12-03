import { billingReportTable, notSetUpTable, reconciliationTable, studentReportTable, studentsTable, teacherReportTable } from "./tables-more.ts";
import { TABLES, type TableDef } from "./tables.ts";

/** Every exportable admin list by key (the /a/export route). */
export const ALL_TABLES: Record<string, TableDef<never>> = {
  ...(TABLES as unknown as Record<string, TableDef<never>>),
  students: studentsTable as unknown as TableDef<never>,
  "report-students": studentReportTable as unknown as TableDef<never>,
  "report-teachers": teacherReportTable as unknown as TableDef<never>,
  "billing-report": billingReportTable as unknown as TableDef<never>,
  reconciliation: reconciliationTable as unknown as TableDef<never>,
  "not-set-up": notSetUpTable as unknown as TableDef<never>,
};
