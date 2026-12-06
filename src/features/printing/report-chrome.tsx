import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  REPORT_BRAND,
  mmToPt,
  type ReportBrandContext,
} from "./report-standard";

/* eslint jsx-a11y/alt-text: "off" */

export const reportStyles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 36,
    paddingHorizontal: 28,
    fontSize: 9,
    color: REPORT_BRAND.ink,
  },
  watermark: {
    position: "absolute",
    top: "36%",
    left: "26%",
    width: 210,
    height: 210,
    opacity: 0.08,
  },
  watermarkText: {
    position: "absolute",
    top: "42%",
    left: "14%",
    fontSize: 40,
    color: REPORT_BRAND.navy,
    opacity: 0.08,
    transform: "rotate(-28deg)",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: REPORT_BRAND.navy,
    marginBottom: 10,
  },
  logo: {
    width: 44,
    height: 44,
    marginRight: 10,
    objectFit: "contain",
  },
  headerText: { flexGrow: 1 },
  company: {
    fontSize: 14,
    fontWeight: 700,
    color: REPORT_BRAND.navy,
  },
  companyAr: {
    marginTop: 1,
    fontSize: 10,
    color: REPORT_BRAND.navy,
  },
  meta: {
    marginTop: 2,
    fontSize: 8,
    color: REPORT_BRAND.muted,
  },
  accentBar: {
    height: 3,
    backgroundColor: REPORT_BRAND.accent,
    marginBottom: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: 700,
    color: REPORT_BRAND.navy,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 9,
    color: REPORT_BRAND.muted,
    marginBottom: 8,
  },
  summary: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  summaryCard: {
    borderWidth: 1,
    borderColor: REPORT_BRAND.line,
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: REPORT_BRAND.cardBg,
    minWidth: 88,
  },
  summaryLabel: {
    fontSize: 7,
    color: REPORT_BRAND.muted,
    marginBottom: 2,
    textTransform: "uppercase",
  },
  summaryValue: {
    fontSize: 10,
    fontWeight: 700,
    color: REPORT_BRAND.ink,
  },
  tableHead: {
    flexDirection: "row",
    backgroundColor: REPORT_BRAND.headBg,
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: REPORT_BRAND.line,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  totalsRow: {
    flexDirection: "row",
    backgroundColor: REPORT_BRAND.navy,
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  cell: {
    paddingRight: 4,
    fontSize: 8,
  },
  headCell: {
    paddingRight: 4,
    fontSize: 8,
    fontWeight: 700,
    color: REPORT_BRAND.navy,
  },
  totalsCell: {
    paddingRight: 4,
    fontSize: 8,
    fontWeight: 700,
    color: "#FFFFFF",
  },
  notes: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: REPORT_BRAND.line,
  },
  note: {
    fontSize: 8,
    color: REPORT_BRAND.muted,
    marginBottom: 2,
  },
  footer: {
    position: "absolute",
    left: 28,
    right: 28,
    bottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: REPORT_BRAND.line,
    paddingTop: 6,
    fontSize: 7,
    color: REPORT_BRAND.muted,
  },
});

export function ReportWatermark({
  brand,
  logoSrc,
}: {
  brand: ReportBrandContext;
  logoSrc: string | null;
}) {
  if (logoSrc) {
    return (
      <Image
        src={logoSrc}
        style={{ ...reportStyles.watermark, opacity: brand.watermarkOpacity }}
      />
    );
  }
  return (
    <Text
      style={{ ...reportStyles.watermarkText, opacity: brand.watermarkOpacity }}
    >
      {brand.company}
    </Text>
  );
}

export function ReportLetterhead({
  brand,
  logoSrc,
}: {
  brand: ReportBrandContext;
  logoSrc: string | null;
}) {
  const contact = [brand.address, brand.phone, brand.email]
    .filter(Boolean)
    .join(" · ");
  const ids = [
    brand.taxId ? `VAT ${brand.taxId}` : null,
    brand.crNumber ? `CR ${brand.crNumber}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <View style={reportStyles.header}>
        {logoSrc ? <Image src={logoSrc} style={reportStyles.logo} /> : null}
        <View style={reportStyles.headerText}>
          <Text style={reportStyles.company}>{brand.company}</Text>
          {brand.companyAr ? (
            <Text style={reportStyles.companyAr}>{brand.companyAr}</Text>
          ) : null}
          {contact ? <Text style={reportStyles.meta}>{contact}</Text> : null}
          {ids ? <Text style={reportStyles.meta}>{ids}</Text> : null}
        </View>
      </View>
      <View style={reportStyles.accentBar} />
    </>
  );
}

export function ReportFooter({
  generatedAt,
  brand,
}: {
  generatedAt: string;
  brand: ReportBrandContext;
}) {
  return (
    <View style={reportStyles.footer} fixed>
      <Text>
        {brand.company} · Generated {generatedAt}
      </Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          `Page ${pageNumber} of ${totalPages}`
        }
      />
    </View>
  );
}

export function reportPagePadding(brand: ReportBrandContext) {
  return {
    paddingTop: 32 + mmToPt(brand.letterheadTopMm),
    paddingBottom: 40 + mmToPt(brand.letterheadBottomMm),
  };
}
