# Universal document viewers

PDF is the first format. All existing web callers of `PdfPreview` and `FullscreenPdfPreview` automatically use `UniversalPdfViewer`. Other formats keep their existing viewers until their own integration.

The web engine and original toolbar, panels, icons, tabs, annotations, forms, signatures and all upstream defaults are from the complete official `@embedpdf/viewer@3.6.0` distribution (Apache-2.0). Build preparation verifies the package SHA-512 and self-hosts its complete dist and licence on the versioned static path. No EmbedPDF/CloudPDF backend or account is involved. The application supplies its brand accent and dark/light preference; upstream chrome is not rewritten.

CA Progress continues to authenticate and authorize the existing file URLs. Academic actions and reading progress remain in the app shell and apply to the original document only. Editing/exporting PDFs in the upstream viewer does not overwrite shared originals. The previous reader remains available for offline access and OCR compatibility. Native packaging continues using its previous assets until the full native integration is validated.

Upstream: https://github.com/embedpdf/embed-pdf-viewer
