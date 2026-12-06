"use client";

import type { ReactElement, ReactNode } from "react";
import {
  Document,
  Image,
  Page,
  Text,
  View,
  pdf,
  StyleSheet,
  type DocumentProps,
} from "@react-pdf/renderer";
import type { InstitutionSettings } from "@/features/settings-system/types";
import { logoDataUrl } from "@/features/printing/logo";
import {
  ReportFooter,
  ReportLetterhead,
  ReportWatermark,
  reportPagePadding,
  reportStyles,
} from "@/features/printing/report-chrome";
import { formatReportGeneratedAt, resolveReportBrand } from "@/features/printing/report-standard";
import { fetchViewUrl } from "@/lib/r2/upload-client";
import { urlToDataUrl } from "@/features/printing/id-card-pdf";
import {
  buildEmployeeProfileFacts,
  buildMandoobPackPlan,
  employeeDocumentFilename,
  resolveMandoobPage,
  type EmployeeDocLabels,
  type MandoobResolvedPage,
  type ProfileFact,
} from "./employee-document-pack";
import type { Employee } from "./types";

/* eslint jsx-a11y/alt-text: "off" */

const packStyles = StyleSheet.create({
  factRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 5,
  },
  factLabel: {
    width: "38%",
    fontSize: 9,
    color: "#64748B",
  },
  factValue: {
    width: "62%",
    fontSize: 10,
    color: "#141820",
  },
  frame: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 4,
    minHeight: 460,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  image: {
    width: "100%",
    height: 460,
    objectFit: "contain",
  },
  missing: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
  },
});

async function imageForKey(objectKey: string | null): Promise<string | null> {
  if (!objectKey) return null;
  try {
    const viewUrl = await fetchViewUrl(objectKey);
    return await urlToDataUrl(viewUrl);
  } catch {
    return null;
  }
}

async function savePdf(filename: string, document: ReactElement<DocumentProps>): Promise<void> {
  const blob = await pdf(document).toBlob();
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `${filename}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}

function FactList({ facts, align }: { facts: ProfileFact[]; align: "left" | "right" }) {
  return (
    <View>
      {facts.map((fact) => (
        <View key={fact.key} style={packStyles.factRow} wrap={false}>
          <Text style={{ ...packStyles.factLabel, textAlign: align }}>{fact.label}</Text>
          <Text style={{ ...packStyles.factValue, textAlign: align }}>{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

function DocumentPage({
  brand,
  logoSrc,
  title,
  subtitle,
  generatedAt,
  align,
  children,
}: {
  brand: ReturnType<typeof resolveReportBrand>;
  logoSrc: string | null;
  title: string;
  subtitle: string;
  generatedAt: string;
  align: "left" | "right";
  children: ReactNode;
}) {
  return (
    <Page size="A4" style={{ ...reportStyles.page, ...reportPagePadding(brand) }}>
      <ReportWatermark brand={brand} logoSrc={logoSrc} />
      <ReportLetterhead brand={brand} logoSrc={logoSrc} />
      <Text style={{ ...reportStyles.title, textAlign: align }}>{title}</Text>
      <Text style={{ ...reportStyles.subtitle, textAlign: align }}>{subtitle}</Text>
      {children}
      <ReportFooter generatedAt={generatedAt} brand={brand} />
    </Page>
  );
}

export async function downloadEmployeeProfilePdf(
  employee: Employee,
  labels: EmployeeDocLabels,
  locale: "en" | "ar",
  institution: InstitutionSettings | null,
): Promise<void> {
  const brand = resolveReportBrand(institution);
  const logoSrc = await logoDataUrl(institution?.logo_key);
  const facts = buildEmployeeProfileFacts(employee, labels, {
    includeBank: true,
    locale,
  });
  const align = locale === "ar" ? "right" : "left";
  const generatedAt = formatReportGeneratedAt();
  const displayName =
    locale === "ar" && employee.name_ar?.trim() ? employee.name_ar : employee.name_en;

  await savePdf(
    employeeDocumentFilename("profile", employee.employee_code, employee.id),
    <Document>
      <DocumentPage
        brand={brand}
        logoSrc={logoSrc}
        title={labels.profileTitle}
        subtitle={displayName}
        generatedAt={generatedAt}
        align={align}
      >
        <FactList facts={facts} align={align} />
      </DocumentPage>
    </Document>,
  );
}

function MandoobSheet({ page }: { page: MandoobResolvedPage }) {
  return (
    <View style={packStyles.frame}>
      {page.imageSrc ? (
        <Image src={page.imageSrc} style={packStyles.image} />
      ) : (
        <Text style={packStyles.missing}>{page.missingLabel}</Text>
      )}
    </View>
  );
}

export async function downloadMandoobPackPdf(
  employee: Employee,
  labels: EmployeeDocLabels,
  locale: "en" | "ar",
  institution: InstitutionSettings | null,
): Promise<void> {
  const brand = resolveReportBrand(institution);
  const logoSrc = await logoDataUrl(institution?.logo_key);
  const plan = buildMandoobPackPlan(employee, labels);
  const pages = await Promise.all(
    plan.map(async (item) => resolveMandoobPage(item, await imageForKey(item.objectKey))),
  );
  const align = locale === "ar" ? "right" : "left";
  const generatedAt = formatReportGeneratedAt();
  const displayName =
    locale === "ar" && employee.name_ar?.trim() ? employee.name_ar : employee.name_en;

  await savePdf(
    employeeDocumentFilename("mandoob", employee.employee_code, employee.id),
    <Document>
      {pages.map((page) => (
        <DocumentPage
          key={page.slot}
          brand={brand}
          logoSrc={logoSrc}
          title={labels.packTitle}
          subtitle={`${displayName} · ${page.title}`}
          generatedAt={generatedAt}
          align={align}
        >
          <MandoobSheet page={page} />
        </DocumentPage>
      ))}
    </Document>,
  );
}
