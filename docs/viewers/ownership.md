# Viewer ownership policy

All new document viewers must receive a server-verified ownership decision. Missing or unknown ownership is view only. Personal uploads receive edit, print, export, copy and external-open capabilities only when the authenticated user owns the file. Approved shared uploads retain inline read access; the original-download and external-open endpoints must reject non-owners. Academic documents are platform-managed and read only for readers, with the existing staff-authorized draft/revision workflow kept separate. External official source links remain links to the publisher.

The PDF viewer's read-only mode alone does not disable export or printing; the feature flags also disable downloads, printing, snapshots, attachment access, local opening and text-copy commands. The compatibility reader prevents built-in copying on restricted documents. The owner can edit and export the PDF in-browser, not overwrite the stored original automatically.

This is application authorization, not DRM: a readable document must deliver data to the browser and screenshots, browser tools or previously exported copies cannot be reliably prevented. Original export and mutation APIs must always authorize the current user independently of client settings.
