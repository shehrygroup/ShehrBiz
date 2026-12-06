"use client";

import { pdf } from "@react-pdf/renderer";
import type { InstitutionSettings } from "@/features/settings-system/types";
import { logoDataUrl } from "@/features/printing/logo";
import { resolveReportBrand } from "@/features/printing/report-standard";
import {
  SalarySlipDocument,
  type SalarySlipInput,
} from "./slip-document";

export type { SalarySlipInput };

export async function downloadSalarySlipPdf(
  slip: SalarySlipInput,
  institution: InstitutionSettings | null,
): Promise<void> {
  const logoSrc = await logoDataUrl(institution?.logo_key);
  const brand = resolveReportBrand(institution);

  const blob = await pdf(
    <SalarySlipDocument
      slip={slip}
      institution={{
        company: brand.company,
        companyAr: brand.companyAr,
        logoSrc,
        taxId: brand.taxId,
        crNumber: brand.crNumber,
        address: brand.address,
        phone: brand.phone,
        email: brand.email,
        letterheadTopMm: brand.letterheadTopMm,
        letterheadBottomMm: brand.letterheadBottomMm,
        watermarkOpacity: brand.watermarkOpacity,
      }}
    />,
  ).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = slip.filename;
  link.click();
  URL.revokeObjectURL(url);
}
