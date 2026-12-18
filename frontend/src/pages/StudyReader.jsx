import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import "../styles/study-reader.css";
import { useAccessibility } from "../components/AccessibilityProvider.jsx";
import { useAuth } from "../components/AuthProvider.jsx";
import AccessibleTextView from "../components/study-reader/AccessibleTextView.jsx";
import PdfDocumentViewer from "../components/study-reader/PdfDocumentViewer.jsx";
import StudyReaderAssistant from "../components/study-reader/StudyReaderAssistant.jsx";
import StudyReaderLibrary from "../components/study-reader/StudyReaderLibrary.jsx";
import StudyReaderToolbar from "../components/study-reader/StudyReaderToolbar.jsx";
import {
  createStudyReaderAnnotation,
  createStudyReaderBookmark,
  deleteStudyDocument,
  deleteStudyReaderAnnotation,
  deleteStudyReaderBookmark,
  getStudyDocumentFile,
  getStudyDocuments,
  getStudyReaderAnnotations,
  getStudyReaderBookmarks,
  getStudyReaderConfig,
  getStudyReaderProgress,
  saveStudyReaderProgress,
  simplifyStudyText,
  uploadStudyDocument,
} from "../services/api.js";
import {
  extractPdfParagraphs,
  createSpeechItems,
  findQuoteRange,
  findTextRanges,
  getPageText,
  getSentenceSegments,
} from "../utils/studyReader.js";

const DEFAULT_READER_SETTINGS = {
  fontFamily: "system",
  fontScale: 1,
  lineSpacing: 1.65,
  letterSpacing: 0,
  paragraphSpacing: 16,
  background: "light",
  highlightColor: "yellow",
  readingRuler: false,
  rulerPosition: 35,
  focusReading: false,
  sentenceHighlighting: true,
  paragraphHighlighting: false,
  speechRate: 1,
  voiceURI: "",
};
export default function StudyReader() {
  const { user } = useAuth();
  const {
    speechAvailable,
    speechControlsAvailable,
    speechState,
    speechStatus,
    speechPosition,
    speechCanMovePrevious,
    speechCanMoveNext,
    startSpeechSequence,
    pauseReading,
    resumeReading,
    stopReading,
    moveSpeechPrevious,
    moveSpeechNext,
  } = useAccessibility();
  const [configuration, setConfiguration] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [fileData, setFileData] = useState(null);
  const [pdfDocument, setPdfDocument] = useState(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [renderedPageNumber, setRenderedPageNumber] = useState(null);
  const [totalPages, setTotalPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageContent, setPageContent] = useState(null);
  const [pageContentError, setPageContentError] = useState("");
  const [readingMode, setReadingMode] = useState("original");
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [annotations, setAnnotations] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [selectedText, setSelectedText] = useState("");
  const [selectedAnchor, setSelectedAnchor] = useState(null);
  const [readerSettings, setReaderSettings] = useState(DEFAULT_READER_SETTINGS);
  const [voices, setVoices] = useState([]);
  const [speechMode, setSpeechMode] = useState("selected-paragraph");
  const [speechPreparing, setSpeechPreparing] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(-1);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchIndex, setSearchIndex] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [simplifying, setSimplifying] = useState(false);
  const [simplifiedPassage, setSimplifiedPassage] = useState(null);
  const [noteRequested, setNoteRequested] = useState(false);
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [readerError, setReaderError] = useState("");
  const [readerNotice, setReaderNotice] = useState("");
  const [readerProgress, setReaderProgress] = useState(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const openRequestRef = useRef(0);
  const textRequestRef = useRef(0);
  const searchRequestRef = useRef(0);
  const readerShellRef = useRef(null);
  const readingContentRef = useRef(null);
  const speechPreparationRef = useRef(0);
  const pageNumberRef = useRef(pageNumber);

  useEffect(() => {
    pageNumberRef.current = pageNumber;
  }, [pageNumber]);

  const currentPageText = pageContent?.pageNumber === pageNumber ? pageContent : null;
  const pageAnnotations = useMemo(
    () => annotations.filter((annotation) => annotation.page_number === pageNumber),
    [annotations, pageNumber],
  );
  const currentBookmarks = useMemo(
    () => bookmarks.find((bookmark) => bookmark.page_number === pageNumber),
    [bookmarks, pageNumber],
  );
  const sentenceSegments = useMemo(
    () => getSentenceSegments(currentPageText?.paragraphs || []),
    [currentPageText],
  );
  const textViewStyle = {
    "--reader-font-scale": readerSettings.fontScale,
    "--reader-line-spacing": readerSettings.lineSpacing,
    "--reader-letter-spacing": `${readerSettings.letterSpacing}px`,
    "--reader-paragraph-spacing": `${readerSettings.paragraphSpacing}px`,
    "--reader-font-family": fontFamily(readerSettings.fontFamily),
  };

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const [configResult, documentResult] = await Promise.all([
        getStudyReaderConfig(),
        getStudyDocuments(),
      ]);
      setConfiguration(configResult);
      setDocuments(documentResult.documents);
      setReaderError("");
    } catch (error) {
      setReaderError(`Your study library could not be loaded: ${error.message}`);
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary, user?.id]);

  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speechAvailable || !speech) {
      setVoices([]);
      return undefined;
    }
    const updateVoices = () =>
      setVoices(
        typeof speech.getVoices === "function" ? speech.getVoices() : [],
      );
    updateVoices();
    if (typeof speech.addEventListener === "function") {
      speech.addEventListener("voiceschanged", updateVoices);
      return () => speech.removeEventListener("voiceschanged", updateVoices);
    }
    const previousHandler = speech.onvoiceschanged;
    speech.onvoiceschanged = updateVoices;
    return () => {
      if (speech.onvoiceschanged === updateVoices) {
        speech.onvoiceschanged = previousHandler;
      }
    };
  }, [speechAvailable]);

  useEffect(() => {
    if (!selectedDocument || !pdfDocument) return undefined;
    const requestId = ++textRequestRef.current;
    let active = true;
    setPageContent(null);
    setPageContentError("");
    pdfDocument
      .getPage(pageNumber)
      .then((page) => page.getTextContent())
      .then((content) => {
        if (!active || requestId !== textRequestRef.current) return;
        const paragraphs = extractPdfParagraphs(content.items || []);
        setPageContent({
          pageNumber,
          paragraphs,
          text: getPageText(paragraphs),
        });
        setPageContentError(
          paragraphs.length
            ? ""
            : "No selectable text was found on this page. It may be scanned; OCR is required for accessible text and search.",
        );
      })
      .catch((error) => {
        if (active && requestId === textRequestRef.current) {
          setPageContentError(
            `This page’s text could not be extracted: ${error.message}`,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [pdfDocument, pageNumber, selectedDocument]);

  useEffect(() => {
    if (!selectedDocument || !totalPages) return undefined;
    const timeoutId = window.setTimeout(() => {
      saveStudyReaderProgress(selectedDocument.id, pageNumber)
        .then(setReaderProgress)
        .catch((error) => {
          setReaderNotice(`Reading progress could not be saved: ${error.message}`);
        });
    }, 350);
    return () => window.clearTimeout(timeoutId);
  }, [pageNumber, selectedDocument, totalPages]);

  useEffect(() => {
    if (!documentLoading) return undefined;
    const timeoutId = window.setTimeout(() => {
      setDocumentLoading(false);
      setReaderError(
        fileData
          ? "PDF.js did not finish loading this document. Retry to try again."
          : "The private PDF request timed out. Check your connection and retry.",
      );
    }, 30_000);
    return () => window.clearTimeout(timeoutId);
  }, [documentLoading, fileData, selectedDocument]);

  useEffect(() => {
    if (
      !pdfDocument ||
      readingMode !== "original" ||
      renderedPageNumber === pageNumber
    ) {
      return undefined;
    }
    const timeoutId = window.setTimeout(() => {
      setReaderError(
        `Page ${pageNumber} did not finish rendering. Retry opening the PDF.`,
      );
    }, 30_000);
    return () => window.clearTimeout(timeoutId);
  }, [pageNumber, pdfDocument, readingMode, renderedPageNumber]);

  useEffect(() => {
    if (speechState !== "speaking" && speechState !== "paused") {
      setActiveSentenceIndex(-1);
    }
  }, [speechState]);

  useEffect(
    () => () => {
      speechPreparationRef.current += 1;
      stopReading();
      textRequestRef.current += 1;
      searchRequestRef.current += 1;
    },
    [stopReading],
  );

  function updateReaderSettings(changes) {
    setReaderSettings((current) => ({ ...current, ...changes }));
  }

  function stopStudyReaderSpeech() {
    speechPreparationRef.current += 1;
    setSpeechPreparing(false);
    setActiveSentenceIndex(-1);
    stopReading();
  }

  async function handleUpload(file) {
    setReaderError("");
    setReaderNotice("");
    if (!file) return;
    const maxBytes =
      configuration?.max_upload_bytes ?? 20 * 1024 * 1024;
    if (!file.size) {
      setReaderError("The selected file is empty.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setReaderError("Choose a file with a .pdf extension.");
      return;
    }
    if (file.size > maxBytes) {
      setReaderError(
        `This file is larger than ${configuration?.max_upload_mb ?? 20} MB.`,
      );
      return;
    }

    setUploading(true);
    try {
      const result = await uploadStudyDocument(file);
      setDocuments((current) => [result.document, ...current]);
      await openDocument(result.document);
    } catch (error) {
      setReaderError(error.message);
    } finally {
      setUploading(false);
    }
  }

  function openDocument(document) {
    stopStudyReaderSpeech();
    const requestId = ++openRequestRef.current;
    searchRequestRef.current += 1;
    if (selectedDocument) {
      saveStudyReaderProgress(selectedDocument.id, pageNumber).catch((error) => {
        setReaderNotice(`Reading progress could not be saved: ${error.message}`);
      });
    }
    setSelectedDocument(document);
    setFileData(null);
    setPdfDocument(null);
    setRenderedPageNumber(null);
    setPageContent(null);
    setAnnotations([]);
    setBookmarks([]);
    const initialPage = document.current_page || 1;
    setPageNumber(initialPage);
    pageNumberRef.current = initialPage;
    setActiveParagraphIndex(0);
    setTotalPages(document.total_pages || 0);
    setReadingMode("original");
    setZoom(1);
    setFitWidth(true);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setNoteRequested(false);
    setSearchText("");
    setSearchQuery("");
    setSearchResults([]);
    setSearchIndex(-1);
    setSearching(false);
    setReaderError("");
    setReaderNotice("");
    setDocumentLoading(true);
    getStudyDocumentFile(document.id)
      .then((pdfBytes) => {
        if (requestId !== openRequestRef.current) return;
        setReaderError("");
        setFileData(pdfBytes);
      })
      .catch((error) => {
        if (requestId !== openRequestRef.current) return;
        setReaderError(documentRequestError(error));
        setDocumentLoading(false);
      });

    Promise.all([
      getStudyReaderProgress(document.id),
      getStudyReaderAnnotations(document.id),
      getStudyReaderBookmarks(document.id),
    ])
      .then(([progress, annotationResult, bookmarkResult]) => {
        if (requestId !== openRequestRef.current) return;
        if (pageNumberRef.current === initialPage) {
          pageNumberRef.current = progress.current_page;
          setPageNumber(progress.current_page);
        }
        setReaderProgress(progress);
        setAnnotations(annotationResult.annotations);
        setBookmarks(bookmarkResult.bookmarks);
      })
      .catch((error) => {
        if (requestId === openRequestRef.current) {
          setReaderNotice(
            `Saved reading data could not be loaded: ${error.message}`,
          );
        }
      });
  }

  const handleDocumentLoaded = useCallback((pdf) => {
    setPdfDocument(pdf);
    setTotalPages(pdf.numPages);
    setPageNumber((current) => {
      const next = Math.min(current, pdf.numPages);
      pageNumberRef.current = next;
      return next;
    });
    setDocumentLoading(false);
    setReaderError("");
  }, []);

  const handleDocumentLoadError = useCallback((error) => {
    setPdfDocument(null);
    setDocumentLoading(false);
    setReaderError(pdfLoadError(error));
  }, []);

  const handlePageRenderSuccess = useCallback(() => {
    setRenderedPageNumber(pageNumber);
    setReaderError("");
  }, [pageNumber]);

  const handlePageRenderError = useCallback((error) => {
    if (error?.name === "RenderingCancelledException") return;
    setRenderedPageNumber(null);
    setReaderError(
      `Page ${pageNumber} could not be rendered: ${error?.message || "Unknown PDF.js error."}`,
    );
  }, [pageNumber]);

  function goToPage(nextPage, fromSpeech = false) {
    if (
      !Number.isInteger(nextPage) ||
      nextPage < 1 ||
      nextPage > totalPages ||
      nextPage === pageNumberRef.current
    ) {
      return;
    }
    if (!fromSpeech) {
      stopStudyReaderSpeech();
      setActiveParagraphIndex(0);
    }
    pageNumberRef.current = nextPage;
    setPageNumber(nextPage);
    setRenderedPageNumber(null);
    setReaderError("");
    setActiveSentenceIndex(-1);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setSelectionMessage("");
  }

  function handlePageInput(event) {
    const nextPage = Number(event.target.value);
    if (event.target.value && Number.isInteger(nextPage)) goToPage(nextPage);
  }

  async function handleDeleteDocument(document) {
    if (!window.confirm(`Delete “${document.filename}” and its saved notes and bookmarks?`)) {
      return;
    }
    setReaderError("");
    if (selectedDocument?.id === document.id) handleBackToLibrary();
    try {
      await deleteStudyDocument(document.id);
      setDocuments((current) => current.filter((entry) => entry.id !== document.id));
      setReaderNotice(`“${document.filename}” and its saved reader data were deleted.`);
    } catch (error) {
      setReaderError(`The PDF could not be deleted: ${error.message}`);
    }
  }

  function handleBackToLibrary() {
    stopStudyReaderSpeech();
    openRequestRef.current += 1;
    textRequestRef.current += 1;
    searchRequestRef.current += 1;
    setSelectedDocument(null);
    setFileData(null);
    setPdfDocument(null);
    setPageContent(null);
    setTotalPages(0);
    setPageNumber(1);
    pageNumberRef.current = 1;
    setDocumentLoading(false);
    setAnnotations([]);
    setBookmarks([]);
    setSelectedText("");
    setSelectedAnchor(null);
    setSimplifiedPassage(null);
    setNoteRequested(false);
    setSearchText("");
    setSearchQuery("");
    setSearchResults([]);
    setSearchIndex(-1);
    setSearching(false);
    setReaderError("");
    setReaderNotice("");
  }

  function handleSelectionChange() {
    const selection = window.getSelection?.();
    const selected = selection?.toString() || "";
    const exact = selected.trim();
    const root = readingContentRef.current;
    if (
      !exact ||
      !selection?.rangeCount ||
      !root?.contains(selection.getRangeAt(0).commonAncestorContainer)
    ) {
      return;
    }
    if (exact.length > 3000) {
      setSelectedText("");
      setSelectedAnchor(null);
      setSelectionMessage("Select 3,000 characters or fewer for an annotation.");
      return;
    }

    const range = selection.getRangeAt(0);
    const before = range.cloneRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer, range.startOffset);
    const beforeText = before.toString();
    const after = range.cloneRange();
    after.selectNodeContents(root);
    after.setStart(range.endContainer, range.endOffset);
    const afterText = after.toString();
    const selectedRaw = range.toString();
    const leadingTrim = selectedRaw.length - selectedRaw.trimStart().length;
    const start = beforeText.length + leadingTrim;
    setSelectedText(exact);
    setSelectedAnchor({
      exact,
      prefix: `${beforeText}${selectedRaw.slice(0, leadingTrim)}`.slice(-120),
      suffix: afterText.slice(0, 120),
      start,
      end: start + exact.length,
      mode: readingMode,
    });
    setSelectionMessage("Text selected. Choose an annotation or reading action.");
  }

  async function saveAnnotation(type, color, note = "") {
    if (!selectedDocument || !selectedText || !selectedAnchor) {
      setSelectionMessage("Select text in the current page first.");
      return false;
    }
    setSavingAnnotation(true);
    setReaderError("");
    try {
      const result = await createStudyReaderAnnotation(selectedDocument.id, {
        page_number: pageNumber,
        selected_text: selectedText,
        annotation_type: type,
        annotation_color: color,
        anchor_data: selectedAnchor,
        note,
      });
      setAnnotations((current) => [...current, result.annotation]);
      setSelectionMessage(
        type === "note" ? "Personal note saved." : `${type === "highlight" ? "Highlight" : "Underline"} saved.`,
      );
      setNoteRequested(false);
      window.getSelection?.()?.removeAllRanges();
      setSelectedText("");
      setSelectedAnchor(null);
      return true;
    } catch (error) {
      setReaderError(`The annotation could not be saved: ${error.message}`);
      return false;
    } finally {
      setSavingAnnotation(false);
    }
  }

  async function removeAnnotation(annotation) {
    try {
      await deleteStudyReaderAnnotation(selectedDocument.id, annotation.id);
      setAnnotations((current) =>
        current.filter((entry) => entry.id !== annotation.id),
      );
      setReaderNotice("Annotation removed.");
    } catch (error) {
      setReaderError(`The annotation could not be removed: ${error.message}`);
    }
  }

  async function toggleBookmark() {
    if (!selectedDocument) return;
    if (currentBookmarks) {
      try {
        await deleteStudyReaderBookmark(selectedDocument.id, currentBookmarks.id);
        setBookmarks((current) =>
          current.filter((entry) => entry.id !== currentBookmarks.id),
        );
      } catch (error) {
        setReaderError(`The bookmark could not be removed: ${error.message}`);
      }
      return;
    }
    try {
      const result = await createStudyReaderBookmark(selectedDocument.id, pageNumber);
      setBookmarks((current) => [...current, result.bookmark]);
      setReaderNotice(`Page ${pageNumber} bookmarked.`);
    } catch (error) {
      setReaderError(`The page could not be bookmarked: ${error.message}`);
    }
  }

  async function removeBookmark(bookmark) {
    try {
      await deleteStudyReaderBookmark(selectedDocument.id, bookmark.id);
      setBookmarks((current) =>
        current.filter((entry) => entry.id !== bookmark.id),
      );
    } catch (error) {
      setReaderError(`The bookmark could not be removed: ${error.message}`);
    }
  }

  async function searchDocument(event) {
    event.preventDefault();
    const query = searchText.trim();
    if (!pdfDocument || !query) {
      setSearchResults([]);
      setSearchQuery("");
      setSearchIndex(-1);
      return;
    }

    const requestId = ++searchRequestRef.current;
    setSearching(true);
    setReaderError("");
    try {
      const matches = [];
      for (let page = 1; page <= pdfDocument.numPages; page += 1) {
        if (requestId !== searchRequestRef.current) return;
        const source = await pdfDocument.getPage(page);
        const content = await source.getTextContent();
        const text = getPageText(extractPdfParagraphs(content.items || []));
        for (const range of findTextRanges(text, query)) {
          matches.push({ page_number: page, ...range });
        }
      }
      if (requestId !== searchRequestRef.current) return;
      setSearchQuery(query);
      setSearchResults(matches);
      setSearchIndex(matches.length ? 0 : -1);
      if (matches.length) {
        goToPage(matches[0].page_number);
        setReaderNotice(`${matches.length} match${matches.length === 1 ? "" : "es"} found.`);
      } else {
        setReaderNotice("No matching text was found. Scanned pages may need OCR.");
      }
    } catch (error) {
      setReaderError(`The document could not be searched: ${error.message}`);
    } finally {
      if (requestId === searchRequestRef.current) setSearching(false);
    }
  }

  function moveSearchResult(direction) {
    if (!searchResults.length) return;
    const nextIndex =
      (searchIndex + direction + searchResults.length) % searchResults.length;
    setSearchIndex(nextIndex);
    goToPage(searchResults[nextIndex].page_number);
  }

  function speechVoice() {
    return voices.find((voice) => voice.voiceURI === readerSettings.voiceURI) || null;
  }

  function getSelectedParagraphIndex() {
    if (!currentPageText?.paragraphs.length) return 0;
    const range = findQuoteRange(currentPageText.text, selectedAnchor);
    if (range) {
      let offset = 0;
      for (let index = 0; index < currentPageText.paragraphs.length; index += 1) {
        const paragraphEnd = offset + currentPageText.paragraphs[index].length;
        if (range.start <= paragraphEnd) return index;
        offset = paragraphEnd + 2;
      }
    }
    return Math.max(
      0,
      Math.min(activeParagraphIndex, currentPageText.paragraphs.length - 1),
    );
  }

  function startSpeechItems(items, { autoAdvance, startIndex, highlightSentences = true }) {
    if (!items.length) {
      setSelectionMessage(
        "No selectable text was found. Scanned PDFs need OCR before they can be read aloud.",
      );
      return false;
    }
    setReadingMode("accessible");
    setActiveSentenceIndex(-1);
    setSelectionMessage("");
    return startSpeechSequence(items, {
      voice: speechVoice(),
      rate: readerSettings.speechRate,
      autoAdvance,
      startIndex,
      statusForItem: (item) =>
        `Reading paragraph ${item.paragraph_number} of ${item.paragraph_count} on page ${item.page_number}.`,
      onItemStart: (item) => {
        setActiveParagraphIndex(item.paragraph_index);
        if (item.page_number !== pageNumberRef.current) {
          goToPage(item.page_number, true);
        }
      },
      onBoundary: (item, event) => {
        if (!highlightSentences || !readerSettings.sentenceHighlighting) return;
        if (!Number.isFinite(event.charIndex)) return;
        const character = item.chunk_offset + event.charIndex;
        const sentenceIndex = item.sentences.findIndex(
          (sentence) =>
            character >= sentence.start && character < sentence.end,
        );
        if (sentenceIndex >= 0) {
          setActiveSentenceIndex(item.sentence_index_offset + sentenceIndex);
        }
      },
    });
  }

  function readSelectedText() {
    if (!selectedText || !currentPageText) return;
    const paragraphIndex = getSelectedParagraphIndex();
    const paragraph = currentPageText.paragraphs[paragraphIndex];
    const items = createSpeechItems([selectedText], pageNumber).map((item) => ({
      ...item,
      paragraph_index: paragraphIndex,
      paragraph_number: paragraphIndex + 1,
      paragraph_count: currentPageText.paragraphs.length,
      paragraph_key: `${pageNumber}:${paragraphIndex}`,
      sentence_index_offset: 0,
      sentences: [],
    }));
    if (!paragraph) return;
    startSpeechItems(items, { autoAdvance: false, startIndex: 0, highlightSentences: false });
  }

  async function playSpeechMode() {
    if (!pdfDocument || !selectedDocument) return;
    const requestId = ++speechPreparationRef.current;
    setSpeechPreparing(true);
    setReaderNotice("");
    setReaderError("");
    setSelectionMessage("");
    let items = [];
    const pagesWithoutText = [];
    try {
      if (speechMode === "full-document") {
        for (let pageToRead = 1; pageToRead <= pdfDocument.numPages; pageToRead += 1) {
          if (requestId !== speechPreparationRef.current) return;
          const page = await pdfDocument.getPage(pageToRead);
          const content = await page.getTextContent();
          if (requestId !== speechPreparationRef.current) return;
          const paragraphs = extractPdfParagraphs(content.items || []);
          if (!paragraphs.length) pagesWithoutText.push(pageToRead);
          items.push(...createSpeechItems(paragraphs, pageToRead));
        }
      } else {
        if (!currentPageText?.paragraphs.length) {
          setSelectionMessage(
            "Wait for this page’s text to finish loading, or choose another page.",
          );
          return;
        }
        items = createSpeechItems(currentPageText.paragraphs, pageNumber);
      }
    } catch (error) {
      if (requestId === speechPreparationRef.current) {
        setReaderError(`The document text could not be prepared for speech: ${error.message}`);
      }
      return;
    } finally {
      if (requestId === speechPreparationRef.current) setSpeechPreparing(false);
    }

    if (requestId !== speechPreparationRef.current) return;
    if (!items.length) {
      setReaderNotice("No selectable text was found. OCR is required for scanned PDFs.");
      return;
    }

    const selectedParagraph = getSelectedParagraphIndex();
    const startIndex = items.findIndex(
      (item) =>
        item.chunk_index === 0 &&
        (speechMode === "full-document"
          ? item.page_number > pageNumber ||
            (item.page_number === pageNumber &&
              item.paragraph_index >= selectedParagraph)
          : item.paragraph_index >= selectedParagraph),
    );
    startSpeechItems(items, {
      autoAdvance: speechMode !== "selected-paragraph",
      startIndex: startIndex < 0 ? 0 : startIndex,
    });
    if (pagesWithoutText.length) {
      setReaderNotice(
        `${pagesWithoutText.length} page${pagesWithoutText.length === 1 ? "" : "s"} has no selectable text and will be skipped. OCR is required for scanned pages.`,
      );
    }
  }

  function handleSpeechModeChange(event) {
    stopStudyReaderSpeech();
    setSpeechMode(event.target.value);
  }

  async function simplifyCurrentPassage() {
    const text = selectedText || currentPageText?.text || "";
    if (!text.trim()) {
      setReaderNotice("Select text or open a page with extractable text first.");
      return;
    }
    const maxChars = configuration?.simplify_max_chars ?? 4000;
    if (text.length > maxChars) {
      setReaderNotice(
        `This passage is longer than ${maxChars.toLocaleString()} characters. Select a shorter section to simplify.`,
      );
      return;
    }
    setSimplifying(true);
    setReaderError("");
    setReaderNotice("");
    try {
      const result = await simplifyStudyText(text);
      setSimplifiedPassage({
        original: text,
        simplified: result.simplified_text,
        label: result.label,
      });
    } catch (error) {
      setReaderError(`The selected text could not be simplified: ${error.message}`);
    } finally {
      setSimplifying(false);
    }
  }

  function toggleFullscreen() {
    const reader = readerShellRef.current;
    if (!reader) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch((error) => {
        setReaderError(`Full-screen reading could not close: ${error.message}`);
      });
    } else if (reader.requestFullscreen) {
      reader.requestFullscreen().catch((error) => {
        setReaderError(`Full-screen reading is unavailable: ${error.message}`);
      });
    } else {
      setReaderNotice("Full-screen reading is not supported by this browser.");
    }
  }

  function updateRulerFromPointer(event) {
    if (!readerSettings.readingRuler) return;
    const target = event.target;
    if (
      !target.closest?.(".reader-readable-content, .react-pdf__Page__textContent")
    ) {
      return;
    }
    const root = readingContentRef.current;
    const bounds = root?.getBoundingClientRect();
    if (!bounds?.height) return;
    const nextPosition = Math.max(
      0,
      Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100),
    );
    updateReaderSettings({ rulerPosition: nextPosition });
  }

  function updateRulerFromFocus(event) {
    if (!readerSettings.readingRuler) return;
    if (
      !event.target.closest?.(".reader-readable-content p, .react-pdf__Page__textContent")
    ) {
      return;
    }
    const root = readingContentRef.current;
    const bounds = root?.getBoundingClientRect();
    const targetBounds = event.target.getBoundingClientRect();
    if (!bounds?.height) return;
    updateReaderSettings({
      rulerPosition: Math.max(
        0,
        Math.min(
          100,
          ((targetBounds.top + targetBounds.height / 2 - bounds.top) / bounds.height) * 100,
        ),
      ),
    });
  }

  if (!selectedDocument) {
    return (
      <div className="study-reader-page">
        <PageHeader
          title="Study Reader"
          description="Your study materials, in one comfortable reading space."
        />
        {readerNotice && <p className="success-message" role="status">{readerNotice}</p>}
        <StudyReaderLibrary
          documents={documents}
          configuration={configuration}
          loading={libraryLoading}
          uploading={uploading}
          error={readerError}
          onUpload={handleUpload}
          onOpen={openDocument}
          onDelete={handleDeleteDocument}
        />
      </div>
    );
  }

  return (
    <div
      className={`study-reader-page${readerSettings.focusReading ? " is-focus-reading" : ""}`}
      ref={readerShellRef}
    >
      <header className="study-reader-topbar">
        <div className="study-reader-document-title">
          <button
            type="button"
            className="study-secondary-button"
            onClick={handleBackToLibrary}
          >
            Back to library
          </button>
          <div>
            <p className="eyebrow">READ</p>
            <h1 title={selectedDocument.filename}>{selectedDocument.filename}</h1>
          </div>
        </div>

        <div className="study-reader-primary-controls">
          <div className="study-page-navigation" role="group" aria-label="PDF page navigation">
            <button
              type="button"
              className="study-secondary-button study-icon-button"
              onClick={() => goToPage(pageNumber - 1)}
              disabled={pageNumber <= 1 || documentLoading}
              aria-label="Previous page"
              title="Previous page"
            >
              ‹
            </button>
            <label>
              <span className="sr-only">Current PDF page</span>
              <input
                type="number"
                min="1"
                max={totalPages || selectedDocument.total_pages}
                value={pageNumber}
                onChange={handlePageInput}
                aria-label="Current PDF page"
              />
              <span>of {totalPages || selectedDocument.total_pages}</span>
            </label>
            <button
              type="button"
              className="study-secondary-button study-icon-button"
              onClick={() => goToPage(pageNumber + 1)}
              disabled={
                pageNumber >= (totalPages || selectedDocument.total_pages) ||
                documentLoading
              }
              aria-label="Next page"
              title="Next page"
            >
              ›
            </button>
          </div>

          <div className="study-zoom-controls" role="group" aria-label="PDF zoom">
            <button
              type="button"
              className="study-secondary-button study-icon-button"
              onClick={() => {
                setFitWidth(false);
                setZoom((current) => Math.max(0.5, Math.round((current - 0.1) * 10) / 10));
              }}
              disabled={zoom <= 0.5 && !fitWidth}
              aria-label="Zoom out"
              title="Zoom out"
            >
              −
            </button>
            <span aria-live="polite">{Math.round((fitWidth ? 1 : zoom) * 100)}%</span>
            <button
              type="button"
              className="study-secondary-button study-icon-button"
              onClick={() => {
                setFitWidth(false);
                setZoom((current) => Math.min(2, Math.round((current + 0.1) * 10) / 10));
              }}
              disabled={zoom >= 2 && !fitWidth}
              aria-label="Zoom in"
              title="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              className="study-secondary-button study-fit-button"
              onClick={() => {
                setFitWidth(true);
                setZoom(1);
              }}
            >
              Fit
            </button>
          </div>

          <button
            type="button"
            className="study-assistant-toggle"
            aria-expanded={assistantOpen}
            aria-controls="study-reader-assistant"
            onClick={() => setAssistantOpen((open) => !open)}
          >
            {assistantOpen ? "Hide assistant" : "Study assistant"}
          </button>
        </div>
      </header>

      <details className="study-reader-more-options">
        <summary>More options</summary>
        <div className="study-reader-more-content">
          <div className="study-reader-secondary-actions">
            <button
              type="button"
              className="study-secondary-button"
              onClick={toggleFullscreen}
            >
              Full screen
            </button>
            <span>
              {totalPages || selectedDocument.total_pages}{" "}
              {(totalPages || selectedDocument.total_pages) === 1 ? "page" : "pages"} ·{" "}
              {readerProgress?.progress_percent ??
                selectedDocument.progress_percent ??
                0}% read
            </span>
          </div>
          <StudyReaderToolbar
            readingMode={readingMode}
            onReadingModeChange={(mode) => {
              if (mode === "original") setRenderedPageNumber(null);
              setReadingMode(mode);
            }}
            settings={readerSettings}
            onSettingsChange={updateReaderSettings}
            selectedText={selectedText}
            speechAvailable={speechAvailable}
            speechControlsAvailable={speechControlsAvailable}
            speechState={speechState}
            speechStatus={speechStatus}
            speechPosition={speechPosition}
            speechCanMovePrevious={speechCanMovePrevious}
            speechCanMoveNext={speechCanMoveNext}
            speechMode={speechMode}
            speechPreparing={speechPreparing}
            canStartSpeech={
              speechMode === "full-document"
                ? Boolean(pdfDocument)
                : Boolean(currentPageText?.paragraphs.length)
            }
            voices={voices}
            onSpeechModeChange={handleSpeechModeChange}
            onPlay={playSpeechMode}
            onReadSelection={readSelectedText}
            onPause={pauseReading}
            onResume={resumeReading}
            onStop={stopStudyReaderSpeech}
            onPreviousParagraph={moveSpeechPrevious}
            onNextParagraph={moveSpeechNext}
            onCreateAnnotation={saveAnnotation}
            onRequestNote={() => {
              setNoteRequested(true);
              setAssistantOpen(true);
            }}
            onToggleBookmark={toggleBookmark}
            isBookmarked={Boolean(currentBookmarks)}
            selectionMessage={selectionMessage}
          />
          <form className="study-document-search" onSubmit={searchDocument}>
            <label htmlFor="study-reader-search">Find in document</label>
            <input
              id="study-reader-search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              maxLength={120}
              placeholder="Search PDF text"
            />
            <button type="submit" disabled={searching || !searchText.trim()}>
              {searching ? "Searching…" : "Search"}
            </button>
            {searchResults.length > 0 && (
              <div className="study-search-results" role="group" aria-label="Search results">
                <span>{searchIndex + 1} of {searchResults.length}</span>
                <button
                  type="button"
                  className="study-secondary-button"
                  onClick={() => moveSearchResult(-1)}
                  aria-label="Previous search result"
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="study-secondary-button"
                  onClick={() => moveSearchResult(1)}
                  aria-label="Next search result"
                >
                  Next
                </button>
              </div>
            )}
          </form>
        </div>
      </details>

      {readerError && (
        <div className="study-reader-error">
          <p className="error-message" role="alert">{readerError}</p>
          <button
            type="button"
            className="study-secondary-button"
            onClick={() => openDocument(selectedDocument)}
            disabled={documentLoading}
          >
            Retry opening PDF
          </button>
        </div>
      )}
      {readerNotice && <p className="study-reader-status" role="status">{readerNotice}</p>}
      {documentLoading && <p role="status">Opening your private PDF…</p>}
      <div className={`study-reader-workspace${assistantOpen ? " has-assistant" : ""}`}>
        <main className={`study-reader-reading-pane is-${readerSettings.background}`}>
          <div
            className="study-reader-reading-content"
            ref={readingContentRef}
            onMouseUp={handleSelectionChange}
            onKeyUp={handleSelectionChange}
            onPointerMove={updateRulerFromPointer}
            onFocusCapture={updateRulerFromFocus}
          >
            {fileData ? (
              <PdfDocumentViewer
                fileData={fileData}
                pageNumber={pageNumber}
                zoom={zoom}
                fitWidth={fitWidth}
                annotations={pageAnnotations}
                searchQuery={searchQuery}
                showPage={readingMode === "original"}
                onLoadSuccess={handleDocumentLoaded}
                onLoadError={handleDocumentLoadError}
                onRenderSuccess={handlePageRenderSuccess}
                onRenderError={handlePageRenderError}
              />
            ) : documentLoading ? (
              <p role="status">Loading the PDF file…</p>
            ) : null}

            {readingMode === "accessible" && (
              <>
                {currentPageText?.paragraphs.length ? (
                  <AccessibleTextView
                    paragraphs={currentPageText.paragraphs}
                    annotations={pageAnnotations}
                    searchQuery={searchQuery}
                    activeSentenceIndex={
                      readerSettings.sentenceHighlighting ? activeSentenceIndex : -1
                    }
                    paragraphHighlighting={readerSettings.paragraphHighlighting}
                    activeParagraphIndex={activeParagraphIndex}
                    activeSpeechParagraphIndex={
                      speechPosition?.page_number === pageNumber
                        ? speechPosition.paragraph_index
                        : -1
                    }
                    speechActive={
                      (speechState === "speaking" || speechState === "paused") &&
                      speechPosition?.page_number === pageNumber
                    }
                    onParagraphFocus={setActiveParagraphIndex}
                    onSelectionChange={handleSelectionChange}
                    style={textViewStyle}
                  />
                ) : pageContentError ? (
                  <p className="study-no-extracted-text" role="status">
                    {pageContentError}
                  </p>
                ) : (
                  <p role="status">Extracting selectable PDF text…</p>
                )}
              </>
            )}
            {readerSettings.readingRuler && (
              <div
                className="study-reading-ruler"
                aria-hidden="true"
                style={{ top: `${readerSettings.rulerPosition}%` }}
              />
            )}
          </div>
          {readingMode === "original" && pageContentError && (
            <p className="study-no-extracted-text" role="status">{pageContentError}</p>
          )}
        </main>

        <StudyReaderAssistant
          selectedText={selectedText}
          currentPageText={currentPageText}
          simplifiedPassage={simplifiedPassage}
          simplifying={simplifying}
          maxChars={configuration?.simplify_max_chars ?? 4000}
          hidden={!assistantOpen}
          annotations={annotations}
          bookmarks={bookmarks}
          noteRequested={noteRequested}
          savingAnnotation={savingAnnotation}
          onSimplify={simplifyCurrentPassage}
          onReturnToOriginal={() => setSimplifiedPassage(null)}
          onSaveNote={(note) =>
            saveAnnotation("note", readerSettings.highlightColor, note)
          }
          onCancelNote={() => setNoteRequested(false)}
          onRemoveAnnotation={removeAnnotation}
          onGoToPage={goToPage}
          onRemoveBookmark={removeBookmark}
        />
      </div>

      <p className="study-reader-retention-note">
        PDFs, reading position, bookmarks and annotations are saved privately to
        your account until you delete the document. PDF text is processed in
        this reader; only text you explicitly ask to simplify is sent to your
        configured local Ollama model.
      </p>
    </div>
  );
}

function fontFamily(value) {
  if (value === "verdana") return "Verdana, Arial, sans-serif";
  if (value === "serif") return "Georgia, 'Times New Roman', serif";
  return "system-ui, -apple-system, 'Segoe UI', sans-serif";
}

function documentRequestError(error) {
  if (error?.status === 401) {
    return "Your session has expired. Sign in again to open this private PDF.";
  }
  if (error?.status === 404) {
    return "This private PDF was not found or is no longer available.";
  }
  return `This PDF could not be opened: ${error?.message || "The request failed."}`;
}

function pdfLoadError(error) {
  const message = error?.message || "Unknown PDF.js error.";
  if (
    ["InvalidPDFException", "MissingPDFException"].includes(error?.name) ||
    /invalid pdf|malformed|corrupt|missing pdf/i.test(message)
  ) {
    return "This PDF is invalid or corrupted and cannot be displayed.";
  }
  return `PDF.js could not load this document: ${message}`;
}
