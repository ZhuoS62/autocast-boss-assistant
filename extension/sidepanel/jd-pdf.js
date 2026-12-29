function isPdfFile(file) {
  return Boolean(
    file &&
      (String(file.type || "").toLowerCase() === "application/pdf" ||
        /\.pdf$/i.test(String(file.name || "")))
  );
}

export async function readPdfText(file) {
  if (!isPdfFile(file)) {
    throw new Error("简历文件仅支持 PDF");
  }

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("无法读取 PDF 文件");
  }

  const pdfjsLib = await import('./pdfjs/pdf.min.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
    isEvalSupported: false
  });
  try {
    const document = await loadingTask.promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = (content.items || [])
        .map((item) => String(item.str || ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) {
        pages.push(text);
      }
    }

    const text = pages.join("\n").trim();
    if (!text) {
      throw new Error("PDF中未提取到文字，请粘贴简历文字");
    }
    return text;
  } finally {
    await loadingTask.destroy();
  }
}
