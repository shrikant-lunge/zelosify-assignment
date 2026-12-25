import { inflateRawSync } from "zlib";
import pdfExtract from "pdf-extraction";

/**
 * Extracts plain text from a PDF or PPTX buffer without adding extra npm dependencies.
 */
export async function extractTextFromBuffer(
  buffer: Buffer,
  filenameOrKey: string
): Promise<string> {
  const lower = filenameOrKey.toLowerCase();

  if (lower.endsWith(".pdf")) {
    const parsed = await pdfExtract(buffer);
    return (parsed?.text || "").trim();
  }

  if (lower.endsWith(".pptx")) {
    return extractTextFromPptx(buffer);
  }

  throw new Error(`Unsupported file format for resume parsing: ${filenameOrKey}`);
}

/**
 * Minimal PPTX (ZIP) reader using Node.js built-in zlib.
 * Reads ppt/slides/slide*.xml entries and extracts <a:t> text nodes.
 */
export function extractTextFromPptx(buffer: Buffer): string {
  const slideTexts: string[] = [];
  let offset = 0;

  // Local file header signature: 0x04034b50
  while (offset + 30 <= buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature !== 0x04034b50) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraFieldLength = buffer.readUInt16LE(offset + 28);

    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLength;
    const fileName = buffer.toString("utf8", nameStart, nameEnd);
    const dataStart = nameEnd + extraFieldLength;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > buffer.length) break;

    if (/^ppt\/slides\/slide\d+\.xml$/i.test(fileName)) {
      const compressed = buffer.subarray(dataStart, dataEnd);
      let xmlContent = "";

      if (compressionMethod === 0) {
        xmlContent = compressed.toString("utf8");
      } else if (compressionMethod === 8) {
        xmlContent = inflateRawSync(compressed).toString("utf8");
      }

      if (xmlContent) {
        const textMatches = xmlContent.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) || [];
        const words = textMatches.map((tag) =>
          tag.replace(/<[^>]+>/g, "").trim()
        );
        slideTexts.push(words.filter(Boolean).join(" "));
      }
    }

    offset = dataEnd;
  }

  return slideTexts.join("\n").trim();
}
