import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  ReportFooter,
  ReportLetterhead,
  ReportWatermark,
  reportPagePadding,
  reportStyles,
} from "@/features/printing/report-chrome";
import {
  REPORT_BRAND,
  formatReportGeneratedAt,
  type ReportBrandContext,
} from "@/features/printing/report-standard";

const styles = StyleSheet.create({
  title: {
    fontSize: 15,
    fontWeight: 700,
    color: REPORT_BRAND.navy,
    marginBottom: 2,
  },
  period: {
    fontSize: 10,
    color: REPORT_BRAND.muted,
    marginBottom: 14,
  },
  section: {
    borderWidth: 1,
    borderColor: REPORT_BRAND.line,
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: REPORT_BRAND.line,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  label: {
    color: REPORT_BRAND.muted,
    fontSize: 10,
  },
  value: {
    fontWeight: 700,
    fontSize: 10,
    color: REPORT_BRAND.ink,
  },
  netRow: {
    backgroundColor: REPORT_BRAND.navy,
  },
  netLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: 700,
  },
  netValue: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: 700,
  },
  note: {
    fontSize: 8,
    color: REPORT_BRAND.muted,
  },
});

export type SalarySlipInput = {
  employeeCode: string;
  name: string;
  iqama: string;
  period: string;
  base: string;
  bonus: string;
  advances: string;
  deductions: string;
  net: string;
  filename: string;
};

export type SalarySlipInstitution = {
  company: string;
  logoSrc: string | null;
  taxId?: string | null;
  crNumber?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  letterheadTopMm?: number;
  letterheadBottomMm?: number;
  watermarkOpacity?: number;
  companyAr?: string | null;
};

function toBrand(institution: SalarySlipInstitution): ReportBrandContext {
  return {
    company: institution.company || "ShehryBiz",
    companyAr: institution.companyAr ?? null,
    taxId: institution.taxId ?? null,
    crNumber: institution.crNumber ?? null,
    address: institution.address ?? null,
    phone: institution.phone ?? null,
    email: institution.email ?? null,
    letterheadTopMm: Number(institution.letterheadTopMm ?? 0) || 0,
    letterheadBottomMm: Number(institution.letterheadBottomMm ?? 0) || 0,
    watermarkOpacity: Number(institution.watermarkOpacity ?? 0.08) || 0.08,
  };
}

function Line({
  label,
  value,
  last = false,
  net = false,
}: {
  label: string;
  value: string;
  last?: boolean;
  net?: boolean;
}) {
  return (
    <View
      style={[
        styles.row,
        last ? styles.rowLast : undefined,
        net ? styles.netRow : undefined,
      ]}
    >
      <Text style={net ? styles.netLabel : styles.label}>{label}</Text>
      <Text style={net ? styles.netValue : styles.value}>{value}</Text>
    </View>
  );
}

export function SalarySlipDocument({
  slip,
  institution,
}: {
  slip: SalarySlipInput;
  institution: SalarySlipInstitution;
}) {
  const brand = toBrand(institution);
  const generatedAt = formatReportGeneratedAt();

  return (
    <Document>
      <Page
        size="A4"
        style={{ ...reportStyles.page, ...reportPagePadding(brand) }}
      >
        <ReportWatermark brand={brand} logoSrc={institution.logoSrc} />
        <ReportLetterhead brand={brand} logoSrc={institution.logoSrc} />

        <Text style={styles.title}>Salary slip</Text>
        <Text style={styles.period}>{slip.period}</Text>

        <View style={styles.section}>
          <Line label="Employee ID" value={slip.employeeCode} />
          <Line label="Name" value={slip.name} />
          <Line label="Iqama / National ID" value={slip.iqama} last />
        </View>

        <View style={styles.section}>
          <Line label="Basic salary" value={slip.base} />
          <Line label="Bonus / allowances" value={slip.bonus} />
          <Line label="Advances" value={slip.advances} />
          <Line label="Deductions" value={slip.deductions} />
          <Line label="Net salary" value={slip.net} last net />
        </View>

        <Text style={styles.note}>
          Net = Basic + Bonus − Advances − Deductions
        </Text>

        <ReportFooter generatedAt={generatedAt} brand={brand} />
      </Page>
    </Document>
  );
}
