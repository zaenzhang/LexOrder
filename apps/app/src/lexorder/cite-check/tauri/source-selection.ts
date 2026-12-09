// A textarea displays CRLF as LF. Fixed-source offsets still address the original text.
export function sourceOffset(text: string, selectionOffset: number) {
  let offset = selectionOffset
  for (const newline of text.matchAll(/\r\n/g)) {
    if (newline.index >= offset) break
    offset++
  }
  return offset
}
