"use client";

import { Document, Page, Text, View, pdf } from "@react-pdf/renderer";
import type { InstitutionSettings } from "@/features/settings-system/types";
import { logoDataUrl } from "./logo";
import {
  ReportFooter,
  ReportLetterhead,
  ReportWatermark,
  reportPagePadding,
  reportStyles,
} from "./report-chrome";
import {
  cellAlign,
  columnFlex,
  formatReportGeneratedAt,
  hasReportTotals,
  resolveReportBrand,
  resolveReportOrientation,
} from "./report-standard";
import type { ExportColumn, ExportTable } from "./types";

function StandardReportDoc({
  table,
  institution,
  logoSrc,
}: {
  table: ExportTable;
  institution: InstitutionSettings | null;
  logoSrc: string | null;
}) {
  const brand = resolveReportBrand(institution);
  const orientation = resolveReportOrientation(table);
  const generatedAt = formatReportGeneratedAt(table.generatedAt);
  const showTotals = hasReportTotals(table.totals, table.columns);
  const summaryWidth =
    table.summary && table.summary.length > 0
      ? `${Math.max(14, Math.min(30, Math.floor(96 / Math.min(table.summary.length, 6))))}%`
      : undefined;

  function cellStyle(column: ExportColumn, kind: "body" | "head" | "totals") {
    const align = cellAlign(column);
    const base =
      kind === "head"
        ? reportStyles.headCell
        : kind === "totals"
          ? reportStyles.totalsCell
          : reportStyles.cell;
    return {
      ...base,
      flexGrow: columnFlex(column),
      flexBasis: 0,
      textAlign: align,
    };
  }

  return (
    <Document>
      <Page
        size="A4"
        orientation={orientation}
        style={{ ...reportStyles.page, ...reportPagePadding(brand) }}
      >
        <ReportWatermark brand={brand} logoSrc={logoSrc} />
        <ReportLetterhead brand={brand} logoSrc={logoSrc} />

        <Text style={reportStyles.title}>{table.title}</Text>
        {table.subtitle ? (
          <Text style={reportStyles.subtitle}>{table.subtitle}</Text>
        ) : (
          <View style={{ marginBottom: 8 }} />
        )}

        {table.summary && table.summary.length > 0 ? (
          <View style={reportStyles.summary}>
            {table.summary.map((item) => (
              <View
                key={`${item.label}-${item.value}`}
                style={{
                  ...reportStyles.summaryCard,
                  width: summaryWidth,
                }}
                wrap={false}
              >
                <Text style={reportStyles.summaryLabel}>{item.label}</Text>
                <Text style={reportStyles.summaryValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={reportStyles.tableHead} fixed>
          {table.columns.map((column) => (
            <Text key={column.key} style={cellStyle(column, "head")}>
              {column.header}
            </Text>
          ))}
        </View>

        {table.rows.map((row, index) => (
          <View key={index} style={reportStyles.tableRow} wrap={false}>
            {table.columns.map((column) => (
              <Text key={column.key} style={cellStyle(column, "body")}>
                {String(row[column.key] ?? "")}
              </Text>
            ))}
          </View>
        ))}

        {showTotals && table.totals ? (
          <View style={reportStyles.totalsRow} wrap={false}>
            {table.columns.map((column) => (
              <Text key={column.key} style={cellStyle(column, "totals")}>
                {String(table.totals?.[column.key] ?? "")}
              </Text>
            ))}
          </View>
        ) : null}

        {table.notes && table.notes.length > 0 ? (
          <View style={reportStyles.notes}>
            {table.notes.map((note) => (
              <Text key={note} style={reportStyles.note}>
                {note}
              </Text>
            ))}
          </View>
        ) : null}

        <ReportFooter generatedAt={generatedAt} brand={brand} />
      </Page>
    </Document>
  );
}

export async function downloadPdf(
  table: ExportTable,
  institution: InstitutionSettings | null,
): Promise<void> {
  const logoSrc = await logoDataUrl(institution?.logo_key);
  const blob = await pdf(
    <StandardReportDoc
      table={table}
      institution={institution}
      logoSrc={logoSrc}
    />,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${table.filename}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
