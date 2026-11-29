import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

/* eslint jsx-a11y/alt-text: "off" */

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 36,
    paddingHorizontal: 32,
    fontSize: 11,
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
    marginTop: 8,
    fontSize: 16,
    fontWeight: 700,
    color: "#152C5B",
  },
  period: {
    marginTop: 4,
    marginBottom: 16,
    color: "#64748B",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 8,
  },
  label: {
    color: "#475569",
  },
  value: {
    fontWeight: 700,
  },
  net: {
    marginTop: 6,
    paddingVertical: 10,
    fontSize: 13,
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
  letterheadTopMm?: number;
  letterheadBottomMm?: number;
  watermarkOpacity?: number;
};

function Line({ label, value, net = false }: { label: string; value: string; net?: boolean }) {
  return (
    <View style={net ? [styles.row, styles.net] : styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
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
  const top = Number(institution.letterheadTopMm ?? 0);
  const bottom = Number(institution.letterheadBottomMm ?? 0);
  const opacity = Number(institution.watermarkOpacity ?? 0.08);
  const company = institution.company || "ShehryBiz";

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
        {institution.logoSrc ? (
          <Image src={institution.logoSrc} style={{ ...styles.watermark, opacity }} />
        ) : (
          <Text style={{ ...styles.watermarkText, opacity }}>{company}</Text>
        )}
        <View style={styles.header}>
          {institution.logoSrc ? (
            <Image src={institution.logoSrc} style={styles.logo} />
          ) : null}
          <View style={styles.headerText}>
            <Text style={styles.company}>{company}</Text>
            {institution.taxId ? <Text style={styles.meta}>VAT: {institution.taxId}</Text> : null}
            {institution.crNumber ? (
              <Text style={styles.meta}>CR: {institution.crNumber}</Text>
            ) : null}
          </View>
        </View>
        <Text style={styles.title}>Salary slip</Text>
        <Text style={styles.period}>{slip.period}</Text>
        <Line label="Employee ID" value={slip.employeeCode} />
        <Line label="Name" value={slip.name} />
        <Line label="Iqama" value={slip.iqama} />
        <Line label="Basic" value={slip.base} />
        <Line label="Bonus" value={slip.bonus} />
        <Line label="Advances" value={slip.advances} />
        <Line label="Deductions" value={slip.deductions} />
        <Line label="Net" value={slip.net} net />
      </Page>
    </Document>
  );
}
