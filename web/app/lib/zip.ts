import * as XLSX from "xlsx";

/** Pack text files into one ZIP, using the writer that the Excel library already includes. */
export function zipTexts(files: { name: string; content: string }[]): Blob {
  const { CFB } = XLSX;
  const archive = CFB.utils.cfb_new();
  for (const file of files) CFB.utils.cfb_add(archive, `/${file.name}`, new TextEncoder().encode(file.content));
  const bytes = CFB.write(archive, { fileType: "zip", type: "array", compression: true });
  return new Blob([new Uint8Array(bytes as ArrayLike<number>)], { type: "application/zip" });
}
