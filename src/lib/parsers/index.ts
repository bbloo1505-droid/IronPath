import { createHash } from "crypto";
import { extractText, getDocumentProxy } from "unpdf";
import { evoltV3a5Parser } from "./evolt-v3a5";
import type { ParseResult } from "./types";

export async function extractPdfPages(bytes: Uint8Array): Promise<{
  pageTexts: string[];
  rawText: string;
  pageCount: number;
}> {
  const pdf = await getDocumentProxy(bytes);
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pageTexts = Array.isArray(text) ? text : [String(text)];
  return {
    pageTexts,
    rawText: pageTexts.join("\n\n"),
    pageCount: totalPages,
  };
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}

export async function parseEvoltPdf(input: {
  bytes: Uint8Array;
  filename?: string;
}): Promise<ParseResult & { sha256?: string; rawText?: string }> {
  const sha256 = sha256Hex(input.bytes);

  let pageTexts: string[];
  let rawText: string;
  let pageCount: number;
  try {
    const extracted = await extractPdfPages(input.bytes);
    pageTexts = extracted.pageTexts;
    rawText = extracted.rawText;
    pageCount = extracted.pageCount;
  } catch {
    return {
      ok: false,
      code: "INVALID_FORMAT",
      message: "This doesn’t look like an Evolt 360 scan PDF.",
      sha256,
    };
  }

  if (!evoltV3a5Parser.canParse(rawText, { pageCount })) {
    return {
      ok: false,
      code: "INVALID_FORMAT",
      message: "This doesn’t look like an Evolt 360 scan PDF.",
      sha256,
      rawText,
    };
  }

  const result = evoltV3a5Parser.parse({
    rawText,
    pageTexts,
    filename: input.filename,
    sha256,
  });

  return { ...result, sha256, rawText };
}
