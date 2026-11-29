"use client";

import { pdf, Document, Page, Text, View, Image, StyleSheet } from "@react-pdf/renderer";
import type { InstitutionSettings } from "@/features/settings-system/types";
import { fetchViewUrl } from "@/lib/r2/upload-client";
import type { ExportTable } from "./types";

/* eslint jsx-a11y/alt-text: "off" */

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 36,
    paddingHorizontal: 32,
    fontSize: 10,
    color: "#141820",
  },
  header: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  logo: {
    width: 42,
    height: 42,
    marginRight: 10,
    objectFit: "contain",
  },
  headerText: {
    flexGrow: 1,
  },
  company: {
    fontSize: 14,
    fontWeight: 700,
    color: "#152C5B",
  },
  meta: {
    marginTop: 4,
    color: "#64748B",
  },
  title: {
    marginTop: 12,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: 700,
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 5,
  },
  head: {
    fontWeight: 700,
    backgroundColor: "#F8FAFC",
  },
  cell: {
    flexGrow: 1,
    flexBasis: 0,
    paddingRight: 4,
  },
  watermark: {
    position: "absolute",
    top: "40%",
    left: "22%",
    width: 220,
    height: 220,
    opacity: 0.08,
  },
  watermarkText: {
    position: "absolute",
    top: "42%",
    left: "18%",
    fontSize: 42,
    color: "#152C5B",
    opacity: 0.08,
    transform: "rotate(-28deg)",
  },
});

async function logoDataUrl(objectKey: string | null | undefined): Promise<string | null> {
  if (!objectKey) return null;
  try {
    const viewUrl = await fetchViewUrl(objectKey);
    const response = await fetch(viewUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function LetterheadDoc({
  table,
  institution,
  logoSrc,
}: {
  table: ExportTable;
  institution: InstitutionSettings | null;
  logoSrc: string | null;
}) {
  const company =
    institution?.company_name_en ||
    institution?.company_name_ar ||
    "ShehryBiz";
  const top = Number(institution?.letterhead_top_mm ?? 0);
  const bottom = Number(institution?.letterhead_bottom_mm ?? 0);
  const opacity = Number(institution?.watermark_opacity ?? 0.08);

  return (
    <Document>
      <Page
        size="A4"
        style={{
          ...styles.page,
          paddingTop: 36 + top * 2.8,
          paddingBottom: 36 + bottom * 2.8,
        }}
      >
        {logoSrc ? (
          <Image src={logoSrc} style={{ ...styles.watermark, opacity }} />
        ) : (
          <Text style={{ ...styles.watermarkText, opacity }}>{company}</Text>
        )}
        <View style={styles.header}>
          {logoSrc ? (
            <Image src={logoSrc} style={styles.logo} />
          ) : null}
          <View style={styles.headerText}>
            <Text style={styles.company}>{company}</Text>
            {institution?.tax_id ? (
              <Text style={styles.meta}>VAT: {institution.tax_id}</Text>
            ) : null}
            {institution?.cr_number ? (
              <Text style={styles.meta}>CR: {institution.cr_number}</Text>
            ) : null}
          </View>
        </View>
        <Text style={styles.title}>{table.title}</Text>
        <View style={[styles.row, styles.head]}>
          {table.columns.map((column) => (
            <Text key={column.key} style={styles.cell}>
              {column.header}
            </Text>
          ))}
        </View>
        {table.rows.map((row, index) => (
          <View key={index} style={styles.row} wrap={false}>
            {table.columns.map((column) => (
              <Text key={column.key} style={styles.cell}>
                {String(row[column.key] ?? "")}
              </Text>
            ))}
          </View>
        ))}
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
    <LetterheadDoc table={table} institution={institution} logoSrc={logoSrc} />,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${table.filename}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
