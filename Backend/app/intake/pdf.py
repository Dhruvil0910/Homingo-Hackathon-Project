import re
from io import BytesIO
from typing import Protocol

from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_PDF_PAGES = 100
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

class PDFExtractionError(ValueError):
    pass


class PDFTextLimitError(PDFExtractionError):
    pass


class PDFValidationError(ValueError):
    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


class UploadedPDF(Protocol):
    filename: str | None
    content_type: str | None
    file: BytesIO | object


def sanitize_untrusted_text(value: str) -> str:
    return _CONTROL_CHARS_RE.sub("", value)


def extract_pdf_text(contents: bytes, *, max_chars: int | None = None) -> str:
    if not contents:
        raise PDFExtractionError("The uploaded PDF is empty.")

    try:
        reader = PdfReader(BytesIO(contents), strict=False)
    except (PdfReadError, ValueError) as error:
        raise PDFExtractionError("The uploaded PDF could not be read.") from error

    if reader.is_encrypted:
        raise PDFExtractionError("Encrypted PDFs are not supported.")

    if len(reader.pages) > MAX_PDF_PAGES:
        raise PDFExtractionError(
            f"PDF exceeds the maximum supported page count ({MAX_PDF_PAGES} pages)."
        )

    pages: list[str] = []
    total_chars = 0
    try:
        for page in reader.pages:
            cleaned_page = sanitize_untrusted_text(page.extract_text() or "").strip()
            if not cleaned_page:
                continue
            separator_len = 2 if pages else 0
            total_chars += separator_len + len(cleaned_page)
            if max_chars is not None and total_chars > max_chars:
                raise PDFTextLimitError(
                    "Extracted PDF text exceeds the configured character limit."
                )
            pages.append(cleaned_page)
    except PdfReadError as error:
        raise PDFExtractionError("Text could not be extracted from the PDF.") from error

    extracted_text = "\n\n".join(pages).strip()
    if not extracted_text:
        raise PDFExtractionError(
            "No selectable text was found in the PDF. Scanned PDFs requiring OCR are not supported."
        )

    return extracted_text


def extract_validated_pdf_text(
    file: UploadedPDF,
    *,
    max_pdf_size_bytes: int,
    max_incident_text_chars: int,
) -> str:
    filename = (file.filename or "").replace("\\", "/").rsplit("/", maxsplit=1)[-1]
    if not filename.lower().endswith(".pdf") or file.content_type != "application/pdf":
        raise PDFValidationError(
            415,
            "Upload a PDF with the application/pdf content type.",
        )

    contents = file.file.read(max_pdf_size_bytes + 1)  # type: ignore[attr-defined]
    if len(contents) > max_pdf_size_bytes:
        raise PDFValidationError(413, "PDF exceeds the configured size limit.")
    if not contents or b"%PDF-" not in contents[:1024]:
        raise PDFValidationError(415, "The upload is not a valid PDF.")

    try:
        extracted_text = extract_pdf_text(contents, max_chars=max_incident_text_chars)
    except PDFTextLimitError as error:
        raise PDFValidationError(413, str(error)) from error
    except PDFExtractionError as error:
        raise PDFValidationError(422, str(error)) from error

    return extracted_text
