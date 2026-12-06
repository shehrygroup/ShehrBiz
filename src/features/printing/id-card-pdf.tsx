"use client";

import { Document, Image, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";

const MM = 72 / 25.4;
/** CR80 portrait (matches uploaded template orientation). */
const CARD_W = 54 * MM;
const CARD_H = 85.6 * MM;

const ACCENT_RED = "#C8102E";

const styles = StyleSheet.create({
  page: {
    position: "relative",
    width: CARD_W,
    height: CARD_H,
    backgroundColor: "#FFFFFF",
  },
  backgroundWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    width: CARD_W,
    height: CARD_H,
    overflow: "hidden",
  },
  background: {
    width: CARD_W,
    height: CARD_H,
  },
  photoRing: {
    position: "absolute",
    top: 16 * MM,
    left: (54 * MM - 26 * MM) / 2,
    width: 26 * MM,
    height: 26 * MM,
    borderRadius: 13 * MM,
    borderWidth: 1.4,
    borderColor: ACCENT_RED,
    overflow: "hidden",
    backgroundColor: "#1f1f1f",
  },
  photo: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  textBlock: {
    position: "absolute",
    left: 4 * MM,
    right: 4 * MM,
    alignItems: "center",
  },
  company: {
    fontSize: 6.5,
    color: "#8B1A1A",
    marginBottom: 1.5,
    textAlign: "center",
  },
  code: {
    fontSize: 7.5,
    marginBottom: 1.5,
    textAlign: "center",
    color: "#1a1a1a",
    textTransform: "uppercase",
  },
  name: {
    fontSize: 11,
    fontWeight: 700,
    color: "#141820",
    marginBottom: 3,
    textAlign: "center",
  },
  nameSparse: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "#141820",
    marginBottom: 0,
    textAlign: "center",
  },
  rolePill: {
    backgroundColor: ACCENT_RED,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    marginTop: 2,
    marginBottom: 3,
    maxWidth: "90%",
  },
  roleText: {
    fontSize: 7.5,
    color: "#FFFFFF",
    textAlign: "center",
    fontWeight: 600,
  },
  line: {
    fontSize: 7.5,
    color: "#1a1a1a",
    marginTop: 1.5,
    textAlign: "center",
  },
  qrBox: {
    position: "absolute",
    right: 3.5 * MM,
    bottom: 4.5 * MM,
    width: 13 * MM,
    height: 13 * MM,
    backgroundColor: "#FFFFFF",
    padding: 1,
  },
  qrImage: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
  },
});

export type IdCardPdfLayout = {
  show_job?: boolean;
  show_shop?: boolean;
  show_phone?: boolean;
  show_email?: boolean;
  show_iqama?: boolean;
};

export type IdCardPdfInput = {
  name: string;
  code: string;
  job: string;
  shop: string;
  phone: string;
  email: string;
  iqama: string;
  /** Optional text under photo; leave empty when logo is baked into the artwork. */
  company: string;
  photoDataUrl: string | null;
  /** Single-side artwork (R2 or default public template). */
  backgroundDataUrl: string | null;
  qrDataUrl: string | null;
  filename: string;
  layout?: IdCardPdfLayout;
};

function IdCardDocument({ card }: { card: IdCardPdfInput }) {
  const layout = {
    show_job: card.layout?.show_job !== false,
    show_shop: card.layout?.show_shop === true,
    show_phone: card.layout?.show_phone !== false,
    show_email: card.layout?.show_email !== false,
    show_iqama: card.layout?.show_iqama !== false,
  };
  const company = card.company.trim();
  const detailCount =
    Number(layout.show_job && Boolean(card.job)) +
    Number(layout.show_shop && Boolean(card.shop)) +
    Number(layout.show_phone && Boolean(card.phone)) +
    Number(layout.show_email && Boolean(card.email)) +
    Number(layout.show_iqama && Boolean(card.iqama));
  const sparseText = detailCount === 0 && !company;
  const denseText = detailCount >= 4;
  const textTopMm = sparseText ? 41 : denseText ? 44 : detailCount <= 2 ? 43 : 45;
  const lineStyle = denseText
    ? { ...styles.line, fontSize: 6.5, marginTop: 1 }
    : styles.line;
  const nameStyle = sparseText
    ? styles.nameSparse
    : denseText
      ? { ...styles.name, fontSize: 9.5, marginBottom: 2 }
      : styles.name;

  return (
    <Document>
      <Page size={[CARD_W, CARD_H]} style={styles.page}>
        {card.backgroundDataUrl ? (
          <View style={styles.backgroundWrap}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
            <Image src={card.backgroundDataUrl} style={styles.background} />
          </View>
        ) : null}
        <View style={styles.photoRing}>
          {card.photoDataUrl ? (
            // eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt
            <Image src={card.photoDataUrl} style={styles.photo} />
          ) : null}
        </View>
        <View style={[styles.textBlock, { top: textTopMm * MM }]}>
          {company ? <Text style={styles.company}>{company}</Text> : null}
          <Text style={denseText ? { ...styles.code, fontSize: 6.5 } : styles.code}>
            {card.code}
          </Text>
          <Text style={nameStyle}>{card.name}</Text>
          {layout.show_job && card.job ? (
            <View style={denseText ? { ...styles.rolePill, paddingVertical: 1.5 } : styles.rolePill}>
              <Text style={denseText ? { ...styles.roleText, fontSize: 6.5 } : styles.roleText}>
                {card.job}
              </Text>
            </View>
          ) : null}
          {layout.show_shop && card.shop ? <Text style={lineStyle}>{card.shop}</Text> : null}
          {layout.show_phone && card.phone ? <Text style={lineStyle}>{card.phone}</Text> : null}
          {layout.show_email && card.email ? <Text style={lineStyle}>{card.email}</Text> : null}
          {layout.show_iqama && card.iqama ? <Text style={lineStyle}>{card.iqama}</Text> : null}
        </View>
        {card.qrDataUrl ? (
          <View style={styles.qrBox}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
            <Image src={card.qrDataUrl} style={styles.qrImage} />
          </View>
        ) : null}
      </Page>
    </Document>
  );
}

export async function renderIdCardBlob(card: IdCardPdfInput): Promise<Blob> {
  return pdf(<IdCardDocument card={card} />).toBlob();
}

export async function downloadIdCardPdf(card: IdCardPdfInput): Promise<void> {
  const blob = await renderIdCardBlob(card);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${card.filename}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Load a same-origin or R2 view URL into a data URL for PDF embedding. */
export async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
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

/** Minimal QR via public API (employee code / deep link text). */
export async function qrDataUrlForText(text: string): Promise<string | null> {
  const value = text.trim() || "—";
  const api = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=0&data=${encodeURIComponent(value)}`;
  return urlToDataUrl(api);
}
