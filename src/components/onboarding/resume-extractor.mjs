import { parseResumeText } from "./resume-parser.mjs";

export class ResumeExtractionError extends Error {
  constructor(code, message, causeType = "") {
    super(message);
    this.name = "ResumeExtractionError";
    this.code = code;
    this.causeType = causeType;
  }
}

function validateText(text, kind) {
  const readable = String(text ?? "").replace(/[\u0000\ufffd]/g, " ").trim();
  if (!readable) {
    const message =
      kind === "pdf"
        ? "No readable text was found. This may be a scanned image-only PDF; OCR is not included."
        : "No readable text was found in this document. Check that your resume content is text-based and not stored only as images.";
    throw new ResumeExtractionError("empty", message);
  }
  if (readable.length < 25) {
    throw new ResumeExtractionError(
      "too_little_text",
      "Very little readable text was found. Check that this is a complete, text-based resume.",
    );
  }
  return readable;
}

export async function extractResume(file, kind) {
  let text = "";
  try {
    const buffer = await file.arrayBuffer();
    if (kind === "pdf") {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      if (typeof window !== "undefined") pdfjs.GlobalWorkerOptions.workerSrc = new URL("/pdf.worker.min.mjs", window.location.href).toString();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useWorkerFetch: false, verbosity: 0 });
      const document = await loadingTask.promise;
      try {
        const pages = [];
        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
          const page = await document.getPage(pageNumber);
          const content = await page.getTextContent();
          const lines = [];
          let lastY;
          for (const item of content.items) {
            if (!("str" in item)) continue;
            const y = Array.isArray(item.transform) ? item.transform[5] : undefined;
            if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2) lines.push("\n");
            lines.push(item.str);
            if (y !== undefined) lastY = y;
          }
          pages.push(lines.join(" ").replace(/\s*\n\s*/g, "\n"));
        }
        text = pages.join("\n");
      } finally {
        await loadingTask.destroy();
      }
    } else if (kind === "docx") {
      const mammoth = await import("mammoth");
      const input = typeof window === "undefined" ? { buffer: globalThis.Buffer.from(buffer) } : { arrayBuffer: buffer };
      const result = await mammoth.extractRawText(input);
      text = result.value;
    } else {
      throw new ResumeExtractionError("unsupported", "This file type cannot be processed. Choose a PDF or DOCX resume.");
    }
    const readable = validateText(text, kind);
    return parseResumeText(readable);
  } catch (error) {
    if (error instanceof ResumeExtractionError) throw error;
    const isPassword = typeof error === "object" && error !== null && "name" in error && error.name === "PasswordException";
    if (isPassword) {
      throw new ResumeExtractionError(
        "corrupt",
        "This PDF is password-protected. Remove the password or choose another PDF/DOCX resume.",
        "password",
      );
    }
    // Deliberately discard library error details: they can contain document data or internal paths.
    throw new ResumeExtractionError(
      "corrupt",
      "We couldn’t read this file. It may be damaged, password-protected, or an invalid PDF/DOCX. Try another file or retry.",
    );
  }
}
