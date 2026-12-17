'use client'

/**
 * Turn the full-size invoice document (InvoiceDocument, 794 px wide) into a
 * PNG for the clipboard, or into an A4 PDF. Libraries are loaded only when a
 * button is pressed, so the customer list stays light.
 */

const PIXEL_RATIO = 2

async function renderPng(node: HTMLElement): Promise<string> {
  const { toPng } = await import('html-to-image')
  // Wait for the logo before drawing
  await Promise.all(
    Array.from(node.querySelectorAll('img')).map((img) =>
      img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r })
    )
  )
  return toPng(node, {
    pixelRatio: PIXEL_RATIO,
    backgroundColor: '#FFFFFF',
    cacheBust: true,
    // The page has no web font to embed; skipping avoids reading every stylesheet.
    skipFonts: true,
  })
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

/** True when this browser can put an image on the clipboard. */
export function canCopyImage(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof ClipboardItem !== 'undefined' &&
    !!navigator.clipboard?.write
  )
}

/**
 * Copy the invoice as a PNG. Call it straight from the click handler: the
 * clipboard entry is created at once with a promise for the image, which keeps
 * the click's permission alive in Safari while the image is drawn.
 */
export async function copyInvoiceImage(node: HTMLElement): Promise<void> {
  if (!canCopyImage()) {
    throw new Error('Browser ini belum mendukung salin gambar. Pakai Chrome/Edge versi terbaru, atau Unduh PDF.')
  }
  const blobPromise = renderPng(node).then(dataUrlToBlob)
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])
  } catch (err: any) {
    if (err?.name === 'NotAllowedError') {
      throw new Error(
        'Browser menolak akses clipboard. Izinkan akses clipboard untuk situs ini (ikon gembok di address bar), atau pakai Unduh PDF.'
      )
    }
    throw err
  }
}

/** Download the invoice as an A4 PDF (more pages when the invoice is taller). */
export async function downloadInvoicePdf(node: HTMLElement, fileName: string): Promise<void> {
  const [dataUrl, { jsPDF }] = await Promise.all([renderPng(node), import('jspdf')])

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const pageW = pdf.internal.pageSize.getWidth() // 210
  const pageH = pdf.internal.pageSize.getHeight() // 297

  const imgH = (node.offsetHeight / node.offsetWidth) * pageW
  let offset = 0
  pdf.addImage(dataUrl, 'PNG', 0, 0, pageW, imgH, undefined, 'FAST')
  // Extra pages show the next slice of the same image (rare: many items)
  while (imgH - offset > pageH + 0.5) {
    offset += pageH
    pdf.addPage()
    pdf.addImage(dataUrl, 'PNG', 0, -offset, pageW, imgH, undefined, 'FAST')
  }

  pdf.save(fileName)
}

/** Download the invoice as a PNG picture (for phones that save to the gallery). */
export async function downloadInvoicePng(node: HTMLElement, fileName: string): Promise<void> {
  const dataUrl = await renderPng(node)
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}
